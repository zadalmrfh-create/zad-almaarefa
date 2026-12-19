const zone='Africa/Cairo';
const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function local(t){
 const p=Object.fromEntries(formatter.formatToParts(t).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute
}
export function weeks(value,n){
 const t=Date.parse(value+'Z');if(!Number.isFinite(t)||!Number.isInteger(n)||n<1||n>12)throw Error('راجع الموعد');
 return Array.from({length:n},(_,i)=>{
  const wall=t+604800000*i,stamp=new Date(wall).toISOString().slice(0,16);
  const times=[2,3].map(h=>wall-h*3600000).filter(t=>local(t)===stamp);
  if(times.length!==1)throw Error('الموعد يتعارض مع تغيير الساعة في القاهرة. اختر وقتًا آخر');
  return times[0]
 })
}
export function overlap(r,uid){
 let ms=0;
 for(const a of r.logs.filter(x=>x.uid===uid))for(const b of r.logs.filter(x=>x.role==='teacher'))ms+=Math.max(0,Math.min(a.out,b.out)-Math.max(a.in,b.in));
 return ms
}


export function attendanceCSV(rows){
 return '\uFEFF'+rows.map(row=>row.map(v=>{
  const s=String(v).replace(/[\r\n\t]/g,' ');
  return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 }).join(',')).join('\r\n')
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
