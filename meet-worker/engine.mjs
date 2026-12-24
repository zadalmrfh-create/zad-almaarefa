import {suggestedPrice,validPrice} from '../dashboard/meet/rates.mjs';
// One authoritative clock and scheduler for the entire academy.
const minute=60000, early=5*minute, retention=30*86400000;
function check(ok,msg='غير مسموح بهذا الإجراء'){if(!ok)throw Error(msg)}
function line(v,n){check(typeof v==='string'&&v.trim()&&v.length<=n,'راجع طول النص');return v.trim()}
const valid=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(id);
const limit=r=>r.start+240*minute;
const planned=r=>r.plannedEnd??r.end;
const timing=r=>({plannedEnd:planned(r),hardEnd:limit(r),autoContinue:r.autoContinue!==false,phase:r.phase||'scheduled'});
function feasible(all){
 const points=[];
 for(const r of all) if(!r.ended) points.push([r.start-early,1,r],[planned(r),-1,r]);
 const active=new Set();
 for(const [,d,r] of points.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
  if(d<0){active.delete(r);continue}
  check(active.size<3,'الحد الأقصى ٣ حصص متزامنة بما فيها فترة الدخول');
  for(const other of active)check(!r.people.some(x=>other.people.some(y=>y.uid===x.uid)),'موعد متداخل لنفس المعلّم أو الطالب');
  active.add(r)
 }
}
function quizView(r,c){
 const q=r.quiz;if(!q)return null;
 const host=c.role!=='student',mine=q.answers.find(a=>a.uid===c.uid);
 return {id:q.id,text:q.text,choices:q.choices,until:q.until,closed:q.closed,
  mine:mine?.choice,count:q.answers.length,
  ...(host||q.closed?{correct:q.correct}:{}),
  ...(host?{answers:q.answers.map(a=>({name:r.people.find(p=>p.uid===a.uid)?.name||'طالب',choice:a.choice}))}:{})}
}
function quizAction(r,c,m,now){
 const host=c.role!=='student',q=r.quiz;
 if(m.op==='quizStart'){
  check(host&&(!q||q.closed),'أنهِ السؤال السابق أولًا');
  check(Array.isArray(m.choices)&&m.choices.length>=2&&m.choices.length<=4);
  const choices=m.choices.map(x=>line(x,100));
  check(new Set(choices).size===choices.length,'الاختيارات لازم تكون مختلفة');
  check(Number.isInteger(m.correct)&&m.correct>=0&&m.correct<choices.length);
  check([15,30,60,120,300].includes(m.seconds));
  r.quiz={id:crypto.randomUUID(),text:line(m.text,300),choices,correct:m.correct,answers:[],closed:false,until:Math.min(r.end,now+1000*m.seconds)};
  return
 }
 check(q&&!q.closed&&q.id===m.question&&now<q.until,'انتهى السؤال');
 if(m.op==='quizEnd'){check(host);q.closed=true;return}
 check(!host&&Number.isInteger(m.choice)&&m.choice>=0&&m.choice<q.choices.length);
 check(!q.answers.some(a=>a.uid===c.uid),'تم تسجيل إجابتك بالفعل');
 q.answers.push({uid:c.uid,choice:m.choice})
}

// Links belong to the existing room or permanent group. No change to its roster or ACL.
function libraryLinks(r){
 const entries=Array.isArray(r.resources)?r.resources:[];
 return r.recording?[...entries,{id:'legacy',kind:'recording',title:'تسجيل الحصة',url:r.recording,at:r.ended||r.start}]:entries
}
function libraryURL(value,kind){
 let u;try{u=new URL(line(value,1024))}catch{throw Error('أدخل رابط HTTPS صالحًا')}
 check(u.protocol==='https:'&&!u.username&&!u.password&&!u.port,'أدخل رابط HTTPS آمنًا');
 if(kind==='recording')check(['drive.google.com','mega.nz'].includes(u.hostname),'استخدم رابط MEGA أو Google Drive للتسجيل');
 return u.href
}
function libraryAction(r,m,now){
 check(!r.archived,'الفصل مؤرشف');
 const entries=r.resources||[],old=libraryLinks(r).find(x=>x.id===m.item);
 if(m.action==='remove'){
  check(old,'الرابط غير موجود');
  if(old.id==='legacy')r.recording='';else r.resources=entries.filter(x=>x.id!==old.id);
  return
 }
 check(m.action==='add'||m.action==='edit');
 check(m.action==='add'?entries.length<30:!!old,'راجع الروابط وحدها الأقصى ٣٠ رابطًا');
 check(['material','recording'].includes(m.kind));
 if(m.kind==='recording'){
  check(!r.isGroup&&r.ended&&r.logs.some(x=>x.role==='teacher'),'التسجيلات للحصص المنتهية التي حضرها المعلم فقط')
 }
 check(old?.id!=='legacy'||m.kind==='recording');
 const item={id:old?.id==='legacy'||!old?crypto.randomUUID():old.id,kind:m.kind,title:line(m.title,100),url:libraryURL(m.url,m.kind),at:old?.at||now};
 if(old?.id==='legacy'){check(entries.length<30,'بلغت الحصة حد الروابط');r.recording=''}
 r.resources=old&&old.id!=='legacy'?entries.map(x=>x.id===old.id?item:x):[...entries,item]
}

