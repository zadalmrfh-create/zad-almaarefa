import {access} from './access.mjs';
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
 const saved=await access(env,uid);
 if(saved)return saved;
 const checked=Date.now();
 const base='https://firestore.googleapis.com/v1/projects/zad-elmarefa/databases/(default)/documents/';
 const read=async col=>{const res=await fetch(base+col+'/'+u.localId,{headers:{Authorization:'Bearer '+token}});if(res.status===404)return null;if(!res.ok)throw Error('firestore_'+col+'_'+res.status);return (await res.json()).fields||{}};
 const profile=await read('users'),role=profile?.role?.stringValue,status=profile?.status?.stringValue;
 let admin=role==='admin';
 if(!admin){
  try{admin=!!(await read('admins'))}
  catch(e){
   // Only issue the active profile role, never elevate on a failed lookup.
   if(status!=='active'||!['student','teacher'].includes(role)||!/^firestore_admins_(429|5[0-9]{2})$/.test(e.message))throw e;
   console.warn('MEET_PROFILE_ONLY',e.message);
   return {uid,role,name:(profile.fullName?.stringValue||profile.name?.stringValue||u.displayName||'مشارك').slice(0,90)}
  }
 }
 if(!admin&&status&&status!=='active')throw Error('inactive_profile');
 if(!admin&&(!['student','teacher'].includes(role)||status!=='active'))throw Error('role_or_status_rejected');
 const user={uid:u.localId,role:admin?'admin':role,name:(profile?.fullName?.stringValue||profile?.name?.stringValue||u.displayName||(admin?'الإدارة':'مشارك')).slice(0,90)}
 if(!admin)await access(env,uid,{...user,checked});
 return user
}
export default {
 async fetch(req,env){
  const url=new URL(req.url);
  if(req.headers.get('Origin')!==env.SITE_ORIGIN)return new Response(null,{status:403});
  const headers={'Access-Control-Allow-Origin':env.SITE_ORIGIN,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
  if(req.method==='OPTIONS')return new Response(null,{headers,status:204});
  const hub=env.MEET.get(env.MEET.idFromName('academy'));
  if(url.pathname==='/ticket'&&req.method==='POST'){
   try{
    const user=await identify(req,env);
    const t=await hub.fetch('https://internal/ticket',{method:'POST',body:JSON.stringify(user)});
    return new Response(t.body,{headers,status:t.status})
   }catch(e){const reason=e instanceof Error?e.message:'';console.warn('MEET_AUTH_REJECT',/^(token_or_config|identity_lookup_\d{3}|invalid_or_disabled_account|firestore_(users|admins)_\d{3}|inactive_profile|role_or_status_rejected)$/.test(reason)?reason:'unexpected');const busy=/^(firestore_(users|admins)|identity_lookup)_(429|5\d\d)$/.test(reason);
    if(!busy)return new Response(null,{status:403,headers});
    const code=reason.startsWith('identity')?'AUTH':reason.includes('_admins_')?'ADMIN':'PROFILE';
    return Response.json({code:code+(reason.endsWith('_429')?'_LIMIT':'_TEMP')},{status:503,headers})}
  }
  if(url.pathname==='/ws'&&req.headers.get('Upgrade')?.toLowerCase()==='websocket')return hub.fetch(req);
  return new Response(null,{status:404,headers})
 }
};
export class Academy{
 constructor(ctx){
  this.sql=ctx.storage.sql;
  this.sql.exec('CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
  this.hub=new Hub([...this.sql.exec('SELECT data FROM rooms')].map(x=>JSON.parse(x.data)),(r,id)=>{
   if(r)this.sql.exec('INSERT OR REPLACE INTO rooms VALUES (?,?)',r.id,JSON.stringify(r));
   else this.sql.exec('DELETE FROM rooms WHERE id=?',id)
  });
  this.tickets=new Map();this.hub.tick();
  this.ctx=ctx;
  this.lastTick=0;
 }
 async alarm(){this.hub.tick();if(this.hub.rooms.size)await this.ctx.storage.setAlarm(Date.now()+86400000)}
 async fetch(req){
  if(req.method==='POST'){
   for(const [k,t] of this.tickets)if(t.until<Date.now())this.tickets.delete(k);
   if(this.tickets.size>200)return new Response(null,{status:429});
   const ticket=crypto.randomUUID();this.tickets.set(ticket,{user:await req.json(),until:Date.now()+30000});
   return Response.json({ticket})
  }
  const key=req.headers.get('Sec-WebSocket-Protocol'),t=this.tickets.get(key);this.tickets.delete(key);
  if(!t||t.until<Date.now())return new Response(null,{status:403});
  const [browser,ws]=Object.values(new WebSocketPair());ws.accept();
  const send=data=>{try{if(ws.readyState===1)ws.send(JSON.stringify(data))}catch{}};
  this.hub.tick();
  const c=this.hub.connect(t.user,send);
  let at=0,n=0,last=Date.now(),closed=false;
  const cleanup=()=>{if(closed)return;closed=true;clearInterval(timer);this.hub.disconnect(c)};
  const timer=setInterval(()=>{if(Date.now()-this.lastTick>=2000){this.lastTick=Date.now();this.hub.tick()}if(Date.now()-last>95000){ws.close(1001,'idle');cleanup()}},3000);
  ws.addEventListener('close',cleanup);ws.addEventListener('error',cleanup);
  ws.addEventListener('message',e=>{
   if(typeof e.data!=='string'||e.data.length>65536)return ws.close(1009,'size');
   if(Date.now()-at>10000){n=0;at=Date.now()}
   if(++n>180)return ws.close(1008,'rate');
   try{
    const msg=JSON.parse(e.data);last=Date.now();
    if(msg.op==='ping')return send({type:'pong'});
    this.hub.act(c,msg);
    if(msg.op==='schedule')this.ctx.waitUntil(this.ctx.storage.setAlarm(Date.now()+86400000))
   }catch(err){send({type:'error',message:/[ء-ي]/.test(err.message)?err.message:'طلب غير صالح'})}
  });
  return new Response(null,{status:101,webSocket:browser,headers:{'Sec-WebSocket-Protocol':key}})
 }
}
