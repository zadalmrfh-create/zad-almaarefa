import test from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../meet-worker/engine.mjs';
import {weeks,local,overlap} from '../dashboard/meet/time.mjs';
function setup(){
 let time=1800000000000;
 const h=new Hub([],()=>{},()=>time), create=(uid,role)=>{let msgs=[];const c=h.connect({uid,name:uid,role},m=>msgs.push(m));c.msgs=msgs;return c};
 const a=create('a','admin'),t=create('t','teacher'),s=create('s','student'),p=create('p','student');
 const plan={op:'schedule',people:[t,s,p],minutes:90,title:'math',starts:[time]};
 const go=(c,op,rest={})=>h.act(c,{id:[...h.rooms.keys()][0],op,...rest});
 const start=()=>{h.act(a,plan);go(t,'join',{consent:true});go(s,'join',{consent:true});go(t,'admit',{target:'s'})};
 return {a,t,s,p,go,create,h,plan,start,advance:d=>{time+=d;h.tick()},room:()=>[...h.rooms.values()][0]}
}
test('admin scheduling, roster isolation and three slots',()=>{
 const {h,a,s,t,plan,go,create}=setup();assert.throws(()=>h.act(t,plan));h.act(a,plan);
 assert.throws(()=>h.act(a,plan));const foreign=create('z','student');assert.equal(foreign.msgs[0].rows.length,0);assert.throws(()=>go(foreign,'join'));
 for(let i=1;i<=3;i++){const op=()=>h.act(a,{...plan,people:[{uid:'t'+i,name:'T'},{uid:'s'+i,name:'S'}]});if(i===3)assert.throws(op);else op()}
 assert.equal(h.rooms.size,3);assert.throws(()=>go(s,'end'))
});
test('admission, duplicate login, admin seat and privacy',()=>{
 const {a,p,go,t,s,start,create}=setup();start();go(p,'join');
 assert.throws(()=>go(p,'chat',{text:'hi'}));assert.throws(()=>go(p,'signal',{target:'t',data:{candidate:'abc'}}));
 go(t,'admit',{target:'p'});go(a,'join');assert.equal(t.msgs.at(-2).members.length,4);
 assert.throws(()=>go(create('admin2','admin'),'join'));assert.throws(()=>go(create('s','student'),'join'));assert.throws(()=>go(s,'kick',{target:'p'}));
 go(t,'kick',{target:'s'});assert.throws(()=>go(s,'join'));go(a,'restore',{target:'s'});go(s,'join');assert.equal(s.live,false)
});
test('consent is withdrawn and late arrival stops recording',()=>{
 const {a,t,s,go,start}=setup();start();go(t,'record',{on:true});assert.ok(t.recording);
 go(s,'consent',{on:false});assert.ok(!t.recording);assert.throws(()=>go(t,'record',{on:true}));
 go(s,'consent',{on:true});go(t,'record',{on:true});go(a,'join');assert.ok(!t.recording);assert.throws(()=>go(a,'record',{on:true}))
});
test('server time, expiry, one feedback, overlap and cleanup',()=>{
 const {t,s,go,start,room,advance,h}=setup();start();advance(14420000);assert.equal(overlap(room(),'s'),14400000);assert.equal(t.room,null);
 assert.throws(()=>go(t,'join'));go(s,'review',{score:4});assert.throws(()=>go(s,'review',{score:2}));advance(31*86400000);assert.equal(h.rooms.size,0)
});
test('no early join or collisions on extension',()=>{
 const {a,t,go,h,plan,advance}=setup();h.act(a,{...plan,starts:[plan.starts[0]+360000,plan.starts[0]+360000+95*60000]});assert.throws(()=>go(t,'join'));advance(60000);go(t,'join');assert.throws(()=>go(a,'extend'))
});
test('Cairo weekly recurrence respects summer time',()=>{
 const arr=weeks('2026-04-20T17:15',2);assert.equal(local(arr[1]),'2026-04-27T17:15');assert.equal(arr[1]-arr[0],167*3600000)
});
test('three live classes including the same admin in separate rooms, no cross-room messages',()=>{
 const {h,create,plan}=setup(),rooms=[];
 for(let i=0;i<3;i++){
  const [a,t,s,p]=['admin','teacher','student','student'].map((role,j)=>create(j?'u'+i+j:'admin',role));
  h.act(a,{...plan,people:[t,s,p]});const id=[...h.rooms.keys()].at(-1);
  for(const c of [t,s,p,a])h.act(c,{op:'join',id});
  for(const c of [s,p])h.act(t,{op:'admit',id,target:c.uid});
  rooms.push({a,t,s,p,id})
 }
 assert.equal([...h.clients].filter(x=>x.live).length,12);
 const [x,y]=rooms;assert.throws(()=>h.act(x.s,{op:'signal',id:x.id,target:y.t.uid,data:{candidate:'demo'}}));
 h.act(x.s,{op:'chat',id:x.id,text:'test'});assert.ok(!y.s.msgs.some(m=>m.type==='message'));
 assert.throws(()=>h.act(x.s,{op:'history',id:x.id}));h.act(x.a,{op:'history',id:x.id});assert.equal(x.a.msgs.at(-1).chat.length,1)
});
test('teacher can silence but cannot enable devices; disconnect ends a single interval',()=>{
 const {t,s,go,start,advance,h,room}=setup();start();
 go(t,'mute',{target:s.uid,on:true});go(t,'camera',{target:s.uid,on:true});
 assert.ok(s.muted&&s.videoOff);assert.throws(()=>go(s,'mute',{target:s.uid,on:false}));
 advance(15000);h.disconnect(s);advance(10000);go(t,'end');assert.equal(overlap(room(),s.uid),15000)
})
test('admin recording requires unanimity and stops on withdrawal',()=>{
 const {a,t,s,go,start}=setup();start();go(a,'join',{consent:true});
 go(a,'record',{on:true});assert.equal(t.msgs.at(-1).recorder,a.uid);
 assert.throws(()=>go(s,'record',{on:true}));assert.throws(()=>go(t,'record',{on:true}));
 go(s,'consent',{on:false});assert.equal(a.recording,false);assert.throws(()=>go(a,'record',{on:true}))
});
test('custom minutes and four hour cap',()=>{
 const {a,h,plan,room,go}=setup();
 for(const minutes of [0,1.5,241])assert.throws(()=>h.act(a,{...plan,minutes}));
 h.act(a,{...plan,minutes:237});go(a,'extend');assert.equal(room().end-room().start,14400000)
});


