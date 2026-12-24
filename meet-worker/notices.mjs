// The live room directory is authoritative. No platform reads are needed to schedule
// reminders, including sessions saved before this release.
export const lead=15*60000, grace=2*60000, retry=60000;
export function dueRooms(rooms,now){
 return [...rooms].filter(r=>!r.ended&&!r.calendarHidden&&r.end>now&&r.start<=now+lead&&r.start+grace>now)
}
export function nextAlarm(rooms,now){
 let next=Infinity;
 for(const r of rooms){
  if(r.ended){next=Math.min(next,r.ended+30*86400000+1000);continue}
  if(r.end<=now)continue;
  if(r.start>now+lead)next=Math.min(next,r.start-lead);
  else if(r.start+grace>now)next=Math.min(next,now+retry,now<r.start?r.start:r.start+grace);
  next=Math.min(next,r.end);
 }
 return Number.isFinite(next)?Math.max(now+1000,Math.min(next,now+86400000)):null
}
export function eligibleNotice(r,p,lookup){
 return !!p&&['teacher','student'].includes(p.role)&&!r.blocked?.includes(p.uid)&&lookup(p.uid)?.role===p.role
}
export function payload(r,now){
 return {kind:'reminder',id:r.id,start:r.start,until:Math.min(r.end,r.start+grace),title:r.title,now}
}