const completed=new WeakMap();
export class Hub{
 constructor(rows=[],save=()=>{},clock=Date.now){
  this.clock=clock;this.save=save;this.clients=new Set();this.rooms=new Map();
  this.groups=new Map();this.memberActive=()=>true;
  for(const r of rows){
   if(r.isGroup){this.groups.set(r.id,r);continue}
   this.rooms.set(r.id,r);
   if(r.logs.some(x=>!x.out)){for(const x of r.logs)if(!x.out){x.out=Math.min(r.end,r.lastSeen||x.in);x.outReason='server'}this.save(r)}
  }
 }
 connect(user,send){
  const c={...user,send,room:null};this.clients.add(c);this.list(c);return c
 }
 peers(r){return [...this.clients].filter(c=>c.room===r.id)}
 list(c){
  const rows=[],byGroup=new Map();
  for(const r of this.rooms.values()){
   if(c.role!=='admin'&&!r.people.some(x=>x.uid===c.uid&&x.role===c.role))continue;
   const {id,title,start,end,ended,teacher,recording,started}=r;
   const row={...timing(r),id,title,start,end,ended,teacher,recording,started,count:this.peers(r).filter(x=>x.live).length,rated:r.reviews.some(x=>x.uid===c.uid),attended:r.logs.some(x=>x.uid===c.uid)};
   if(c.role!=='admin'&&r.instant&&!ended&&!r.calendarHidden&&!r.blocked.includes(c.uid)&&
     this.clock()>=start&&this.clock()<Math.min(end,start+45000)&&!this.peers(r).some(p=>p.uid===c.uid))
    row.inviteUntil=Math.min(end,start+45000);
   if(c.role==='admin')Object.assign(row,{instant:!!r.instant,people:r.people,logs:r.logs,reviews:r.reviews,price:r.price??suggestedPrice(r.title),roll:r.roll||[]});
   if(ended&&ended>=start-early&&c.role!=='admin'){
    let data=completed.get(r);if(!data){data=attendance(r);completed.set(r,data)}
    row.attendance=c.role==='teacher'?data:data.filter(x=>x.uid===c.uid)
   }
   if(ended)row.smartReport=smartReport(r,c);
   row.calendarHidden=!!r.calendarHidden;row.groupId=r.groupId;row.resources=libraryLinks(r);addWork(row,r,c);
   if(r.groupId){if(!byGroup.has(r.groupId))byGroup.set(r.groupId,[]);byGroup.get(r.groupId).push(r)}
   rows.push(row)
  }
  const groups=[];
  for(const g of this.groups.values()){
   if(c.role!=='admin'&&!g.people.some(x=>x.uid===c.uid&&x.role===c.role))continue;
   const info={id:g.id,title:g.title,isGroup:true,teacher:g.teacher,archived:g.archived};
   if(c.role!=='student')info.students=g.people.slice(1).map(x=>x.name);
   info.resources=libraryLinks(g);addWork(info,g,c);info.progress=classProgress(g,byGroup.get(g.id)||[],c,this.clock());groups.push(info)
  }
  c.send({type:'list',groups,rows,now:this.clock(),role:c.role,uid:c.uid})
 }
 lists(){for(const c of this.clients)this.list(c)}
 broadcast(r){
  this.updateDeadline(r,this.clock());
  const clients=this.peers(r),live=clients.filter(x=>x.live);
  const info=x=>({visual:x.visual,permissions:permissions(r,x),uid:x.peerId||x.uid,accountUid:x.uid,device:x.device||1,name:x.name,role:x.role,hand:x.hand,handAt:x.handAt||0,consent:x.consent,muted:x.muted,videoOff:x.videoOff,share:x.share});
  for(const x of clients)x.send(x.live?{type:'room',reportVersion:1,...timing(r),id:r.id,selfId:x.peerId||x.uid,quiz:quizView(r,x),end:r.end,members:live.map(info),waiting:x.role==='student'?[]:clients.filter(y=>!y.live).map(info),blocked:x.role==='student'?[]:r.people.filter(p=>r.blocked.includes(p.uid)),rec:live.some(y=>y.recording),recorder:live.find(y=>y.recording)?.peerId||live.find(y=>y.recording)?.uid||'',chat:r.chat}:{type:'waiting',id:r.id});
 }
 stopRec(r){for(const c of this.peers(r))c.recording=false}
 admit(c,r){
  check(r.logs.length<400,'بلغت الحصة حد إعادة الاتصال');
  if(!c.consent)this.stopRec(r);
  c.live=true;c.lastQualityAt=0;c.log={uid:c.uid,peerId:c.peerId||c.uid,name:c.name,role:c.role,device:c.device||1,in:this.clock(),out:0};r.logs.push(c.log);
  if(c.role==='teacher'&&!r.started)r.started=this.clock();
  // Only admission establishes presence. A second teacher device and reconnects share the account key.
  const live=this.peers(r).filter(x=>x.live);
  if(this.onAttendance&&live.some(x=>x.role==='teacher'&&x.uid===r.people[0].uid)){
   for(const p of r.people.slice(1))if(live.some(x=>x.role==='student'&&x.uid===p.uid)&&!r.roll?.some(x=>x.uid===p.uid)){
    const price=r.price??suggestedPrice(r.title);
    (r.roll??=[]).push({uid:p.uid,price:price??0,needsPrice:price==null,at:this.clock(),state:'pending'})
   }
  }
  this.persist(r);
  if(r.roll?.some(x=>x.state==='pending'))this.onAttendance?.(r)
 }
 persist(r){r.lastSeen=this.clock();this.save(r)}
 remove(c,r,why){
  if(c.live){c.log.out=Math.min(this.clock(),r.end);c.log.outReason=why==='انقطع الاتصال'?'disconnect':why==='غادرت الحصة'?'leave':why==='تم إخراجك من الحصة'?'removed':'ended'}
  c.upload=null;c.room=null;c.live=false;c.recording=false;c.send({type:'left',id:r.id,why});
 }
 disconnect(c){
  this.clients.delete(c);const r=this.rooms.get(c.room);
  if(r){this.remove(c,r,'انقطع الاتصال');this.persist(r);this.broadcast(r);this.lists()}
 }
 finish(r,why){
  r.ended=Math.min(this.clock(),r.end);r.finishReason=why;
  const data=attendance(r);
  for(const x of this.peers(r)){
   const own=x.role==='student'?data.filter(v=>v.uid===x.uid):data;
   const summary=own.map(v=>(x.role==='student'?'حضورك':v.name)+' • '+(v.total?(v.shared?Math.floor(v.shared/60000)+' د و'+Math.floor(v.shared/1000%60)+' ث مع المعلّم ('+v.percent+'٪)':v.present?'بدون وقت مشترك':'غائب'):'لم يحضر المعلّم')).join(' | ');
   this.remove(x,r,why+(summary?' — '+summary:''))
  }
  this.persist(r);this.lists()
 }
 // Only the booked interval reserves a slot. An overrun never cancels a later booking.
 updateDeadline(r,now){
  const due=planned(r),cap=limit(r);
  if(r.ended||now<due||due>=cap||!r.started)return false;
  if((r.phase==='overtime'||r.phase==='grace')&&now>=r.end)return false;
  const live=this.peers(r).filter(x=>x.live);
  const together=live.some(x=>x.role==='teacher')&&live.some(x=>x.role==='student');
  const running=together&&r.autoContinue!==false;
  const phase=running?'overtime':'grace';
  if(r.phase===phase)return false;
  const base=r.phase==='overtime'?now:due;
  const next=running?cap:Math.min(cap,base+10*minute);
  r.plannedEnd=due;r.end=next;r.phase=phase;
  this.persist(r);
  return true
 }
 tick(){
  const now=this.clock();
  for(const r of this.rooms.values()){
   if(!r.ended&&r.quiz&&!r.quiz.closed&&now>=r.quiz.until){r.quiz.closed=true;this.persist(r);this.broadcast(r)}
   const changed=this.updateDeadline(r,now);
   if(!r.ended&&now>=r.end)this.finish(r,now>=limit(r)?'انتهت الساعات الأربع':r.phase==='grace'?'انتهت مهلة الرجوع':'انتهى الموعد');
   else if(changed){this.broadcast(r);this.lists()}
   if(r.ended&&now-r.ended>retention){this.rooms.delete(r.id);this.save(null,r.id);this.lists()}
   else if(!r.ended&&now-r.lastSeen>=60000&&this.peers(r).length)this.persist(r)
  }
 }
 act(c,m){
  check(this.clients.has(c));this.tick();
  const admin=c.role==='admin',now=this.clock(),op=m.op;
  if(op==='list')return this.list(c);
  if(op==='ringStatus'){
   check(admin);
   const room=this.rooms.get(m.id);
   if(room?.instant&&!room.ended&&room.start+120000>now){
    c.watchRing=room.id;this.onRingStatus?.(room)
   }
   return
  }
  const group=this.groups.get(m.id);
  const owner=g=>admin||c.role==='teacher'&&g.people[0].uid===c.uid;
  if(op==='makeGroup'){
   check(admin,'إنشاء الفصول للإدارة فقط');
   check(this.groups.size<200,'بلغت المنصة حد الفصول');
   const source=this.rooms.get(m.source);
   if(m.source)check(source&&owner(source),'اختر حصة تخصك');
   else check(admin);
   const people=source?.people||m.people;
   check(Array.isArray(people)&&people.length>=2&&people.length<=3,'اختر معلمًا وطالبًا أو طالبين');
   const roster=people.map((x,i)=>{
    check(valid(x.uid)&&x.role===(i?'student':'teacher')&&this.memberActive(x),'راجع الحسابات النشطة');
    return {uid:x.uid,name:line(x.name,90),role:x.role}
   });
   check(new Set(roster.map(x=>x.uid)).size===roster.length,'لا تكرر نفس الطالب');
   const title=line(m.title,80);
   check(![...this.groups.values()].some(x=>x.teacherId===roster[0].uid&&x.title===title),'اسم الفصل مستخدم مع هذا المعلم');
   const g={id:crypto.randomUUID(),isGroup:true,title,teacherId:roster[0].uid,teacher:roster[0].name,people:roster,tasks:[],archived:false};
   this.groups.set(g.id,g);this.persist(g);
   if(source&&!source.groupId){source.groupId=g.id;this.persist(source)}
   c.send({type:'groupCreated',id:g.id});return this.lists()
  }
  if(op==='archiveGroup'){
   check(group&&admin&&typeof m.archive==='boolean');
   group.archived=m.archive;this.persist(group);return this.lists()
  }
  if(op==='library'){
   const scope=group||this.rooms.get(m.id);
   check(!c.room&&scope&&owner(scope),'إدارة المكتبة للمعلم المسؤول أو الإدارة خارج الحصة');
   libraryAction(scope,m,now);this.persist(scope);return this.lists()
  }
  if(group&&op==='homework'){
   check(!c.room,'افتح قسم الواجبات بعد مغادرة الحصة');
   check(owner(group)||c.role==='student'&&group.people.slice(1).some(x=>x.uid===c.uid));
   check(!group.archived||m.action==='list','الفصل مؤرشف');
   if(m.file){check(this.fileFor);m={...m,file:this.fileFor(group,c,m.file)}}
   homework(group,c,m,now);
   if(m.action!=='list'){this.persist(group);this.lists()}
   return c.send({type:'homework',id:group.id,tasks:tasks(group,c)})
  }
  if(op==='schedule'){
   check(admin,'تثبيت المواعيد للإدارة فقط');
   check(m.instant===undefined||typeof m.instant==='boolean');
   if(m.instant){check(!c.room,'غادر الحصة الحالية أولًا');m={...m,starts:[now]}}
   if(m.groupId){
    const g=this.groups.get(m.groupId);
    check(g&&owner(g)&&!g.archived&&g.people.every(p=>this.memberActive(p)),'راجع حالة الفصل وأعضائه');
    m={...m,people:g.people}
   }else check(admin);
   check(Array.isArray(m.people)&&m.people.length>=2&&m.people.length<=3);
   const people=m.people.map((x,i)=>{check(valid(x.uid)&&(x.uid!==c.uid||i===0&&m.groupId));return {uid:x.uid,name:line(x.name,90),role:i?'student':'teacher'}});
   check(new Set(people.map(x=>x.uid)).size===people.length);
   check(m.price===undefined||validPrice(m.price),'راجع سعر الحصة');
   const title=line(m.title,80);check(Number.isInteger(m.minutes)&&m.minutes>=1&&m.minutes<=240,'اكتب مدة من ١ إلى ٢٤٠ دقيقة');
   check(Array.isArray(m.starts)&&m.starts.length>=1&&m.starts.length<=12&&this.rooms.size+m.starts.length<=300,'راجع عدد المواعيد');
   const rows=m.starts.map(start=>{
    check(Number.isSafeInteger(start)&&start>=now-early&&start<=now+180*86400000,'اختر موعدًا خلال الستة أشهر القادمة');
    return {id:crypto.randomUUID(),instant:!!m.instant,price:m.price??suggestedPrice(title),groupId:m.groupId||null,start,end:start+m.minutes*minute,autoContinue:m.autoContinue!==false,title,teacher:people[0].name,people,logs:[],chat:[],reviews:[],blocked:[],ended:0,started:0,recording:''}
   });
   feasible([...this.rooms.values(),...rows]);
   for(const r of rows){this.rooms.set(r.id,r);this.persist(r)}
   this.onScheduled?.(rows,!!m.instant);
   c.send({type:'scheduled',rows,...(m.instant?{instant:true}:{})});return this.lists()
  }
  const r=this.rooms.get(m.id);check(r,'الحصة غير موجودة');
  const person=r.people.find(x=>x.uid===c.uid&&x.role===c.role);
  check(admin||person);
  if(op==='setPrice'){
   check(admin&&!r.ended&&!r.roll?.length&&validPrice(m.price),'راجع السعر قبل تسجيل الحضور');
   r.price=m.price;this.persist(r);return this.lists()
  }
  if(op==='calendarDelete'||op==='calendarRestore'){
   check(admin&&!c.room,'حذف المواعيد واستعادتها للإدارة خارج الحصة فقط');
   if(op==='calendarRestore'){
    check(r.calendarHidden&&r.ended,'الموعد غير محذوف');r.calendarHidden=false;this.persist(r);return this.lists()
   }
   check(!r.calendarHidden,'الموعد محذوف بالفعل');
   check(r.ended||!r.started&&!this.peers(r).length,'أنه الحصة الجارية أولًا');
   r.calendarHidden=true;
   if(!r.ended){c.send({type:'cancelReminders',id:r.id,people:r.people});return this.finish(r,'ألغت الإدارة الموعد')}
   this.persist(r);return this.lists()
  }
  if(op==='homework'){
   check(!c.room,'افتح قسم الواجبات بعد مغادرة الحصة');
   if(m.file){check(this.fileFor);m={...m,file:this.fileFor(r,c,m.file)}}
   homework(r,c,m,now);
   if(m.action!=='list'){this.persist(r);this.lists()}
   return c.send({type:'homework',id:r.id,tasks:tasks(r,c)})
  }
  if(op==='history'){check(admin);return c.send({type:'history',id:r.id,chat:r.chat})}
  if(op==='review'){
   check(c.role==='student'&&r.ended&&r.logs.some(x=>x.uid===c.uid)&&!r.reviews.some(x=>x.uid===c.uid));
   check([1,2,3,4,5].includes(m.score));r.reviews.push({uid:c.uid,score:m.score,note:String(m.note||'').slice(0,400)});this.persist(r);return this.lists()
  }
  if(op==='resource'){
   check((admin||c.role==='teacher')&&r.ended&&r.logs.some(x=>x.role==='teacher'));
   const url=new URL(line(m.url,1024));check(url.protocol==='https:'&&['mega.nz','drive.google.com'].includes(url.hostname)&&!url.username&&!url.password,'استخدم رابط MEGA أو Google Drive آمن');
   r.recording=url.href;this.persist(r);return this.lists()
  }
  // A device may still send a queued ICE candidate while its leave is in flight.
  // Only ignore messages from an admitted, already-closed session; never forward them.
  if(op==='reportQuality'&&(r.ended||c.room!==r.id||!c.live))return;
  if(op==='signal'&&(c.room!==r.id||!c.live)&&r.logs.some(l=>l.uid===c.uid&&(l.peerId||l.uid)===(c.peerId||c.uid)&&l.out))return;
  check(!r.ended&&now<r.end,'انتهت الحصة');
  if(op==='end'&&admin){if(!r.started&&now<r.start)c.send({type:'cancelReminders',id:r.id,people:r.people});return this.finish(r,'أنهت الإدارة الحصة')}
  if(op==='extend'){
   check(admin,'التمديد للإدارة فقط');
   check(now>=r.start-early&&r.end<limit(r),'الحد الأقصى بعد التمديد أربع ساعات');
   const end=Math.min(r.end+15*minute,limit(r));
   feasible([...this.rooms.values()].map(v=>v===r?{...r,plannedEnd:end,end}:v));
   r.end=r.plannedEnd=end;r.phase='scheduled';this.persist(r);this.broadcast(r);return this.lists()
  }
  check(now>=r.start-early,'الدخول متاح قبل الموعد بخمس دقائق');
  if(op==='join'){
   check(r.logs.length<400,'بلغت الحصة حد إعادة الاتصال');
   check(!c.room,'أغلق الجلسة المفتوحة أولًا');
   const same=[...this.clients].filter(x=>x.room&&x.uid===c.uid);
   const deviceKey=typeof m.deviceKey==='string'&&/^[a-zA-Z0-9_-]{16,128}$/.test(m.deviceKey)?m.deviceKey:null;
   if(!admin&&same.length){
    check(c.role==='teacher'&&m.multiDevice===true&&deviceKey&&same.length===1&&same[0].room===r.id&&same[0].deviceKey!==deviceKey,'أغلق الجلسة المفتوحة أولًا');
   }
   const inRoom=same.filter(x=>x.room===r.id);
   const second=c.role==='teacher'&&inRoom.some(x=>x.peerId===c.uid||!x.peerId);
   // Only the additional teacher seat uses a distinct signalling identity.
   c.peerId=second?'device-'+crypto.randomUUID():c.uid;
   c.device=second?2:1;c.deviceKey=deviceKey;
   check(!r.blocked.includes(c.uid),'بانتظار رفع المنع من المعلّم أو الإدارة');
   check(this.peers(r).length<5&&(!admin||!this.peers(r).some(x=>x.role==='admin')),'المقعد مشغول');
   Object.assign(c,{room:r.id,visual:m.visual===true?'off':undefined,live:false,hand:false,muted:false,videoOff:false,share:false,recording:false,consent:m.consent===true});
   if(c.role!=='student')this.admit(c,r);
   this.broadcast(r);return this.lists()
  }
  check(c.room===r.id);
  if(op==='leave'){this.remove(c,r,'غادرت الحصة');this.persist(r);this.broadcast(r);return this.lists()}
  check(c.live);
  const host=c.role!=='student',target=this.peers(r).find(x=>(x.peerId||x.uid)===m.target);
  if(op==='reportQuality'){
   // Only the currently admitted device may report its own aggregate metrics.
   // Stale/disallowed clients cannot write other participants' data.
   if(c.role==='admin'||!c.log||c.log.out||(c.lastQualityAt&&now-c.lastQualityAt<25000))return;
   if(addQuality(c.log,m.sample)){c.lastQualityAt=now;this.persist(r)}
   return
  }
  if(op==='visual'){
   check(['camera','screen','board','off'].includes(m.value));
   const value=(m.value==='camera'&&c.videoOff||['screen','board'].includes(m.value)&&!host&&!c.share)?'off':m.value;
   if(c.visual!==value){
    c.visual=value;
    for(const other of this.peers(r))if(other.live&&other!==c)other.send({type:'visual',id:r.id,uid:c.peerId||c.uid,value})
   }
   return
  }
  if(['quizStart','quizAnswer','quizEnd'].includes(op)){
   quizAction(r,c,m,now);this.persist(r);this.broadcast(r);return
  }
  if(op==='signal'){
   if(!target?.live&&r.logs.some(entry=>(entry.peerId||entry.uid)===m.target&&entry.out))return; // Ignore late signals only for former participants.
   check(target?.live&&target!==c&&JSON.stringify(m.data).length<62000);
   const d=m.data;
   check(['offer','answer'].includes(d?.type)&&typeof d.sdp==='string'||typeof d?.candidate==='string');
   return target.send({type:'signal',from:c.peerId||c.uid,id:r.id,data:d})
  }
  if(op==='end'){check(host);return this.finish(r,'انتهت الحصة')}
  if(op==='permit'){
   check(host&&target?.live&&target.role==='student'&&m.key==='chat'&&typeof m.on==='boolean');
   const rights=r.rights??=[];
   let entry=rights.find(x=>x.uid===target.uid);
   if(!entry){entry={uid:target.uid};rights.push(entry)}
   entry[m.key]=m.on;this.persist(r);this.broadcast(r);return
  }
  if(op==='dm'||op==='file')throw Error('استخدم محادثات زاد المعرفة أو قسم الواجبات');
  if(op==='chat'){
   check(!String(m.text||'').trim().startsWith('/'),'استخدم قسم الواجبات خارج الحصة');
   check(host||permissions(r,c).chat,'المحادثة العامة مغلقة');
   check(r.chat.length<300,'تم بلوغ حد الرسائل');const body=line(m.text,500);
   r.chat.push({name:c.name,body,at:now});this.persist(r);
   for(const x of this.peers(r))if(x.live)x.send({type:'message',message:r.chat.at(-1)});return
  }else if(op==='hand'){if(m.on&&!c.hand)c.handAt=now;c.hand=!!m.on}
  else if(op==='consent'){c.consent=m.on===true;if(!c.consent)this.stopRec(r)}
  else if(op==='record'){
   check(host);
   check(!m.on||!this.peers(r).some(x=>x!==c&&x.recording),'التسجيل بدأ بالفعل على جهاز آخر');
   check(!m.on||this.peers(r).every(x=>!x.live||x.consent),'التسجيل يحتاج موافقة كل الحاضرين');c.recording=!!m.on
  }else if(op==='restore'){
   check(host);r.blocked=r.blocked.filter(x=>x!==m.target);this.persist(r)
  }else{
   check(host&&target?.role==='student');
   if(op==='admit'){check(!target.live);this.admit(target,r)}
   else if(op==='kick'){r.blocked.push(target.uid);this.remove(target,r,'تم إخراجك من الحصة');this.persist(r)}
   else if(op==='lowerHand')target.hand=false;
   else if(op==='mute')target.muted=!!m.on;
   else if(op==='camera')target.videoOff=!!m.on;
   else if(op==='share')target.share=!!m.on;
   else check(false)
  }
  this.broadcast(r);if(['admit','kick'].includes(op))this.lists()
 }
 clientsHasUid(uid){return [...this.clients].some(c=>c.room&&c.uid===uid)}
}


