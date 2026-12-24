import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {Academy} from '../meet-worker/worker.mjs';
function fixture(){
 const db=new DatabaseSync(':memory:');
 const a=new Academy({storage:{sql:{exec:(q,...args)=>db.prepare(q).all(...args)}},waitUntil(){}},{});
 const student={uid:'s',role:'student',name:'s'},teacher={uid:'t',role:'teacher',name:'t'};
 a.saveMember(student);a.saveMember(teacher);
 const owner=a.hub.connect({uid:'a',role:'admin',name:'a'},()=>{});
 a.hub.act(owner,{op:'schedule',people:[teacher,student],title:'math',minutes:30,starts:[Date.now()]});
 const room=[...a.hub.rooms.values()][0];
 const replies=[];
 for(const uid of ['s','t','unrelated'])a.listeners.set(uid,{uid,expires:Date.now()+50000,ws:{send:x=>replies.push([uid,JSON.parse(x)]),close(){}}});
 return {a,room,student,teacher,replies};
}
test('first teacher entry only rings assigned student during 45s window',()=>{
 const {a,room,student,teacher,replies}=fixture();
 a.ring(room);assert.equal(replies.length,0);
 a.hub.act(a.hub.connect(teacher,()=>{}),{op:'join',id:room.id,consent:true});a.ring(room);
 assert.equal(replies.length,1);assert.equal(replies[0][0],'s');assert.equal(replies[0][1].id,room.id);
 room.blocked.push('s');a.ring(room);room.blocked=[];
 room.started-=50000;a.ring(room);room.started=Date.now();
 a.hub.act(a.hub.connect(student,()=>{}),{op:'join',id:room.id,consent:true});a.ring(room);
 assert.equal(replies.length,1);
});
test('receive keys require active student, revoked on block, invalid keys denied',async()=>{
 const {a,student,teacher}=fixture();
 assert.equal(a.issueCalls(teacher),undefined);
 const key=a.issueCalls(student);assert.equal(key.length,72);
 const req=new Request('https://test.org/calls',{headers:{Authorization:'Bearer '+key}});
 a.saveMember({...student,role:'blocked'});
 assert.equal(a.issueCalls(student),undefined);assert.equal((await a.fetch(req)).status,403)
});
