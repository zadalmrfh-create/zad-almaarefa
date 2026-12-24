import {local} from './time.mjs';
const DAY=86400000;
const isoDay=ms=>new Date(ms).toISOString().slice(0,10);
function dayNumber(value){
 const ms=Date.parse(value+'T00:00:00Z');
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(ms)||isoDay(ms)!==value)throw Error('راجع تاريخ التقويم');
 return ms
}
export const cairoDay=ms=>local(ms).slice(0,10);
export function shiftDay(day,n){return isoDay(dayNumber(day)+n*DAY)}
export function weekDays(day){
 const stamp=dayNumber(day),first=stamp-((new Date(stamp).getUTCDay()+1)%7)*DAY;
 return Array.from({length:7},(_,i)=>isoDay(first+i*DAY))
}
export function weekSchedule(rows,day){
 const days=weekDays(day);
 const calendarEnd=r=>r.ended?Math.max(r.start+1,Math.min(r.end,r.ended)):r.end;
 const relevant=rows.filter(r=>Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.start<r.end&&cairoDay(r.start)<=days[6]&&cairoDay(calendarEnd(r)-1)>=days[0]).sort((a,b)=>a.start-b.start);
 return {days,rows:relevant,byDay:days.map(date=>relevant.filter(r=>cairoDay(r.start)<=date&&cairoDay(calendarEnd(r)-1)>=date))}
}
export function lessonStatus(r,now){
 if(r.ended||r.end<=now)return 'ended';
 return now>=r.start-300000?'open':'planned'
}
const escapeText=s=>String(s??'').replace(/\\/g,'\\\\').replace(/\r\n|[\n\r]/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'');
const dateTime=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
function fold(line){
 const encoder=new TextEncoder();let len=0,output='';
 for(const char of line){
  const size=encoder.encode(char).length;
  if(len+size>75){output+='\r\n ';len=1}
  output+=char;len+=size
 }
 return output
}
export function calendarFile(rows,now=Date.now()){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Zad Al-Maarefa//Zad Meet//AR','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
 const used=new Set();
 for(const r of rows){
  if(r.calendarHidden||!/^[a-zA-Z0-9_-]{1,128}$/.test(r.id)||used.has(r.id)||!Number.isFinite(r.start)||!Number.isFinite(r.end)||r.start>=r.end||lessonStatus(r,now)==='ended')continue;
  used.add(r.id);
  lines.push('BEGIN:VEVENT','UID:'+r.id+'@zad-meet','DTSTAMP:'+dateTime(now),'DTSTART:'+dateTime(r.start),'DTEND:'+dateTime(r.end),'SUMMARY:'+escapeText('زاد ميت • '+r.title),'DESCRIPTION:'+escapeText('حصة عبر زاد ميت. افتح زاد ميت من حسابك عند الموعد.'),'LOCATION:Zad Meet','URL:https://zadalmrfh-create.github.io/zad-almaarefa/dashboard/meet/','BEGIN:VALARM','TRIGGER:-PT15M','ACTION:DISPLAY','DESCRIPTION:Zad Meet lesson','END:VALARM','END:VEVENT')
 }
 lines.push('END:VCALENDAR');return lines.map(fold).join('\r\n')+'\r\n'
}