// Use admitted intervals only. Merge duplicates before intersecting with the teacher.
export function attendance(r){
 const end=Math.min(r.ended,r.end);
 function spans(uid){
  const result=[];
  for(const x of r.logs.filter(l=>l.uid===uid).sort((a,b)=>a.in-b.in)){
   const a=Math.max(x.in,r.start-300000),b=Math.min(end,x.out||end);
   if(!(a<b))continue;
   const last=result.at(-1);
   if(last&&a<=last[1])last[1]=Math.max(last[1],b);else result.push([a,b])
  }
  return result
 }
 const sum=a=>a.reduce((n,[x,y])=>n+y-x,0);
 const teacher=spans(r.people[0].uid),total=sum(teacher);
 return r.people.slice(1).map(p=>{
  const times=spans(p.uid);
  let shared=0,late=0,i=0;
  for(const [a,b] of times){
   while(i<teacher.length&&teacher[i][1]<=a)i++;
   for(let j=i;j<teacher.length&&teacher[j][0]<b;j++){
    const [x,y]=teacher[j],start=Math.max(a,x),stop=Math.min(b,y);
    if(!shared)late=Math.max(0,start-Math.max(r.start,teacher[0][0]));
    shared+=stop-start
   }
  }
  return {uid:p.uid,name:p.name,first:times[0]?.[0]??null,last:times.at(-1)?.[1]??null,
   returns:Math.max(0,times.length-1),present:sum(times),shared,total,late:shared?late:null,
   percent:total?Math.floor(100*shared/total):null}
 })
}

