import test from 'node:test';
import assert from 'node:assert/strict';
import {cairoDay,shiftDay,weekDays,weekSchedule,lessonStatus,calendarFile} from '../dashboard/meet/calendar.mjs';
import {weeks} from '../dashboard/meet/time.mjs';
const row=(id,start,end,extra={})=>({id,start:Date.parse(start),end:Date.parse(end),title:'لغة عربية',...extra});
test('Cairo week runs Saturday to Friday and crosses month/year, independent of device timezone',()=>{
 assert.equal(cairoDay(Date.parse('2026-12-25T22:30:00Z')),'2026-12-26');
 assert.deepEqual(weekDays('2026-12-29'),['2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01']);
 assert.equal(shiftDay('2027-01-01',-7),'2026-12-25');
 assert.throws(()=>weekDays('2026-02-30'))
});
test('overnight lesson appears on both Cairo calendar days, including across weeks',()=>{
 const a=row('a','2026-12-25T21:30:00Z','2026-12-25T22:30:00Z');
 assert.deepEqual(weekSchedule([a],'2026-12-25').byDay[6],[a]);
 assert.deepEqual(weekSchedule([a],'2026-12-26').byDay[0],[a]);
 const b=row('b','2026-12-27T22:30:00Z','2026-12-27T23:00:00Z');
 const c=row('c','2026-12-27T21:30:00Z','2026-12-27T22:30:00Z');
 const result=weekSchedule([b,c],'2026-12-28');assert.deepEqual(result.byDay[2],[c,b]);assert.equal(result.rows.length,2);
});
test('join is available five minutes early, never after the end or cancellation',()=>{
 const r=row('a','2026-12-26T08:00:00Z','2026-12-26T09:00:00Z');
 assert.equal(lessonStatus(r,r.start-300001),'planned');assert.equal(lessonStatus(r,r.start-300000),'open');
 assert.equal(lessonStatus(r,r.end),'ended');assert.equal(lessonStatus({...r,ended:r.start-1},r.start),'ended');
});
test('iCalendar uses UTC, stable IDs, safe text, folded UTF-8, reminders, only non-ended events',()=>{
 const [winter]=weeks('2026-12-26T18:00',1),[summer]=weeks('2027-07-24T18:00',1);
 const title='حصة '.repeat(25)+'\\نص;قيمة,\r\nBEGIN:VEVENT';
 const a={id:'lesson1',start:winter,end:winter+3600000,title,people:[{name:'private student'}]};
 const b={id:'lesson2',start:summer,end:summer+3600000,title:'summer'};
 const c={...a,id:'cancelled',ended:winter-1};
 const ics=calendarFile([a,b,a,c],winter-3600000);
 assert.equal((ics.match(/BEGIN:VEVENT\r\n/g)||[]).length,2);
 assert.match(ics,/DTSTART:20261226T160000Z/);
 assert.match(ics,/DTSTART:20270724T150000Z/);
 assert.match(ics,/UID:lesson1@zad-meet/);assert.match(ics,/TRIGGER:-PT15M/);
 assert.doesNotMatch(ics,/private student|UID:cancelled|\r\nBEGIN:VEVENT\r\nBEGIN:VEVENT/);
 const unfolded=ics.replaceAll('\r\n ','');assert.ok(unfolded.includes('\\\\نص\\;قيمة\\,\\nBEGIN:VEVENT'));
 for(const line of ics.split('\r\n'))assert(Buffer.byteLength(line,'utf8')<=75)
});
