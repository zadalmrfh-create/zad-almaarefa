const kinds={pdf:'JVBERi',jpg:'/9j/',png:'iVBORw0KGgo'};
const limit=3*1024*1024;
function check(ok,message='الملف غير متاح'){if(!ok)throw Error(message)}
const valid=x=>typeof x==='string'&&/^[0-9a-f-]{36}$/i.test(x);
export class WorkFiles{
 constructor(sql,hub){
  this.sql=sql;this.hub=hub;
  sql.exec('CREATE TABLE IF NOT EXISTS work_files (key TEXT PRIMARY KEY, scope TEXT, owner TEXT, kind TEXT, count INTEGER, bytes INTEGER, created INTEGER, ready INTEGER)');
  sql.exec('CREATE TABLE IF NOT EXISTS work_parts (key TEXT, part INTEGER, data TEXT, PRIMARY KEY(key,part))');
 }
 scope(c,id){
  const r=this.hub.groups.get(id)||this.hub.rooms.get(id);
  check(r&&!c.room&&(c.role==='admin'||r.people.some(p=>p.uid===c.uid&&p.role===c.role)));
  return r
 }
 row(key){return [...this.sql.exec('SELECT * FROM work_files WHERE key=?',key)][0]}
 refs(r,c){
  const keys=new Set();
  for(const t of r?.tasks||[]){
   if(t.file)keys.add(t.file.key);
   for(let i=0;i<t.answers.length;i++)if((c.role!=='student'||r.people[i+1]?.uid===c.uid)&&t.answers[i]?.file)keys.add(t.answers[i].file.key)
  }
  return keys
 }
 cleanup(now){
  for(const row of this.sql.exec('SELECT key,scope,created FROM work_files WHERE created<?',now-86400000)){
   const r=this.hub.groups.get(row.scope)||this.hub.rooms.get(row.scope);
   if(this.refs(r,{role:'admin'}).has(row.key))continue;
   this.sql.exec('DELETE FROM work_parts WHERE key=?',row.key);
   this.sql.exec('DELETE FROM work_files WHERE key=?',row.key)
  }
 }
 validate(r,c,key){
  const f=this.row(key);
  check(f?.ready===1&&f.scope===r.id&&f.owner===c.uid,'أعد رفع الملف لهذا الواجب');
  return {key:f.key,kind:f.kind,size:f.bytes}
 }
 upload(c,m,now=Date.now()){
  const r=this.scope(c,m.id);check(!r.archived,'الفصل مؤرشف');
  const {key,kind,count,part,data}=m;
  check(valid(key)&&Object.hasOwn(kinds,kind)&&Number.isInteger(count)&&count>0&&count<=86&&Number.isInteger(part)&&part>=0&&part<count,'ملف غير صالح');
  check(typeof data==='string'&&data.length>0&&data.length<=49152&&data.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(data),'بيانات الملف غير صالحة');
  const bytes=atob(data).length;
  if(!part){
   check(data.startsWith(kinds[kind])&&!this.row(key),'اختر PDF أو JPG أو PNG صالح');
   this.cleanup(now);
   const total=[...this.sql.exec('SELECT COALESCE(SUM(bytes),0) AS n FROM work_files')][0].n;
   const daily=[...this.sql.exec('SELECT COUNT(*) AS n FROM work_files WHERE owner=? AND created>?',c.uid,now-86400000)][0].n;
   check(total+limit<=60*1024*1024&&daily<12,'مساحة المرفقات ممتلئة أو تجاوزت حد الرفع اليومي. استخدم رابطًا.');
   check(!c.workUpload||now-c.workUpload.at>120000,'انتظر اكتمال الملف السابق');
   this.sql.exec('INSERT INTO work_files VALUES (?,?,?,?,?,?,?,?)',key,r.id,c.uid,kind,count,0,now,0);
   c.workUpload={key,next:0,at:now}
  }
  const f=this.row(key),u=c.workUpload;
  check(f&&u?.key===key&&u.next===part&&f.scope===r.id&&f.owner===c.uid&&f.kind===kind&&f.count===count&&!f.ready&&now-u.at<120000&&f.bytes+bytes<=limit,'تعذر إكمال الملف');
  this.sql.exec('INSERT INTO work_parts VALUES (?,?,?)',key,part,data);
  this.sql.exec('UPDATE work_files SET bytes=bytes+?,ready=? WHERE key=?',bytes,Number(part===count-1),key);
  u.next++;if(part===count-1)c.workUpload=null;
  c.send({type:'workAck',key,part});
 }
 read(c,m){
  const r=this.scope(c,m.id);
  check(this.refs(r,c).has(m.key));const f=this.row(m.key);check(f?.ready===1&&f.scope===r.id);
  for(const row of this.sql.exec('SELECT part,data FROM work_parts WHERE key=? ORDER BY part',f.key))c.send({type:'workData',key:f.key,part:row.part,count:f.count,kind:f.kind,data:row.data})
 }
}