// Compact, bounded, participant-reported quality. No addresses, audio or video content.
const reportMetrics={rtt:10000,audioLoss:100,jitter:10000,videoLoss:100};
export function addQuality(log,sample){
 if(!sample||typeof sample!=='object'||Array.isArray(sample))return false;
 const values={};
 for(const [key,max] of Object.entries(reportMetrics)){
  const n=sample[key];if(typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=max)values[key]=Math.round(n*10)/10
 }
 const offline=sample.offline===true;
 if(!Object.keys(values).length&&!offline)return false;
 const q=log.quality??={samples:0,weak:0,offline:0,metrics:{}};
 if(q.samples>=600)return false;
 q.samples++;if(offline)q.offline++;
 if(offline||values.rtt>=320||values.audioLoss>=5||values.jitter>=40||values.videoLoss>=10)q.weak++;
 for(const [key,value] of Object.entries(values)){
  const d=q.metrics[key]??={n:0,sum:0,max:0};d.n++;d.sum+=value;d.max=Math.max(d.max,value)
 }
 return true
}
export function smartReport(r,c){
 const end=Math.min(r.ended,r.end),students=attendance(r),teacher=r.people[0];
 const cancelled=Boolean(r.ended<r.start&&!r.started||r.finishReason==='ألغت الإدارة الموعد'||r.finishReason==='أنهت الإدارة الحصة'&&!r.started&&r.ended<r.start);
 function participant(p){
  const logs=r.logs.filter(x=>x.uid===p.uid&&x.in<end).sort((a,b)=>a.in-b.in);
  const spans=[];
  for(const l of logs){
   const a=Math.max(l.in,r.start-early),b=Math.min(l.out||end,end);if(a>=b)continue;
   const last=spans.at(-1);if(last&&a<=last[1])last[1]=Math.max(last[1],b);else spans.push([a,b])
  }
  let samples=0,weak=0,offline=0;const metrics={};
  for(const l of logs){
   const q=l.quality;if(!q)continue;
   samples+=q.samples;weak+=q.weak;offline+=q.offline;
   for(const key of Object.keys(reportMetrics)){
    const v=q.metrics[key];if(!v?.n)continue;
    const m=metrics[key]??={n:0,sum:0,max:0};m.n+=v.n;m.sum+=v.sum;m.max=Math.max(m.max,v.max)
   }
  }
  const a=students.find(x=>x.uid===p.uid);
  const present=spans.reduce((n,[x,y])=>n+y-x,0);
  const returns=Math.max(0,spans.length-1);
  const known=logs.filter(l=>l.outReason).length;
  // Network disconnect is distinct from voluntary leave. Multiple devices
  // never create additional attendance or financial records.
  return {uid:p.uid,name:p.name,role:p.role,present,first:spans[0]?.[0]??null,last:spans.at(-1)?.[1]??null,returns,
   disconnects:known?logs.filter(l=>l.outReason==='disconnect'||l.outReason==='server').length:null,
   disconnectsPartial:known<logs.length,
   late:p.role==='teacher'&&present?Math.max(0,spans[0][0]-r.start):a?.late??null,
   shared:a?.shared??null,percent:a?.percent??null,
   status:cancelled?'cancelled':!present?'absent':p.role==='student'&&!a?.total?'noTeacher':p.role==='student'&&!a.shared?'noOverlap':'present',
   quality:samples?{samples,weak,offline,metrics:Object.fromEntries(Object.entries(metrics).map(([k,m])=>[k,{avg:Math.round(m.sum/m.n*10)/10,max:m.max}]))}:null}
 }
 return {version:1,cancelled,held:!!r.started,people:r.people.filter(p=>c.role!=='student'||p.uid===c.uid).map(participant)}
}

