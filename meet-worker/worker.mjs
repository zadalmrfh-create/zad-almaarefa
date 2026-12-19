import {backup} from './access.mjs';
import {member,resolve,jobs,summary} from './members.mjs';
import {Hub} from './engine.mjs';
async function identify(request,env){
 const token=request.headers.get('Authorization')?.match(/^Bearer ([^ ]+)$/)?.[1];
 if(!token||token.length>6000||!env.FIREBASE_WEB_KEY)throw Error('token_or_config');
 const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(env.FIREBASE_WEB_KEY),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})});
 if(!r.ok)throw Error('identity_lookup_'+r.status);
 const u=(await r.json()).users?.[0];
 if(!u||u.disabled||!/^[-\w]{1,128}$/.test(u.localId))throw Error('invalid_or_disabled_account');
 const uid=u.localId;
 if(u.emailVerified===true&&u.email===(env.ADMIN_EMAIL||'maleksameh121@gmail.com'))
  return {uid,role:'admin',name:(u.displayName||'الإدارة').slice(0,90)};
 return {uid,name:u.displayName||'مشارك',email:u.emailVerified===true?u.email:''}
}
export default {
 async fetch(req,env){
  const url=new URL(req.url);
  if(req.headers.get('Origin')!==env.SITE_ORIGIN)return new Response(null,{status:403});
  const headers={'Access-Control-Allow-Origin':env.SITE_ORIGIN,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
  if(req.method==='OPTIONS')return new Response(null,{headers,status:204});
  const hub=env.MEET.get(env.MEET.idFromName('academy'));
  if(['/ticket','/manage'].includes(url.pathname)&&req.method==='POST'){
   try{
    const user=await identify(req,env);
    const manage=url.pathname==='/manage';
    if(manage&&user.role!=='admin')return new Response(null,{status:403,headers});
    const payload=manage?await req.json():user;
    const t=await hub.fetch('https://internal'+url.pathname,{method:'POST',body:JSON.stringify(payload)});
    return new Response(t.body,{headers,status:t.status})
   }catch(e){
    if(/^identity_lookup_(429|5\d\d)$/.test(e.message))return Response.json({code:e.message.endsWith('429')?'AUTH_LIMIT':'AUTH_TEMP'},{status:503,headers});
    return new Response(null,{status:403,headers})}
  }
  if(req.method==='GET'&&url.pathname==='/ws'&&req.headers.get('Upgrade')?.toLowerCase()==='websocket')return hub.fetch(req);
  return new Response(null,{status:404,headers})
 }
};
export class Academy{
 constructor(ctx,env){
  this.env=env;
  this.sql=ctx.storage.sql;
  this.enqueue=jobs(this.sql);
  this.sql.exec('CREATE TABLE IF NOT EXISTS members (uid TEXT PRIMARY KEY, profile TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS approvals (id TEXT PRIMARY KEY)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
  this.hub=new Hub([...this.sql.exec('SELECT data FROM rooms')].map(x=>JSON.parse(x.data)),(r,id)=>{
   if(r)this.sql.exec('INSERT OR REPLACE INTO rooms VALUES (?,?)',r.id,JSON.stringify(r));
   else this.sql.exec('DELETE FROM rooms WHERE id=?',id)
  });
  this.tickets=new Map();this.hub.tick();
  this.ctx=ctx;
  this.lastTick=0;
  let migrated=false;
  for(const r of this.hub.rooms.values())if(!r.ended&&r.end>Date.now())for(const u of r.people){
   if(!this.lookup(u.uid)){this.saveMember(member(u,u.role));migrated=true}
  }
  if(migrated)this.mirror();
 }
 async alarm(){this.hub.tick();if(this.hub.rooms.size)await this.ctx.storage.setAlarm(Date.now()+86400000)}
 lookup(uid){
  const row=[...this.sql.exec('SELECT profile FROM members WHERE uid=?',uid)][0];
  return row?JSON.parse(row.profile):null
 }
 saveMember(u){
  this.sql.exec('INSERT OR REPLACE INTO members VALUES (?,?)',u.uid,JSON.stringify(u));
  for(const [key,t] of this.tickets)if(t.user.uid===u.uid)this.tickets.delete(key);
  for(const c of [...this.hub.clients])if(c.uid===u.uid&&c.role!=='admin')c.revoke?.();
 }
 mirror(){
  const members=this.members().filter(u=>u.role!=='pending');
  this.ctx.waitUntil(backup(this.env,members))
 }
 members(){return [...this.sql.exec('SELECT profile FROM members')].map(r=>JSON.parse(r.profile))}
 manage(m){
  const ok=Response.json.bind(Response),bad=()=>new Response(null,{status:400});
  if(m.action==='list')return ok(m.platformSync?{members:this.members()}:this.members());
  if(m.action==='import'){
   if(!Array.isArray(m.users)||m.users.length>1500)return bad();
   const items=m.users.map(u=>member(u,u.role));let count=0;
   for(const u of items){
    const old=this.lookup(u.uid);
    if(m.platformSync===true){
     if(old?.role==='blocked'&&!old.platformPaused)continue;
     if(u.role==='blocked'){
      if(!old||!['teacher','student'].includes(old.role))continue;
      this.saveMember({...old,role:'blocked',platformPaused:true});
     }else if(['student','teacher'].includes(u.role)){
      if(old?.role===u.role&&old.name===u.name&&old.email===u.email)continue;
      this.saveMember(u)
     }else continue;
     count++;continue;
    }
    if(['student','teacher'].includes(u.role)&&(!old||old.role==='pending')){this.saveMember(u);count++}
   }
   if(count)this.mirror();
   return ok({count,synced:m.platformSync===true})
  }
  if(m.action==='role'){
   const old=this.lookup(m.uid);if(!old)return bad();
   this.saveMember(member(old,m.role));this.mirror();return ok(true)
  }
  if(m.action==='pull')return ok([...this.sql.exec('SELECT id,payload FROM transfers ORDER BY rowid LIMIT 40')].map(r=>({id:r.id,...JSON.parse(r.payload)})));
  if(m.action==='ack'){
   for(const id of m.ids)this.sql.exec('DELETE FROM transfers WHERE id=?',id);
   return ok(true)
  }
  const r=this.hub.rooms.get(m.id),p=r?.people.find(x=>x.uid===m.uid&&x.role==='student');
  if(!r?.ended||!p)return bad();
  const id='attendance-'+r.id+'-'+p.uid;
  if(m.action==='approved')return ok(!![...this.sql.exec('SELECT id FROM approvals WHERE id=?',id)].length);
  if(m.action==='approve'&&Number.isFinite(m.price)&&m.price>=0&&m.price<=100000){
   if([...this.sql.exec('SELECT id FROM approvals WHERE id=?',id)].length)return bad();
   this.sql.exec('INSERT INTO approvals VALUES (?)',id);
   this.enqueue(id,{kind:'attendance',r:summary(r),p,price:m.price});return ok(true)
  }
  return bad()
 }
 async fetch(req){
  if(req.method==='POST'){
   const data=await req.json();
   if(new URL(req.url).pathname==='/manage')return this.manage(data);
   const old=this.lookup(data.uid);
   const user=resolve(data,old,this.hub.rooms.values());
   if(!user){
    if(!old&&[...this.sql.exec('SELECT count(*) AS n FROM members')][0].n<3000)this.saveMember(member(data,'pending'));
    return Response.json({code:old?.role==='blocked'?'BLOCKED':'PENDING'},{status:403})
   }
   if(user.role!=='admin'&&(!old||(!old.email&&data.email))){
    this.sql.exec('INSERT OR REPLACE INTO members VALUES (?,?)',user.uid,JSON.stringify({...user,email:data.email||''}));
    if(!old)this.mirror()
   }

   for(const [k,t] of this.tickets)if(t.until<Date.now())this.tickets.delete(k);
   if(this.tickets.size>200)return new Response(null,{status:429});
   const ticket=crypto.randomUUID();this.tickets.set(ticket,{user,until:Date.now()+30000});
   return Response.json({ticket})
  }
  const key=req.headers.get('Sec-WebSocket-Protocol'),t=this.tickets.get(key);this.tickets.delete(key);
  if(!t||t.until<Date.now())return new Response(null,{status:403});
  const [browser,ws]=Object.values(new WebSocketPair());ws.accept();
  const send=data=>{
   if(t.user.role==='admin'){
    if(data.type==='scheduled')for(const r of data.rows)this.enqueue('remind-'+r.id,{kind:'remind',r:summary(r)});
    if(data.type==='cancelReminders'){
     this.sql.exec('DELETE FROM transfers WHERE id=?','remind-'+data.id);
     this.enqueue('cancel-'+data.id,{kind:'cancel',r:{id:data.id,people:data.people}})
    }
   }
   try{if(ws.readyState===1)ws.send(JSON.stringify(data))}catch{}};
  this.hub.tick();
  const c=this.hub.connect({uid:t.user.uid,name:t.user.name,role:t.user.role},send);
  let at=0,n=0,last=Date.now(),closed=false;
  const cleanup=()=>{if(closed)return;closed=true;clearInterval(timer);this.hub.disconnect(c)};
  c.revoke=()=>{cleanup();ws.close(1008,'access changed')};
  const timer=setInterval(()=>{if(Date.now()-this.lastTick>=2000){this.lastTick=Date.now();this.hub.tick()}if(Date.now()-last>95000){ws.close(1001,'idle');cleanup()}},3000);
  ws.addEventListener('close',cleanup);ws.addEventListener('error',cleanup);
  ws.addEventListener('message',e=>{
   if(typeof e.data!=='string'||e.data.length>65536)return ws.close(1009,'size');
   if(Date.now()-at>10000){n=0;at=Date.now()}
   if(++n>180)return ws.close(1008,'rate');
   try{
    const msg=JSON.parse(e.data);last=Date.now();
    if(msg.op==='ping')return send({type:'pong'});
    if(closed)return;
    if(msg.op==='schedule'&&c.role==='admin'){
     if(!Array.isArray(msg.people)||msg.people.length>3)throw Error('راجع المشاركين');
     msg.people=msg.people.map((p,i)=>{
      const u=this.lookup(p.uid);
      if(u?.role!==(i?'student':'teacher'))throw Error('راجع صلاحيات المشاركين في زاد ميت');
      return u
     })
    }
    this.hub.act(c,msg);
    if(msg.op==='schedule')this.ctx.waitUntil(this.ctx.storage.setAlarm(Date.now()+86400000))
   }catch(err){send({type:'error',message:/[ء-ي]/.test(err.message)?err.message:'طلب غير صالح'})}
  });
  return new Response(null,{status:101,webSocket:browser,headers:{'Sec-WebSocket-Protocol':key}})
 }
}