test('automatic overtime with admitted student, reconnect and explicit teacher end',()=>{
 const {t,s,a,go,start,room,advance}=setup();start();
 assert.throws(()=>go(t,'extend'));assert.throws(()=>go(s,'extend'));
 advance(90*60000);assert.equal(room().phase,'overtime');assert.equal(room().end-room().start,14400000);
 go(s,'leave');assert.equal(room().phase,'grace');advance(9*60000);
 go(s,'join');assert.equal(room().phase,'grace');go(t,'admit',{target:'s'});assert.equal(room().phase,'overtime');
 advance(30*60000);go(t,'end');assert.ok(room().ended);assert.equal(overlap(room(),'s'),120*60000)
});
test('waiting or admin presence is not a student and grace never exceeds the cap',()=>{
 const {h,plan,a,t,s,go,room,advance}=setup();
 h.act(a,{...plan,minutes:235});go(t,'join');go(a,'join');go(s,'join');
 advance(235*60000);assert.equal(room().phase,'grace');advance(5*60000);assert.ok(room().ended)
});
test('admin may choose fixed timing with ten minutes grace',()=>{
 const {h,plan,a,t,s,go,room,advance}=setup();
 h.act(a,{...plan,autoContinue:false});go(t,'join');go(s,'join');go(t,'admit',{target:'s'});
 advance(90*60000);assert.equal(room().phase,'grace');advance(600000);assert.ok(room().ended)
});
test('one remaining admitted student sustains overtime and departure starts a single grace period',()=>{
 const {start,go,t,s,p,advance,room}=setup();start();go(p,'join');go(t,'admit',{target:'p'});
 advance(95*60000);go(s,'leave');assert.equal(room().phase,'overtime');go(p,'leave');
 advance(599999);assert.equal(room().ended,0);advance(1);assert.ok(room().ended)
});
test('manual admin extension retains automatic continuation and respects later bookings',()=>{
 const {start,go,a,t,s,advance,room,h,plan}=setup();start();
 go(a,'extend');advance(105*60000);assert.equal(room().phase,'overtime');
 assert.equal(t.room,room().id);assert.equal(s.room,room().id);
 h.act(a,{...plan,starts:[room().start+120*60000]});assert.equal(h.rooms.size,2);
 advance(20*60000);assert.equal(t.room,room().id);go(t,'end');assert.equal(h.rooms.size,2)
});
test('empty scheduled rooms expire normally; joining from grace requires admission',()=>{
 const {a,h,plan,t,s,go,advance,room}=setup();
 h.act(a,plan);go(t,'join');advance(90*60000);assert.equal(room().phase,'grace');
 go(s,'join');assert.equal(room().phase,'grace');go(t,'admit',{target:'s'});assert.equal(room().phase,'overtime');
 const empty=setup();empty.h.act(empty.a,empty.plan);empty.advance(90*60000);assert.ok(empty.room().ended)
});