function tasks(r,c){
 const host=c.role!=='student';
 return (r.tasks||[]).map(({text,due,answers,file,link},i)=>({number:i+1,text,due,file,link,students:r.people.slice(1).map((p,j)=>({number:j+1,name:p.name,answer:answers[j]||null})).filter(x=>host||r.people[x.number].uid===c.uid)}))
}
function homework(r,c,m,now){
 const host=c.role!=='student',list=r.tasks||[],num=m.number;
 if(m.action==='list')return;
 if(m.action==='add'){
  check(host&&list.length<(r.isGroup?50:10),'بلغت حد الواجبات أو لا تملك صلاحية النشر');
  check(Number.isInteger(m.days)&&m.days>=1&&m.days<=14,'اختر من يوم إلى ١٤ يومًا');
  const due=r.isGroup?now+m.days*86400000:Math.min(now+m.days*86400000,(r.ended||r.end)+retention);
  check(due>now,'انتهت مدة الحصة المحفوظة');
  list.push({...workContent(m,800),due,answers:[]});r.tasks=list;return
 }
 check(Number.isInteger(num)&&num>0&&num<=list.length,'راجع رقم الواجب');
 const task=list[num-1];
 if(m.action==='submit'){
  const i=r.people.findIndex(p=>p.uid===c.uid)-1;
  check(!host&&i>=0&&now<=task.due,'التسليم للطالب خلال المهلة فقط');
  check(task.answers[i]?.score==null,'تم تصحيح الواجب');
  task.answers[i]={...workContent(m,2000,task.answers[i]?.file),at:now};return
 }
 check(host&&m.action==='grade'&&Number.isInteger(m.student)&&m.student>0,'التصحيح للمعلم والإدارة');
 const a=task.answers[m.student-1];
 check(a&&Number.isInteger(m.score)&&m.score>=0&&m.score<=100,'راجع التسليم والدرجة من ١٠٠');
 check(!m.at||m.at===a.at,'تغيّرت الإجابة، افتح الواجب مجددًا');
 const feedback=m.text?line(m.text,500):'';
 Object.assign(a,{score:m.score,feedback})
}
function workContent(m,max,previous){
 const text=m.text?.trim()?line(m.text,max):'',file=m.file||previous;
 let link='';
 if(m.link){const u=new URL(line(m.link,1500));check(u.protocol==='https:'&&!u.username&&!u.password,'استخدم رابط HTTPS صالح');link=u.href}
 check(text||link||file,'اكتب نصًا أو أضف رابطًا أو ملفًا');
 return {text,link,...(file?{file}:{})}
}
function permissions(r,c){
 const p=r.rights?.find(x=>x.uid===c.uid);
 return {chat:p?.chat??true,dm:p?.dm??true,files:p?.files??false,peers:p?.peers??false}
}

