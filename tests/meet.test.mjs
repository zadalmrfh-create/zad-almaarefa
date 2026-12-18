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
 const {t,s,go,start,room,advance,h}=setup();start();advance(5420000);assert.equal(overlap(room(),'s'),5400000);assert.equal(t.room,null);
 assert.throws(()=>go(t,'join'));go(s,'review',{score:4});assert.throws(()=>go(s,'review',{score:2}));advance(31*86400000);assert.equal(h.rooms.size,0)
});
test('no early join or collisions on extension',()=>{
 const {a,t,go,h,plan,advance}=setup();h.act(a,{...plan,starts:[plan.starts[0]+360000,plan.starts[0]+360000+95*60000]});assert.throws(()=>go(t,'join'));advance(60000);go(t,'join');assert.throws(()=>go(a,'extend'))
});
test('Cairo weekly recurrence respects summer time',()=>{
 const arr=weeks('2026-04-20T17:15',2);assert.equal(local(arr[1]),'2026-04-27T17:15');assert.equal(arr[1]-arr[0],167*3600000)
});
