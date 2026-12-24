import test from 'node:test';
import assert from 'node:assert/strict';
import {Hub,attendance} from '../meet-worker/engine.mjs';
import {overlap} from '../dashboard/meet/time.mjs';
import {weekSchedule,calendarFile} from '../dashboard/meet/calendar.mjs';
function fixture(){
 let now=Date.UTC(2026,11,19,23),store=new Map();
 const h=new Hub([],r=>store.set(r.id,structuredClone(r)),()=>now);
 function user(uid,role){const msgs=[];const c=h.connect({uid,role,name:uid},m=>msgs.push(m));return Object.assign(c,{msgs})}
 const a=user('admin','admin'),t=user('teacher','teacher'),u=user('teacher','teacher'),s=user('s','student'),p=user('p','student');
 h.act(a,{op:'schedule',title:'fiqh',minutes:60,starts:[now],people:[t,s,p]});
 const r=[...h.rooms.values()][0],go=(c,op,extra={})=>h.act(c,{op,id:r.id,...extra}),key2='teacher-device-second';
 const join=(c,key)=>go(c,'join',{consent:true,multiDevice:true,deviceKey:key});
 const room=c=>c.msgs.findLast(m=>m.type==='room');
 return {h,a,t,u,s,p,r,go,join,room,store,user,key2,advance:n=>{now+=n;h.tick()},now}
}
test('one teacher on two devices has distinct signalling identities, a reserved fifth seat and union attendance',()=>{
 const {h,a,t,u,s,p,r,go,join,room,user,key2,advance}=fixture();
 join(t,'teacher-device-first');join(s,'student-device-first');go(t,'admit',{target:s.uid});join(p,'student-device-second');go(t,'admit',{target:p.uid});join(a,'admin-device-first');
 advance(10000);
 assert.throws(()=>join(u,'teacher-device-first'));assert.throws(()=>go(u,'join',{consent:true}));
 join(u,key2);
 assert.equal(room(u).members.length,5);assert.equal(room(u).selfId,u.peerId);assert.notEqual(u.peerId,t.peerId);
 assert.equal(room(t).members.filter(x=>x.accountUid===t.uid).length,2);
 assert.throws(()=>join(user('teacher','teacher'),'teacher-device-third'));
 assert.throws(()=>join(user('s','student'),'student-device-extra'));
 go(t,'signal',{target:u.peerId,data:{candidate:'to-companion'}});assert.equal(u.msgs.at(-1).from,t.peerId);
 go(u,'signal',{target:s.peerId,data:{candidate:'from-companion'}});assert.equal(s.msgs.at(-1).from,u.peerId);
 go(u,'record',{on:true});assert.equal(room(t).recorder,u.peerId);assert.throws(()=>go(t,'record',{on:true}));
 advance(20000);go(t,'leave');assert.equal(u.live,true);
 const delivered=u.msgs.length;go(t,'signal',{target:u.peerId,data:{candidate:'late'}});assert.equal(u.msgs.length,delivered);
 advance(20000);go(u,'end');
 assert.equal(attendance(r)[0].shared,50000);assert.equal(overlap(r,s.uid),50000);
 assert.equal(r.logs.filter(x=>x.role==='teacher').length,2);assert.equal(r.logs.filter(x=>x.role==='teacher')[1].uid,t.uid)
});
test('calendar delete cancels a future appointment or hides a completed one without deleting records; restore stays closed',()=>{
 const {h,a,t,s,r,go,join,store,advance,now}=fixture();
 join(t,'teacher-device-first');join(s,'student-device-first');go(t,'admit',{target:s.uid});advance(10000);
 assert.throws(()=>go(a,'calendarDelete'));assert.throws(()=>go(t,'calendarDelete'));go(t,'end');
 assert.throws(()=>go(s,'calendarDelete'));go(a,'calendarDelete');
 assert.equal(r.calendarHidden,true);assert.equal(r.logs.length,2);assert.equal(store.get(r.id).calendarHidden,true);
 assert.equal(a.msgs.at(-1).rows[0].calendarHidden,true);go(a,'calendarRestore');assert.equal(r.calendarHidden,false);assert.ok(r.ended);
 h.act(a,{op:'schedule',title:'future',minutes:45,starts:[now+86400000],people:[t,s]});
 const f=[...h.rooms.values()].at(-1);h.act(a,{op:'calendarDelete',id:f.id});
 assert.ok(f.ended&&f.calendarHidden);assert.ok(a.msgs.some(m=>m.type==='cancelReminders'&&m.id===f.id));
 assert.doesNotMatch(calendarFile([f],now),/BEGIN:VEVENT/);
 h.act(a,{op:'calendarRestore',id:f.id});assert.ok(f.ended&&!f.calendarHidden);
 const overnight={id:'late',start:Date.UTC(2026,11,20,20,50),end:Date.UTC(2026,11,20,23,30),ended:Date.UTC(2026,11,20,21,30)};
 assert.equal(weekSchedule([overnight],'2026-12-20').byDay.filter(day=>day.length).length,1);
});
