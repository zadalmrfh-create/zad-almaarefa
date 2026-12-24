export async function reconcile(docs,admin,storage){
 const result=await admin('list',{platformSync:true});
 const legacy=Array.isArray(result);
 const roster=new Map((legacy?result:result.members).map(u=>[u.uid,u]));
 const changes=[],roles=[];
 let profilesPending=0;
 for(const d of docs){
  const p=d.data(),uid=d.id,old=roster.get(uid);
  if(!/^[-\w]{1,128}$/.test(uid)||!['teacher','student'].includes(p.role))continue;
  const key='zad:meet:paused:'+uid;
  const paused=old?.role==='blocked'&&(old.platformPaused||storage.getItem(key)==='1');
  if(old?.role==='blocked'&&!paused)continue;
  if(p.status!=='active'&&!['disabled','banned','pending'].includes(p.status))continue;
  const role=p.status==='active'?p.role:'blocked';
  if(role==='blocked'&&(!old||old.role==='blocked'||old.role==='pending'))continue;
  const u={uid,role,name:String(p.fullName||p.name||p.displayName||'مشارك').trim().slice(0,90)||'مشارك',email:String(p.email||'').slice(0,254)};
  const edited=old&&(old.name!==u.name||old.email!==u.email);
  if(old?.role===role&&!edited)continue;
  if(!legacy||!old||old.role==='pending')changes.push(u);
  else{
   if(edited&&role!=='blocked')profilesPending++;
   if(old.role!==role)roles.push({uid,role,key});
  }
 }
 for(const {uid,role,key} of roles.sort((a,b)=>Number(b.role==='blocked')-Number(a.role==='blocked'))){
  await admin('role',{uid,role});
  if(role==='blocked')storage.setItem(key,'1');
  else storage.removeItem(key);
 }
 for(let i=0;i<changes.length;i+=500){
  const users=changes.slice(i,i+500);
  const response=await admin('import',{users,platformSync:true});
  if(!legacy&&response.synced!==true)throw Error('sync');
  for(const u of users)if(u.role!=='blocked')storage.removeItem('zad:meet:paused:'+u.uid);
 }
 return profilesPending;
}
let queue=Promise.resolve(),generation=0,timer;
export function schedule(snap,button,reload,attempt=0){
 const id=++generation;
 clearTimeout(timer);
 button.onclick=()=>reload(0);
 button.textContent='جارٍ مزامنة حسابات زاد ميت…';
 queue=queue.then(async()=>{
  if(id!==generation)return;
  if(snap.metadata?.fromCache||snap.metadata?.hasPendingWrites)throw Error('offline');
  const {admin}=await import('../meet/platform.js?v=meet11');
  const pending=await reconcile(snap.docs,admin,localStorage);
  if(id===generation)button.textContent=pending?'تمت مزامنة الصلاحيات • تحديث الأسماء يحتاج تحديث خادم ميت':'تمت مزامنة حسابات زاد ميت ✓';
 }).catch(()=>{
  if(id!==generation)return;
  button.textContent='تعذرت مزامنة زاد ميت • اضغط لإعادة المحاولة';
  if(attempt<2)timer=setTimeout(()=>reload(attempt+1),[5000,20000][attempt]);
 });
}
