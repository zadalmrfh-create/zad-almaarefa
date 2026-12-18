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