function addWork(row,r,c){
   row.taskCount=r.tasks?.length||0;
   if(row.taskCount)row.work=tasks(r,c).map(({due,students})=>{
    let missing=0,pending=0,graded=0;
    for(const {answer} of students)if(!answer)missing++;else if(answer.score==null)pending++;else graded++;
    return [due,missing,pending,graded,c.role==='student'?students[0]?.answer?.score??null:null]
   });
}

function classProgress(g,rooms,c,now){
 const students=new Map();
 for(const p of g.people.slice(1)){
  if(c.role==='student'&&p.uid!==c.uid)continue;
  students.set(p.uid,{name:p.name,sessions:0,present:0,total:0,shared:0,tasks:0,sent:0,overdue:0,graded:0,points:0})
 }
 for(const r of [g,...rooms]){
  if(r!==g&&r.ended&&r.ended>=r.start-early&&r.ended>=now-30*86400000){
   let data=completed.get(r);
   if(!data){data=attendance(r);completed.set(r,data)}
   for(const a of data){
    const p=students.get(a.uid);if(!p||!a.total)continue;
    p.sessions++;if(a.shared)p.present++;
    p.shared+=a.shared;p.total+=a.total
   }
  }
  for(let i=1;i<r.people.length;i++){
   const p=students.get(r.people[i].uid);if(!p)continue;
   for(const task of r.tasks||[]){
    p.tasks++;
    const answer=task.answers[i-1];
    if(!answer){if(now>task.due)p.overdue++;continue}
    p.sent++;
    if(answer.score!=null){p.graded++;p.points+=answer.score}
   }
  }
 }
 return [...students.values()]
}
