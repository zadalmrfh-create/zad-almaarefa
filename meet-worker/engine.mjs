// One authoritative clock and scheduler for the entire academy.
const minute=60000, early=5*minute, retention=30*86400000;
function check(ok,msg='غير مسموح بهذا الإجراء'){if(!ok)throw Error(msg)}
function line(v,n){check(typeof v==='string'&&v.trim()&&v.length<=n,'راجع طول النص');return v.trim()}
const valid=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(id);
function feasible(all){
 const points=[];
 for(const r of all) if(!r.ended) points.push([r.start-early,1,r],[r.end,-1,r]);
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

const completed=new WeakMap();
export class Hub{
 constructor(rows=[],save=()=>{},clock=Date.now){
  this.clock=clock;this.save=save;this.clients=new Set();this.rooms=new Map();
  this.groups=new Map();this.memberActive=()=>true;
  for(const r of rows){
   if(r.isGroup){this.groups.set(r.id,r);continue}
   this.rooms.set(r.id,r);
   if(r.logs.some(x=>!x.out)){for(const x of r.logs)if(!x.out)x.out=Math.min(r.end,r.lastSeen||x.in);this.save(r)}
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
   const row={id,title,start,end,ended,teacher,recording,started,count:this.peers(r).filter(x=>x.live).length,rated:r.reviews.some(x=>x.uid===c.uid),attended:r.logs.some(x=>x.uid===c.uid)};
   if(c.role==='admin')Object.assign(row,{people:r.people,logs:r.logs,reviews:r.reviews});
   if(ended&&ended>=start-early&&c.role!=='admin'){
    let data=completed.get(r);if(!data){data=attendance(r);completed.set(r,data)}
    row.attendance=c.role==='teacher'?data:data.filter(x=>x.uid===c.uid)
   }
   row.groupId=r.groupId;addWork(row,r,c);
   if(r.groupId){if(!byGroup.has(r.groupId))byGroup.set(r.groupId,[]);byGroup.get(r.groupId).push(r)}
   rows.push(row)
  }
  const groups=[];
  for(const g of this.groups.values()){
   if(c.role!=='admin'&&!g.people.some(x=>x.uid===c.uid&&x.role===c.role))continue;
   const info={id:g.id,title:g.title,isGroup:true,teacher:g.teacher,archived:g.archived};
   if(c.role!=='student')info.students=g.people.slice(1).map(x=>x.name);
   addWork(info,g,c);info.progress=classProgress(g,byGroup.get(g.id)||[],c,this.clock());groups.push(info)
  }
  c.send({type:'list',groups,rows,now:this.clock(),role:c.role,uid:c.uid})
 }
 lists(){for(const c of this.clients)this.list(c)}
 broadcast(r){
  const clients=this.peers(r),live=clients.filter(x=>x.live);
  const info=x=>({permissions:permissions(r,x),uid:x.uid,name:x.name,role:x.role,hand:x.hand,handAt:x.handAt||0,consent:x.consent,muted:x.muted,videoOff:x.videoOff,share:x.share});
  for(const x of clients)x.send(x.live?{type:'room',id:r.id,quiz:quizView(r,x),end:r.end,members:live.map(info),waiting:x.role==='student'?[]:clients.filter(y=>!y.live).map(info),blocked:x.role==='student'?[]:r.people.filter(p=>r.blocked.includes(p.uid)),rec:live.some(y=>y.recording),recorder:live.find(y=>y.recording)?.uid||'',chat:[...r.chat,{name:'الواجبات • خاص',body:instructions(x)}]}:{type:'waiting',id:r.id});
 }
 stopRec(r){for(const c of this.peers(r))c.recording=false}
 admit(c,r){
  check(r.logs.length<400,'بلغت الحصة حد إعادة الاتصال');
  if(!c.consent)this.stopRec(r);
  c.live=true;c.log={uid:c.uid,name:c.name,role:c.role,in:this.clock(),out:0};r.logs.push(c.log);
  if(c.role==='teacher'&&!r.started)r.started=this.clock();
  this.persist(r)
 }
 persist(r){r.lastSeen=this.clock();this.save(r)}
 remove(c,r,why){
  if(c.live)c.log.out=Math.min(this.clock(),r.end);
  c.upload=null;c.room=null;c.live=false;c.recording=false;c.send({type:'left',id:r.id,why});
 }
 disconnect(c){
  this.clients.delete(c);const r=this.rooms.get(c.room);
  if(r){this.remove(c,r,'انقطع الاتصال');this.persist(r);this.broadcast(r);this.lists()}
 }
 finish(r,why){
  r.ended=Math.min(this.clock(),r.end);
  const data=attendance(r);
  for(const x of this.peers(r)){
   const own=x.role==='student'?data.filter(v=>v.uid===x.uid):data;
   const summary=own.map(v=>(x.role==='student'?'حضورك':v.name)+' • '+(v.total?(v.shared?Math.floor(v.shared/60000)+' د و'+Math.floor(v.shared/1000%60)+' ث مع المعلّم ('+v.percent+'٪)':v.present?'بدون وقت مشترك':'غائب'):'لم يحضر المعلّم')).join(' | ');
   this.remove(x,r,why+(summary?' — '+summary:''))
  }
  this.persist(r);this.lists()
 }
 tick(){
  const now=this.clock();
  for(const r of this.rooms.values()){
   if(!r.ended&&r.quiz&&!r.quiz.closed&&now>=r.quiz.until){r.quiz.closed=true;this.persist(r);this.broadcast(r)}
   if(!r.ended&&now>=r.end)this.finish(r,'انتهى الموعد');
   if(r.ended&&now-r.ended>retention){this.rooms.delete(r.id);this.save(null,r.id);this.lists()}
   else if(!r.ended&&now-r.lastSeen>=60000&&this.peers(r).length)this.persist(r)
  }
 }
 act(c,m){
  check(this.clients.has(c));this.tick();
  const admin=c.role==='admin',now=this.clock(),op=m.op;
  if(op==='list')return this.list(c);
  const group=this.groups.get(m.id);
  const owner=g=>admin||c.role==='teacher'&&g.people[0].uid===c.uid;
  if(op==='makeGroup'){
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
   check(group&&owner(group)&&typeof m.archive==='boolean');
   group.archived=m.archive;this.persist(group);return this.lists()
  }
  if(group&&op==='homework'){
   check(owner(group)||c.role==='student'&&group.people.slice(1).some(x=>x.uid===c.uid));
   check(!group.archived||m.action==='list','الفصل مؤرشف');
   homework(group,c,m,now);
   if(m.action!=='list'){this.persist(group);this.lists()}
   return c.send({type:'homework',id:group.id,tasks:tasks(group,c)})
  }
  if(op==='schedule'){
   if(m.groupId){
    const g=this.groups.get(m.groupId);
    check(g&&owner(g)&&!g.archived&&g.people.every(p=>this.memberActive(p)),'راجع حالة الفصل وأعضائه');
    m={...m,people:g.people}
   }else check(admin);
   check(Array.isArray(m.people)&&m.people.length>=2&&m.people.length<=3);
   const people=m.people.map((x,i)=>{check(valid(x.uid)&&(x.uid!==c.uid||i===0&&m.groupId));return {uid:x.uid,name:line(x.name,90),role:i?'student':'teacher'}});
   check(new Set(people.map(x=>x.uid)).size===people.length);
   const title=line(m.title,80);check(Number.isInteger(m.minutes)&&m.minutes>=1&&m.minutes<=120,'اكتب مدة من ١ إلى ١٢٠ دقيقة');
   check(Array.isArray(m.starts)&&m.starts.length>=1&&m.starts.length<=12&&this.rooms.size+m.starts.length<=300,'راجع عدد المواعيد');
   const rows=m.starts.map(start=>{
    check(Number.isSafeInteger(start)&&start>=now-early&&start<=now+180*86400000,'اختر موعدًا خلال الستة أشهر القادمة');
    return {id:crypto.randomUUID(),groupId:m.groupId||null,start,end:start+m.minutes*minute,title,teacher:people[0].name,people,logs:[],chat:[],reviews:[],blocked:[],ended:0,started:0,recording:''}
   });
   feasible([...this.rooms.values(),...rows]);
   for(const r of rows){this.rooms.set(r.id,r);this.persist(r)}
   c.send({type:'scheduled',rows});return this.lists()
  }
  const r=this.rooms.get(m.id);check(r,'الحصة غير موجودة');
  const person=r.people.find(x=>x.uid===c.uid&&x.role===c.role);
  check(admin||person);
  const privateCommand=op==='chat'&&typeof m.text==='string'&&m.text.trim().startsWith('/');
  if(op==='homework'||privateCommand){
   if(privateCommand)check(c.room===r.id&&c.live);
   const request=privateCommand?command(m.text.trim()):m;
   homework(r,c,request,now);
   if(request.action!=='list'){this.persist(r);this.lists()}
   if(privateCommand)privateTasks(r,c);
   else c.send({type:'homework',id:r.id,tasks:tasks(r,c)});
   if(request.action!=='list')for(const x of this.peers(r))if(x.live&&x!==c&&(request.action==='add'||request.action==='submit'&&x.role!=='student'||request.action==='grade'&&r.people[request.student]?.uid===x.uid))x.send({type:'message',message:{name:'الواجبات',body:'تحديث جديد • اكتب /واجباتي للمراجعة'}});
   return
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
  check(!r.ended&&now<r.end,'انتهت الحصة');
  if(op==='end'&&admin){if(now<r.start-900000)c.send({type:'cancelReminders',id:r.id,people:r.people});return this.finish(r,'أنهت الإدارة الحصة')}
  if(op==='extend'){
   check(admin&&now>=r.start-early&&r.end-r.start<120*minute,'الحد الأقصى بعد التمديد ساعتان');
   const end=Math.min(r.end+15*minute,r.start+120*minute);feasible([...this.rooms.values()].map(v=>v===r?{...r,end}:v));r.end=end;this.persist(r);this.broadcast(r);return this.lists()
  }
  check(now>=r.start-early,'الدخول متاح قبل الموعد بخمس دقائق');
  if(op==='join'){
   check(r.logs.length<400,'بلغت الحصة حد إعادة الاتصال');
   check(!c.room&&(admin||!this.clientsHasUid(c.uid)),'أغلق الجلسة المفتوحة أولًا');
   check(!r.blocked.includes(c.uid),'بانتظار رفع المنع من المعلّم أو الإدارة');
   check(this.peers(r).length<4&&(!admin||!this.peers(r).some(x=>x.role==='admin')),'المقعد مشغول');
   Object.assign(c,{room:r.id,live:false,hand:false,muted:false,videoOff:false,share:false,recording:false,consent:m.consent===true});
   if(c.role!=='student')this.admit(c,r);
   this.broadcast(r);return this.lists()
  }
  check(c.room===r.id);
  if(op==='leave'){this.remove(c,r,'غادرت الحصة');this.persist(r);this.broadcast(r);return this.lists()}
  check(c.live);
  const host=c.role!=='student',target=this.peers(r).find(x=>x.uid===m.target);
  if(['quizStart','quizAnswer','quizEnd'].includes(op)){
   quizAction(r,c,m,now);this.persist(r);this.broadcast(r);return
  }
  if(op==='signal'){
   if(!target?.live&&r.logs.some(entry=>entry.uid===m.target&&entry.out))return; // Ignore late signals only for former participants.
   check(target?.live&&target!==c&&JSON.stringify(m.data).length<62000);
   const d=m.data;
   check(['offer','answer'].includes(d?.type)&&typeof d.sdp==='string'||typeof d?.candidate==='string');
   return target.send({type:'signal',from:c.uid,id:r.id,data:d})
  }
  if(op==='end'){check(host);return this.finish(r,'انتهت الحصة')}
  if(op==='permit'){
   check(host&&target?.live&&target.role==='student'&&['chat','dm','files','peers'].includes(m.key)&&typeof m.on==='boolean');
   const rights=r.rights??=[];
   let entry=rights.find(x=>x.uid===target.uid);
   if(!entry){entry={uid:target.uid};rights.push(entry)}
   entry[m.key]=m.on;this.persist(r);this.broadcast(r);return
  }
  if(op==='dm'||op==='file'){
   const group=op==='file'&&m.target==='';
   check(group||target?.live&&target!==c,'المستلم غير متصل');
   const own=permissions(r,c);
   check(host||own[op==='dm'?'dm':'files'],'الإرسال غير مسموح');
   if(!group){
    check(host||own.dm,'الخاص مغلق');
    if(!host&&target.role==='student')check(own.peers&&permissions(r,target).peers&&permissions(r,target).dm,'مراسلة الزملاء غير متاحة')
   }else check(host||own.chat,'المحادثة العامة مغلقة');
   if(op==='dm'){
    const body=line(m.text,500);
    target.send({type:'direct',id:r.id,name:c.name,body});
    c.send({type:'direct',id:r.id,name:'إلى '+target.name,body});return
   }
   const {part,count,key,data,kind}=m;
   check(typeof data==='string'&&data.length>0&&data.length<=49152&&data.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(data));
   check(Number.isInteger(part)&&Number.isInteger(count)&&count>0&&count<=86&&part>=0&&part<count&&(part<85||data.length<=16384)&&valid(key));
   if(!part){
    check(['pdf','png','jpg'].includes(kind)&&data.startsWith({pdf:'JVBERi',png:'iVBORw0KGgo',jpg:'/9j/'}[kind]),'اختر PDF أو صورة PNG أو JPG');
    check(!c.nextUpload||now>=c.nextUpload,'انتظر قليلًا قبل إرسال ملف آخر');
    c.nextUpload=now+2000;
    c.upload={key,count,kind,next:0,at:now,room:r.id,to:m.target,users:group?this.peers(r).filter(x=>x.live&&x!==c):[target]}
   }
   const u=c.upload;
   check(u&&u.room===r.id&&u.key===key&&u.count===count&&u.next===part&&u.to===m.target&&u.kind===kind&&now-u.at<90000);
   const recipients=u.users.filter(x=>x.live&&x.room===r.id&&this.clients.has(x));
   check(recipients.length,'لا يوجد مستلم متصل');
   u.next++;
   for(const x of recipients)x.send({type:'attachment',id:r.id,from:c.uid,name:c.name,group,key,part,count,data,kind});
   if(u.next===count){c.upload=null;c.send({type:'fileSent',id:r.id,key})}
   return
  }
  if(op==='chat'){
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

function tasks(r,c){
 const host=c.role!=='student';
 return (r.tasks||[]).map(({text,due,answers},i)=>({number:i+1,text,due,students:r.people.slice(1).map((p,j)=>({number:j+1,name:p.name,answer:answers[j]||null})).filter(x=>host||r.people[x.number].uid===c.uid)}))
}
function homework(r,c,m,now){
 const host=c.role!=='student',list=r.tasks||[],num=m.number;
 if(m.action==='list')return;
 if(m.action==='add'){
  check(host&&list.length<(r.isGroup?50:10),'بلغت حد الواجبات أو لا تملك صلاحية النشر');
  check(Number.isInteger(m.days)&&m.days>=1&&m.days<=14,'اختر من يوم إلى ١٤ يومًا');
  const due=r.isGroup?now+m.days*86400000:Math.min(now+m.days*86400000,(r.ended||r.end)+retention);
  check(due>now,'انتهت مدة الحصة المحفوظة');
  list.push({text:line(m.text,800),due,answers:[]});r.tasks=list;return
 }
 check(Number.isInteger(num)&&num>0&&num<=list.length,'راجع رقم الواجب');
 const task=list[num-1];
 if(m.action==='submit'){
  const i=r.people.findIndex(p=>p.uid===c.uid)-1;
  check(!host&&i>=0&&now<=task.due,'التسليم للطالب خلال المهلة فقط');
  check(task.answers[i]?.score==null,'تم تصحيح الواجب');
  task.answers[i]={text:line(m.text,2000),at:now};return
 }
 check(host&&m.action==='grade'&&Number.isInteger(m.student)&&m.student>0,'التصحيح للمعلم والإدارة');
 const a=task.answers[m.student-1];
 check(a&&Number.isInteger(m.score)&&m.score>=0&&m.score<=100,'راجع التسليم والدرجة من ١٠٠');
 check(!m.at||m.at===a.at,'تغيّرت الإجابة، افتح الواجب مجددًا');
 const feedback=m.text?line(m.text,500):'';
 Object.assign(a,{score:m.score,feedback})
}
function instructions(c){
 return c.role==='student'?'/واجباتي لعرض التكليفات • /حل 1 إجابتك لتسليم الواجب الأول':'/واجب 7 نص التكليف لنشر واجب لمدة ٧ أيام • /واجباتي لعرض الحلول • /درجة 1 2 90 ملاحظات لتصحيح الواجب الأول للطالب الثاني'
}
function command(text){
 const [key,...a]=text.slice(1).trim().split(/\s+/);
 const num=()=>Number((a.shift()||'NaN').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)));
 if(key==='واجباتي')return {action:'list'};
 if(key==='واجب')return {action:'add',days:num(),text:a.join(' ')};
 if(key==='حل')return {action:'submit',number:num(),text:a.join(' ')};
 if(key==='درجة')return {action:'grade',number:num(),student:num(),score:num(),text:a.join(' ')};
 throw Error('أمر غير معروف. اكتب /واجباتي')
}
function privateTasks(r,c){
 const say=body=>c.send({type:'message',message:{name:'الواجبات • خاص',body}});
 say(instructions(c));
 for(const t of tasks(r,c)){
  say('واجب '+t.number+' • '+t.text+' • الموعد '+new Date(t.due).toLocaleString('ar-EG',{timeZone:'Africa/Cairo'}));
  for(const p of t.students){
   const a=p.answer;
   say(p.number+' • '+p.name+' • '+(!a?'لم يسلّم':a.text+' • '+(a.score==null?'بانتظار التصحيح':a.score+'/100 '+a.feedback)))
  }
 }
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
