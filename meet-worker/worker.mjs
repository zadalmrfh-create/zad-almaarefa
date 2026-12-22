import {withRelay} from './relay.mjs';
import {initApple,registerApple,wakeApple} from './ios-calls.mjs';
import {backup} from './access.mjs';
import {member,resolve,jobs,summary} from './members.mjs';
import {Hub} from './engine.mjs';
import {WorkFiles} from './work-files.mjs';
import {dueRooms,nextAlarm,eligibleNotice,payload,grace} from './notices.mjs';
async function identify(request,env){
 const token=request.headers.get('Authorization')?.match(/^Bearer ([^ ]+)$/)?.[1];
 if(!token||token.length>6000||!env.FIREBASE_WEB_KEY)throw Error('token_or_config');
 const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(env.FIREBASE_WEB_KEY),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})});
 if(!r.ok)throw Error('identity_lookup_'+r.status);
 const u=(await r.json()).users?.[0];
 if(!u||u.disabled||!/^[-\w]{1,128}$/.test(u.localId))throw Error('invalid_or_disabled_account');
 const uid=u.localId;
 if(u.emailVerified===true&&env.ADMIN_EMAIL&&u.email===env.ADMIN_EMAIL)
  return {uid,role:'admin',name:(u.displayName||'الإدارة').slice(0,90)};
 return {uid,name:u.displayName||'مشارك',email:u.emailVerified===true?u.email:''}
}
export default {
 async scheduled(event,env,ctx){
  const hub=env.MEET.get(env.MEET.idFromName('academy'));
  ctx.waitUntil(hub.fetch('https://internal/notice-tick',{method:'POST'}));
 },
 async fetch(req,env){
  const url=new URL(req.url);
  if(req.headers.get('Origin')!==env.SITE_ORIGIN)return new Response(null,{status:403});
  const headers={'X-Zad-Dispatch':'11','X-Zad-Notices':'1','X-Zad-Devices':'2','X-Zad-Calendar':'3','X-Zad-Instant':'1','X-Zad-Resources':'1','X-Zad-Groups':'1','X-Zad-Sharing':'0','X-Zad-Homework':'3','X-Zad-Attendance':'2','X-Zad-Reports':'1','X-Zad-Visual':'1','Access-Control-Allow-Origin':env.SITE_ORIGIN,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
  if(req.method==='OPTIONS')return new Response(null,{headers,status:204});
  const hub=env.MEET.get(env.MEET.idFromName('academy'));
  if(url.pathname==='/android-device'&&req.method==='POST')return hub.fetch(req);
  if(['/ticket','/manage','/ios-device'].includes(url.pathname)&&req.method==='POST'){
   try{
    const user=await identify(req,env);
    const manage=url.pathname==='/manage';
    if(manage&&user.role!=='admin')return new Response(null,{status:403,headers});
    const payload=manage?await req.json():url.pathname==='/ios-device'?{...await req.json(),uid:user.uid}:user;
    const includeSchedule=url.pathname==='/ticket'&&url.searchParams.get('schedule')==='1';
    const t=await hub.fetch('https://internal'+url.pathname+(includeSchedule?'?schedule=1':''),{method:'POST',body:JSON.stringify(payload)});
    return new Response(t.body,{headers,status:t.status})
   }catch(e){
    if(/^identity_lookup_(429|5\d\d)$/.test(e.message))return Response.json({code:e.message.endsWith('429')?'AUTH_LIMIT':'AUTH_TEMP'},{status:503,headers});
    return new Response(null,{status:403,headers})}
  }
  if(req.method==='GET'&&['/ws','/calls'].includes(url.pathname)&&req.headers.get('Upgrade')?.toLowerCase()==='websocket')return hub.fetch(req);
  return new Response(null,{status:404,headers})
 }
};
const allowedErrors=new Set('script offline socket ice weak camera mic permission record renderer startup native memory'.split(' '));
export function diagnostics(sql,rows,now=Date.now()){
 sql.exec('CREATE TABLE IF NOT EXISTS diagnostics (time INTEGER, code TEXT, client TEXT, api INTEGER, phase TEXT, UNIQUE(time,code,client,api,phase))');
 sql.exec('DELETE FROM diagnostics WHERE time<?',now-604800000);
 if(rows===undefined)return [...sql.exec('SELECT time,code,client,api,phase FROM diagnostics ORDER BY time DESC LIMIT 100')];
 const accepted=[];
 if(!Array.isArray(rows)||rows.length>10)return accepted;
 for(const x of rows){
  if(!x||!allowedErrors.has(x.code)||!Number.isSafeInteger(x.time)||x.time<now-604800000||x.time>now+60000||
    !['android-0.45','android-0.44','android-0.43','android-0.42','android-0.41','android-0.40','android-0.39','android-0.38','android-0.37','android-0.36','web-35','android-0.35','web-34','android-0.34','web-33','android-0.33','web-32','android-0.32','web-31','android-0.31','web-30','android-0.30','web-29','android-0.29','web-28','android-0.28','web-27','android-0.27','web-26','android-0.26','web-14','web-16','web-25','android-0.25','web-24','android-0.24','web-23','android-0.23','web-22','android-0.22','web-21','android-0.21','web-19','android-0.20','android-0.19','web-18','android-0.18','android-0.14','android-0.15','android-0.16','android-0.17'].includes(x.client)||!['start','call','lobby'].includes(x.phase)||
    !Number.isInteger(x.api)||x.api<0||x.api>100)continue;
  sql.exec('INSERT OR IGNORE INTO diagnostics(time,code,client,api,phase) VALUES (?,?,?,?,?)',x.time,x.code,x.client,x.api,x.phase);
  accepted.push([x.time,x.code])
 }
 sql.exec('DELETE FROM diagnostics WHERE rowid IN (SELECT rowid FROM diagnostics ORDER BY time DESC LIMIT -1 OFFSET 500)');
 return accepted
}

export class Academy{
 constructor(ctx,env){
  this.env=env;
  this.sql=ctx.storage.sql;initApple(this.sql);
  this.enqueue=jobs(this.sql);
  this.sql.exec('CREATE TABLE IF NOT EXISTS members (uid TEXT PRIMARY KEY, profile TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS approvals (id TEXT PRIMARY KEY)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS study_groups (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
  this.hub=new Hub([...this.sql.exec('SELECT data FROM rooms'),...this.sql.exec('SELECT data FROM study_groups')].map(x=>JSON.parse(x.data)),(r,id)=>{
   if(r?.isGroup)this.sql.exec('INSERT OR REPLACE INTO study_groups VALUES (?,?)',r.id,JSON.stringify(r));
   else if(r)this.sql.exec('INSERT OR REPLACE INTO rooms VALUES (?,?)',r.id,JSON.stringify(r));
   else this.sql.exec('DELETE FROM rooms WHERE id=?',id)
  });
  this.sql.exec('CREATE TABLE IF NOT EXISTS portraits(uid TEXT PRIMARY KEY,photo TEXT NOT NULL)');
  this.sendingRoll=new Set();
  this.hub.onAttendance=r=>ctx.waitUntil(this.flushAttendance([r]));
  this.workFiles=new WorkFiles(this.sql,this.hub);
  this.hub.fileFor=(r,c,key)=>this.workFiles.validate(r,c,key);
  this.hub.memberActive=p=>this.lookup(p.uid)?.role===p.role;
  this.sql.exec('CREATE TABLE IF NOT EXISTS androidPush(key TEXT PRIMARY KEY, address TEXT NOT NULL, tag TEXT NOT NULL, updated INTEGER NOT NULL)');
  this.androidSent=new WeakMap();
  this.listeners=new Map();this.webDelivery=new WeakMap();
  this.sql.exec('CREATE TABLE IF NOT EXISTS callKeys(token TEXT PRIMARY KEY,uid TEXT,expires INTEGER)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS noticeKeys(token TEXT PRIMARY KEY,uid TEXT,role TEXT,device TEXT UNIQUE,expires INTEGER)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS webNoticeDone(room TEXT,uid TEXT,expires INTEGER,PRIMARY KEY(room,uid))');
  this.tickets=new Map();this.hub.tick();
  this.ctx=ctx;
  this.lastTick=0;
  this.hub.onRingStatus=r=>this.reportRings(r);
  this.hub.onScheduled=(rows,instant)=>{
   // Send the native event in the scheduling turn, even when a web push is still running.
   const now=Date.now(),due=dueRooms(rows,now);
   for(const room of due){if(instant)this.ring(room);this.notifyNative(room,null,now)}
   if(instant&&due.length)this.ctx.waitUntil(this.deliverNotices(now).catch(()=>console.warn('MEET_PUSH_RETRY')));
   this.ctx.waitUntil(this.planAlarm(false,true).catch(()=>{}))
  };
  let migrated=false;
  for(const r of this.hub.rooms.values())if(!r.ended&&r.end>Date.now())for(const u of r.people){
   if(!this.lookup(u.uid)){this.saveMember(member(u,u.role));migrated=true}
  }
  if(migrated)this.mirror();
  // Startup also picks up pending rooms saved by older clients.
  if(this.ctx.storage.getAlarm)this.ctx.waitUntil(this.planAlarm(true,true).catch(()=>{}));
 }
 async androidDevice(req){
  const key=req.headers.get('Authorization')?.match(/^Bearer ([-a-f0-9]{72})$/)?.[1];
  const n=Number(req.headers.get('content-length'));
  if(!key||!n||n>4800)return new Response(null,{status:400});
  const data=await req.json().catch(()=>null),now=Date.now();
  const row=[...this.sql.exec('SELECT uid,role,device FROM noticeKeys WHERE token=? AND expires>?',key,now)][0];
  if(!row||this.lookup(row.uid)?.role!==row.role)return new Response(null,{status:403});
  if(data?.receipt){
   if(!['posted','silent','blocked','failed'].includes(data.receipt))return new Response(null,{status:400});
   const r=this.hub.rooms.get(data.id),job=r&&this.androidSent.get(r)?.get(key);
   if(!job||job.uid!==row.uid||r.ended||r.calendarHidden||now>=Math.min(r.end,(r.instant?r.start:r.started)+60000))return new Response(null,{status:403});
   if(!job.receipt){job.receipt=data.receipt;this.reportRings(r)}
   return new Response(null,{status:204})
  }
  if(!data||typeof data.address!=='string'||!/^[A-Za-z0-9:_-]{30,4096}$/.test(data.address)||typeof data.tag!=='string'||!/^[-a-f0-9]{36}$/.test(data.tag))return new Response(null,{status:400});
  const prior=[...this.sql.exec('SELECT updated,address,tag FROM androidPush WHERE key=?',key)][0];
  if(prior?.address===data.address&&prior.tag===data.tag)return new Response(null,{status:204});
  if(prior&&now-prior.updated<3000)return new Response(null,{status:429});
  this.sql.exec('INSERT OR REPLACE INTO androidPush VALUES(?,?,?,?)',key,data.address,data.tag,now);
  return new Response(null,{status:204})
 }
 async wakeAndroid(r,now){
  const start=r.instant?r.start:r.started,until=Math.min(r.end,start+45000);
  if(!start||now<start||now>=until||r.ended||r.calendarHidden||!this.env.PUSH?.wakeMeet)return;
  let sent=this.androidSent.get(r);
  if(!sent)this.androidSent.set(r,sent=new Map());
  const deliveries=[];
  for(const p of r.people){
   if((!r.instant&&p.role!=='student')||!eligibleNotice(r,p,id=>this.lookup(id))||this.hub.peers(r).some(x=>x.uid===p.uid))continue;
   for(const d of this.sql.exec('SELECT a.key,a.address,a.tag FROM androidPush a JOIN noticeKeys n ON a.key=n.token WHERE n.uid=? AND n.role=? AND n.expires>? LIMIT 5',p.uid,p.role,now)){
    const listener=this.listeners.get(d.key);
    if(listener?.lastRing===r.id&&(listener.receipt&&listener.receipt!=='failed'||now-start<900))continue;
    const previous=sent.get(d.key);
    if(previous&&(previous.receipt||previous.status!=='retry'))continue;
    const job={uid:p.uid,status:'pending'};sent.set(d.key,job);
    deliveries.push((async()=>{
     try{
      job.status=await this.env.PUSH.wakeMeet(d.address,r.id,d.tag,until);
      if(job.status==='gone')this.sql.exec('DELETE FROM androidPush WHERE key=? AND address=?',d.key,d.address)
     }catch{job.status='retry'}
    })())
   }
  }
  if(deliveries.length){await Promise.all(deliveries);this.reportRings(r)}
 }
 async flushAttendance(rooms){
  let count=0;
  for(const r of rooms)for(const row of r.roll||[]){
   const id='attendance-'+r.id+'-'+row.uid;
   if(row.state!=='pending'||row.next>Date.now()||this.sendingRoll.has(id))continue;
   if(++count>10)return;
   this.sendingRoll.add(id);
   const teacher=r.people[0],student=r.people.find(p=>p.role==='student'&&p.uid===row.uid);
   try{
    if(!student||!this.hub.memberActive(teacher)||!this.hub.memberActive(student))row.state='review';
    else{
     const job={room:r.id,title:r.title,start:r.start,price:row.price,needsPrice:row.needsPrice,
      teacher:teacher.uid,teacherName:teacher.name,student:student.uid,studentName:student.name};
     const result=await this.env.PUSH.recordAttendance(job);
     if(result?.state==='denied'){
      // Older installations with read-only service accounts can still use the authenticated admin bridge.
      this.enqueue(id,{kind:'autoRoll',r:summary(r),p:student,price:row.price});
      row.state='bridge'
     }else if(['review','done'].includes(result?.state))row.state=result.state;
     else throw Error('retry')
    }
    if(row.state==='done')this.sql.exec('INSERT OR IGNORE INTO approvals VALUES (?)',id)
   }catch{
    row.attempts=(row.attempts||0)+1;row.next=Date.now()+Math.min(1800000,30000*2**Math.min(6,row.attempts));
   }finally{
    this.sendingRoll.delete(id);
    if(this.hub.rooms.get(r.id)===r){
     this.hub.persist(r);
     for(const c of this.hub.clients)if(c.role==='admin')this.hub.list(c)
    }
   }
  }
 }
 photo(uid){return [...this.sql.exec('SELECT photo FROM portraits WHERE uid=?',uid)][0]?.photo||''}
 savePhoto(c,photo){
  if(typeof photo!=='string'||photo.length>24000||photo&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo))throw Error('الصورة غير صالحة');
  if(photo)this.sql.exec('INSERT OR REPLACE INTO portraits VALUES (?,?)',c.uid,photo);
  else this.sql.exec('DELETE FROM portraits WHERE uid=?',c.uid);
  for(const x of this.hub.clients)if(x.uid===c.uid){
   x.photo=photo;x.send({type:'portrait',photo,name:x.name});
   if(x.live)for(const peer of this.hub.peers(this.hub.rooms.get(x.room)))if(peer.live)
    peer.send({type:'face',id:x.room,uid:x.peerId||x.uid,photo})
  }
 }
 async planAlarm(force=false,immediate=false){
  if(!this.ctx.storage.getAlarm)return;
  const now=Date.now(),rooms=[...this.hub.rooms.values()];
  let at=immediate&&dueRooms(rooms,now).length?now+1000:nextAlarm(rooms,now);
  // Revisit unanswered invitations while there is still time to pick up.
  for(const r of rooms)if(r.instant&&!r.ended&&!r.calendarHidden&&now<Math.min(r.end,r.start+45000)){
   for(const offset of [4500,12000,25000,37000])if(now<r.start+offset){
    at=Math.min(at??Infinity,r.start+offset);break
   }
  }
  const previous=await this.ctx.storage.getAlarm();
  if(at!==null&&(force||previous===null||at<previous))await this.ctx.storage.setAlarm(at)
 }
 async alarm(){
  this.hub.tick();
  try{await this.deliverNotices()}finally{await this.planAlarm(true)}
 }
 issueNotices(c,device){
  if(!['student','teacher'].includes(c.role)||this.lookup(c.uid)?.role!==c.role||typeof device!=='string'||!/^[a-f0-9-]{36}$/.test(device))return;
  const token=crypto.randomUUID()+crypto.randomUUID(),now=Date.now();
  this.sql.exec('DELETE FROM noticeKeys WHERE expires<=?',now);
  const old=[...this.sql.exec('SELECT token FROM noticeKeys WHERE device=?',device)][0];
  if(old){try{this.listeners.get(old.token)?.ws.close(1008,'renewed')}catch{}}
  this.sql.exec('INSERT OR REPLACE INTO noticeKeys VALUES (?,?,?,?,?)',token,c.uid,c.role,device,now+30*86400000);
  this.sql.exec('DELETE FROM noticeKeys WHERE uid=? AND token NOT IN (SELECT token FROM noticeKeys WHERE uid=? ORDER BY expires DESC LIMIT 5)',c.uid,c.uid);
  return token
 }
 notifyNative(r,only,now=Date.now()){
  for(const [key,s] of this.listeners){
   if(!s.notice||only&&key!==only||s.expires<=now||s.sent.has(r.id))continue;
   const p=r.people.find(p=>p.uid===s.uid&&p.role===s.role);
   if(!eligibleNotice(r,p,uid=>this.lookup(uid)))continue;
   try{s.ws.send(JSON.stringify(payload(r,now)));s.sent.add(r.id)}catch{}
  }
 }
 async deliverNotices(now=Date.now()){
  if(this.noticeRun)return this.noticeRun;
  this.noticeRun=this.runNotices(now);
  try{await this.noticeRun}finally{this.noticeRun=null}
 }
 async runNotices(now){
  for(const s of this.listeners.values())if(s.expires<=now)try{s.ws.close(1008,'expired')}catch{}
  this.sql.exec('DELETE FROM webNoticeDone WHERE expires<=?',now);
  this.sql.exec('DELETE FROM noticeKeys WHERE expires<=?',now);
  const due=dueRooms(this.hub.rooms.values(),now);
  this.sql.exec('DELETE FROM androidPush WHERE key NOT IN (SELECT token FROM noticeKeys)');
  const wake=[];
  for(const r of this.hub.rooms.values())if(!r.ended&&(r.instant||r.started)&&(r.instant?r.start:r.started)+45000>now)wake.push(this.wakeAndroid(r,now),wakeApple(this,r,now));
  if(wake.length)this.ctx.waitUntil(Promise.allSettled(wake));
  for(const r of due){
   if(r.instant)this.ring(r,undefined,now);
   this.notifyNative(r,null,now)
  }
  if(!this.env.PUSH)return;
  // Only assigned participants, per-room delivery and bounded retry while useful.
  let count=0;
  for(const r of due)for(const p of r.people){
   if(count>=12)return;
   if(r.ended||r.calendarHidden||Date.now()>=Math.min(r.end,r.start+grace))continue;
   const phase=r.instant?'instant':now>=r.start?'start':'reminder';
   const noticeKey=phase==='start'?'start:'+r.id:r.id;
   if(!eligibleNotice(r,p,uid=>this.lookup(uid))||[...this.sql.exec('SELECT 1 FROM webNoticeDone WHERE room=? AND uid=?',noticeKey,p.uid)].length)continue;
   if(phase==='start'&&this.hub.peers(r).some(x=>x.live&&x.uid===p.uid))continue;
   count++;
   try{
    const result=await this.env.PUSH.notifyMeet(p.uid,p.role,r.id,r.start,r.end,r.title,phase);
    if(r.instant){
     let statuses=this.webDelivery.get(r);
     if(!statuses)this.webDelivery.set(r,statuses=new Map());
     if(statuses.get(p.uid)!=='accepted')statuses.set(p.uid,result?.sent>0?'accepted':result?.done?'none':'retry');
     this.reportRings(r)
    }
    if(result?.done)this.sql.exec('INSERT OR IGNORE INTO webNoticeDone VALUES (?,?,?)',noticeKey,p.uid,r.start+86400000)
   }catch{console.warn('MEET_PUSH_RETRY')}
  }
 }
 lookup(uid){
  const row=[...this.sql.exec('SELECT profile FROM members WHERE uid=?',uid)][0];
  return row?JSON.parse(row.profile):null
 }
 issueCalls(c){
  if(c.role!=='student'||this.lookup(c.uid)?.role!=='student')return;
  const token=crypto.randomUUID()+crypto.randomUUID(),now=Date.now();
  this.sql.exec('DELETE FROM callKeys WHERE expires<=?',now);
  this.sql.exec('INSERT INTO callKeys VALUES (?,?,?)',token,c.uid,now+30*86400000);
  this.sql.exec('DELETE FROM callKeys WHERE uid=? AND token NOT IN (SELECT token FROM callKeys WHERE uid=? ORDER BY expires DESC LIMIT 4)',c.uid,c.uid);
  return token
 }
 callStream(req){
  const token=req.headers.get('Authorization')?.slice(7)||'';
  const notice=[...this.sql.exec('SELECT uid,role,expires FROM noticeKeys WHERE token=? AND expires>?',token,Date.now())][0];
  const row=notice||[...this.sql.exec('SELECT uid,expires FROM callKeys WHERE token=? AND expires>?',token,Date.now())][0];
  if(!row||this.lookup(row.uid)?.role!==(notice?.role||'student'))return new Response(null,{status:403});
  const [client,ws]=Object.values(new WebSocketPair());ws.accept();
  const old=this.listeners.get(token);if(old)old.ws.close(1000,'replaced');
  const remove=()=>{if(this.listeners.get(token)?.ws===ws)this.listeners.delete(token)};
  ws.addEventListener('close',remove);ws.addEventListener('error',remove);
  ws.addEventListener('message',e=>{
   const s=this.listeners.get(token);
   if(s?.ws!==ws)return;
   if(!this.acceptReceipt(s,e.data))ws.close(1008,'invalid receipt')
  });
  this.listeners.set(token,{...row,role:notice?.role||'student',notice:!!notice,ws,sent:new Set()});
  for(const r of this.hub.rooms.values())if(r.instant||this.hub.peers(r).some(p=>p.live&&p.role==='teacher'))this.ring(r,token);
  if(notice)for(const r of dueRooms(this.hub.rooms.values(),Date.now()))this.notifyNative(r,token);
  return new Response(null,{status:101,webSocket:client})
 }
 acceptReceipt(s,body){
  if(typeof body!=='string'||body.length>110)return false;
  let m;try{m=JSON.parse(body)}catch{return false}
  if(!m?.id||!['posted','blocked','failed','silent'].includes(m.status))return false;
  if(m.id===s.probe?.id){
   const p=s.probe;delete s.probe;
   if(p.until>Date.now())p.reply({type:'ringTest',status:m.status});
   return true
  }
  if(m.id!==s.lastRing||s.receipt)return true;
  const r=this.hub.rooms.get(m.id);
  if(r?.instant&&!r.ended&&Date.now()<r.start+60000){
   s.receipt=m.status;this.reportRings(r)
  }
  return true
 }
 testRing(c,device){
  if(!['student','teacher'].includes(c.role)||typeof device!=='string'||device.length!==36)return;
  const row=[...this.sql.exec('SELECT token FROM noticeKeys WHERE device=? AND uid=? AND role=? AND expires>?',device,c.uid,c.role,Date.now())][0];
  const s=this.listeners.get(row?.token);
  if(s&&s.uid===c.uid&&s.role===c.role&&this.lookup(c.uid)?.role===c.role){
   if(s.testAfter>Date.now())return c.send({type:'ringTest',status:'busy'});
   const id=crypto.randomUUID();s.testAfter=Date.now()+10000;
   s.probe={id,reply:c.send,until:s.testAfter};
   try{s.ws.send(JSON.stringify({kind:'probe',id,seconds:5}));return}catch{delete s.probe}
  }
  c.send({type:'ringTest',status:'offline'})
 }
 reportRings(r){
  const rows=r.people.map(p=>{
   const devices=[...this.listeners.values()].filter(s=>s.uid===p.uid&&s.lastRing===r.id);
   const results=[...(this.androidSent.get(r)?.values()||[])].filter(j=>j.uid===p.uid);
   const status=['posted','silent','blocked','failed'].find(k=>devices.some(s=>s.receipt===k)||results.some(j=>j.receipt===k))||(devices.length?'sent':'offline');
   const push=results.some(j=>j.status==='accepted')?'accepted':results.some(j=>j.status==='pending'||j.status==='retry')?'pending':results.length?'failed':undefined;
   return {name:p.name,role:p.role,status,web:this.webDelivery.get(r)?.get(p.uid),push}
  });
  for(const c of this.hub.clients)if(c.role==='admin'&&c.watchRing===r.id)c.send({type:'ringStatus',id:r.id,rows})
 }
 ring(r,only,now=Date.now()){
  // An instant invitation is independent of teacher attendance.
  const start=r?.instant?r.start:r?.started;
  if(!start||r.ended||r.calendarHidden||now<start||now>=Math.min(r.end,start+45000))return;
  for(const [key,s] of this.listeners){
   if(only&&key!==only)continue;
   const role=s.role||'student';
   if(role!=='student'&&!(r.instant&&s.notice&&role==='teacher'))continue;
   if(s.expires<=now||!r.people.some(p=>p.uid===s.uid&&p.role===role)||r.blocked.includes(s.uid)||this.hub.peers(r).some(p=>p.uid===s.uid))continue;
   const repeat=s.lastRing===r.id;
   if(repeat&&(!r.instant||!s.notice||s.receipt&&s.receipt!=='failed'||now-s.rangAt<4000||s.attempts>=5))continue;
   if(this.lookup(s.uid)?.role!==role)continue;
   try{
    s.ws.send(JSON.stringify({id:r.id,receipt:true,seconds:Math.ceil((Math.min(r.end,start+45000)-now)/1000)}));
    s.attempts=repeat?s.attempts+1:1;s.rangAt=now;
    s.lastRing=r.id;s.receipt=null;
    // A successful socket write does not guarantee a visible notification.
    if((only||repeat)&&r.instant)this.reportRings(r)
   }catch{}
  }
 }
 saveMember(u){
  if(this.lookup(u.uid)?.role!==u.role){
   this.sql.exec('DELETE FROM iosDevices WHERE uid=?',u.uid);
   this.sql.exec('DELETE FROM noticeKeys WHERE uid=?',u.uid);
   for(const s of this.listeners.values())if(s.uid===u.uid&&s.notice)try{s.ws.close(1008,'role changed')}catch{}
  }
  if(u.role!=='student'){
   this.sql.exec('DELETE FROM callKeys WHERE uid=?',u.uid);
   for(const s of this.listeners.values())if(s.uid===u.uid&&!s.notice)try{s.ws.close(1008,'disabled')}catch{}
  }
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
  if(m.action==='diagnostics')return ok(diagnostics(this.sql));
  if(m.action==='list'){
   const members=this.members();
   if(m.platformSync)return ok({members});
   if(!this.listeners)return ok(members);
   const online=new Set(),now=Date.now();
   for(const s of this.listeners.values())if(s.expires>now&&(s.ws.readyState===undefined||s.ws.readyState===1))online.add(s.uid);
   const enabled=new Set([...this.sql.exec('SELECT DISTINCT uid FROM noticeKeys WHERE expires>?',now)].map(x=>x.uid));
   const push=new Set([...this.sql.exec('SELECT DISTINCT n.uid FROM androidPush a JOIN noticeKeys n ON a.key=n.token WHERE n.expires>?',now)].map(x=>x.uid));
   return ok(members.map(p=>({...p,phoneStatus:online.has(p.uid)?'connected':push.has(p.uid)?'push':enabled.has(p.uid)?'offline':'disabled'})))
  }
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
  if(m.action==='pull')return ok([...this.sql.exec("SELECT id,payload FROM transfers WHERE id NOT LIKE 'remind-%' ORDER BY rowid LIMIT 40")].map(r=>({id:r.id,...JSON.parse(r.payload)})));
  if(m.action==='ack'){
   for(const id of m.ids){
    const job=[...this.sql.exec('SELECT payload FROM transfers WHERE id=?',id)][0];
    if(job){
     const j=JSON.parse(job.payload);
     if(j.kind==='autoRoll'){
      const r=this.hub.rooms.get(j.r.id),row=r?.roll?.find(x=>x.uid===j.p.uid);
      if(row){row.state='done';this.hub.persist(r);this.sql.exec('INSERT OR IGNORE INTO approvals VALUES (?)',id)}
     }
    }
    this.sql.exec('DELETE FROM transfers WHERE id=?',id)
   }
   return ok(true)
  }
  const r=this.hub.rooms.get(m.id),p=r?.people.find(x=>x.uid===m.uid&&x.role==='student');
  if(!r?.ended||!p)return bad();
  const id='attendance-'+r.id+'-'+p.uid;
  if(m.action==='approved')return ok(!![...this.sql.exec('SELECT id FROM approvals WHERE id=?',id)].length);
  if(m.action==='approve'&&r.roll?.some(x=>x.uid===p.uid))return bad();
  if(m.action==='approve'&&Number.isFinite(m.price)&&m.price>=0&&m.price<=100000){
   if([...this.sql.exec('SELECT id FROM approvals WHERE id=?',id)].length)return bad();
   this.sql.exec('INSERT INTO approvals VALUES (?)',id);
   this.enqueue(id,{kind:'attendance',r:summary(r),p,price:m.price});return ok(true)
  }
  return bad()
 }
 async fetch(req){
  if(req.method==='POST'){
   if(new URL(req.url).pathname==='/android-device')return this.androidDevice(req);
   if(new URL(req.url).pathname==='/notice-tick'){
    this.hub.tick();await Promise.all([this.flushAttendance(this.hub.rooms.values()),this.deliverNotices()]);await this.planAlarm(false);return Response.json({ok:true})
   }
   const data=await req.json();
   if(new URL(req.url).pathname==='/ios-device')return registerApple(this,data);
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
   // Reuse the exact role-filtered schedule from the socket after membership verification.
   // Old clients still receive just a ticket; no extra identity lookup or socket required.
   let schedule;
   if(new URL(req.url).searchParams.get('schedule')==='1')
    this.hub.list({...user,room:null,send:data=>{schedule=data}});
   const ticket=crypto.randomUUID();this.tickets.set(ticket,{user,until:Date.now()+30000});
   return Response.json(schedule?{ticket,schedule}:{ticket})
  }
  if(new URL(req.url).pathname==='/calls')return this.callStream(req);
  const key=req.headers.get('Sec-WebSocket-Protocol'),t=this.tickets.get(key);this.tickets.delete(key);
  if(!t||t.until<Date.now())return new Response(null,{status:403});
  const [browser,ws]=Object.values(new WebSocketPair());ws.accept();
  let scheduledId,c;
  const send=data=>{
   if(data.type==='scheduled'&&data.instant)scheduledId=data.rows[0]?.id;
   if(t.user.role==='admin'||t.user.role==='teacher'&&data.type==='scheduled'){
    // Direct reminders are derived from persisted rooms; no administration transfer.

    if(data.type==='cancelReminders'){
     this.sql.exec('DELETE FROM transfers WHERE id=?','remind-'+data.id);
     this.enqueue('cancel-'+data.id,{kind:'cancel',r:{id:data.id,people:data.people}})
    }
   }
   try{if(ws.readyState===1)ws.send(JSON.stringify(withRelay(data,c,this.env)))}catch{}};
  this.hub.tick();
  c=this.hub.connect({uid:t.user.uid,name:t.user.name,role:t.user.role},send);
  c.photo=this.photo(c.uid);send({type:'portrait',photo:c.photo,name:c.name});
  let photoAfter=0;
  let callAfter=0,reportAfter=0,at=0,n=0,last=Date.now(),closed=false;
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
    if(msg.op==='portrait'){
     if(Date.now()<photoAfter)throw Error('انتظر لحظة ثم حاول مجددًا');
     photoAfter=Date.now()+1000;return this.savePhoto(c,msg.photo)
    }
    if(msg.op==='workUpload'||msg.op==='workRead'){
     try{if(msg.op==='workUpload')this.workFiles.upload(c,msg);else this.workFiles.read(c,msg)}catch(err){send({type:'workError',key:msg.key,message:err.message})}return
    }
    if(msg.op==='diagnostics'){
     if(Date.now()<reportAfter||!Array.isArray(msg.rows))return;
     reportAfter=Date.now()+9000;
     try{send({type:'diagnosticsAck',accepted:diagnostics(this.sql,msg.rows)})}catch{}
     return
    }
    if(c.role==='admin'&&(msg.op==='schedule'&&!msg.groupId||msg.op==='makeGroup'&&!msg.source)){
     if(!Array.isArray(msg.people)||msg.people.length>3)throw Error('راجع المشاركين');
     msg.people=msg.people.map((p,i)=>{
      const u=this.lookup(p.uid);
      if(u?.role!==(i?'student':'teacher'))throw Error('راجع صلاحيات المشاركين في زاد ميت');
      return u
     })
    }
    if(msg.op==='testRing')return this.testRing(c,msg.device);
    if(msg.op==='enableNotices'){
     if(Date.now()<callAfter)return;
     callAfter=Date.now()+3000;
     return send({type:'noticeToken',token:this.issueNotices(c,msg.device)||''})
    }
    if(msg.op==='enableCalls'){
     if(Date.now()<callAfter)return;
     callAfter=Date.now()+3000;
     return send({type:'callToken',token:this.issueCalls(c)||''})
    }
    const starting=msg.op==='join'&&c.role==='teacher'&&!this.hub.rooms.get(msg.id)?.started;
    this.hub.act(c,msg);
    if(msg.op==='schedule'&&msg.instant&&c.role==='admin'){
     const r=this.hub.rooms.get(scheduledId);scheduledId=null;
     if(r?.instant){c.watchRing=r.id;this.reportRings(r)}
    }
    if(c.live&&(msg.op==='join'||msg.op==='admit')){
     const live=this.hub.peers(this.hub.rooms.get(c.room)).filter(x=>x.live);
     const added=msg.op==='join'?c:live.find(x=>x.uid===msg.target);
     if(added)for(const x of live){
      if(x.photo)added.send({type:'face',id:c.room,uid:x.peerId||x.uid,photo:x.photo});
      if(added!==x&&added.photo)x.send({type:'face',id:c.room,uid:added.peerId||added.uid,photo:added.photo})
     }
    }
    if(starting&&c.live&&!this.hub.rooms.get(c.room)?.instant)try{const room=this.hub.rooms.get(c.room);this.ring(room);this.ctx.waitUntil(this.wakeAndroid(room,Date.now()));this.ctx.waitUntil(wakeApple(this,room))}catch{}
    if(msg.op==='end')for(const s of this.listeners.values())if(this.hub.rooms.get(msg.id)?.people.some(p=>p.uid===s.uid))try{s.ws.send(JSON.stringify({id:msg.id,seconds:0}))}catch{}
    if(['end','calendarDelete'].includes(msg.op))this.ctx.waitUntil(this.planAlarm(false,true).catch(()=>{}))
   }catch(err){send({type:'error',message:/[ء-ي]/.test(err.message)?err.message:'طلب غير صالح'})}
  });
  return new Response(null,{status:101,webSocket:browser,headers:{'Sec-WebSocket-Protocol':key}})
 }
}

