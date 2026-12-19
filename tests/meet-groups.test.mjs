import test from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../meet-worker/engine.mjs';
function setup(){
 let now=Date.now();const store=new Map(),out={};
 const save=(r,id)=>r?store.set(r.id,structuredClone(r)):store.delete(id);
 const h=new Hub([],save,()=>now);
 const [admin,t,s,b,x]=['admin','teacher','student','student','teacher'].map((role,i)=>h.connect({uid:'u'+i,name:'p'+i,role},m=>out[i]=m));
 h.act(admin,{op:'makeGroup',title:'فصل',people:[t,s,b]});
 const id=out[1].groups[0].id;
 return {h,admin,t,s,b,x,out,id,now,store,advance:()=>now+=86400000*40}
}
test('permanent group survives restarts, protects grades and archive',()=>{
 const {h,admin,t,s,b,x,out,id,store,advance}=setup();
 assert.equal(out[4].groups.length,0);assert.equal(out[2].groups[0].students,undefined);
 const send=(c,action,m={})=>h.act(c,{op:'homework',id,action,...m});
 assert.throws(()=>send(x,'list'));send(t,'add',{days:7,text:'task'});
 send(s,'submit',{number:1,text:'secret'});send(t,'grade',{number:1,student:1,score:87,text:'good'});
 send(b,'list');assert.ok(!JSON.stringify(out[3]).includes('secret'));
 assert.throws(()=>h.act(t,{op:'archiveGroup',archive:true,id}));h.act(admin,{op:'archiveGroup',archive:true,id});assert.throws(()=>send(b,'submit',{number:1,text:'x'}));
 h.act(admin,{op:'archiveGroup',archive:false,id});advance();h.tick();
 const re=new Hub([...store.values()]);assert.equal(re.groups.get(id).tasks[0].answers[0].score,87)
});
test('weekly schedule uses approved roster only, rejects overlap and outsiders',()=>{
 const {h,admin,t,s,x,id,now}=setup();
 const m={op:'schedule',groupId:id,people:[x],minutes:60,starts:[now,now+7*86400000],title:'lesson'};
 assert.throws(()=>h.act(x,m));assert.throws(()=>h.act(s,m));assert.throws(()=>h.act(t,m));h.act(admin,m);
 assert.equal(h.rooms.size,2);assert.equal([...h.rooms.values()][0].people[1].uid,s.uid);
 assert.throws(()=>h.act(admin,m));assert.equal(h.rooms.size,2);
 h.memberActive=()=>false;assert.throws(()=>h.act(admin,{...m,starts:[now+86400000]}))
});
test('only administration converts sessions',()=>{
 const {h,admin,t,s,x,now}=setup();
 h.act(admin,{op:'schedule',people:[t,s],starts:[now],minutes:60,title:'A'});
 const source=[...h.rooms.keys()][0],m={op:'makeGroup',source,title:'new'};
 assert.throws(()=>h.act(x,m));assert.throws(()=>h.act(t,{...m,source:null,people:[t,s]}));assert.throws(()=>h.act(t,m));h.act(admin,m);assert.ok(h.rooms.get(source).groupId)
})
import {DatabaseSync} from 'node:sqlite';
import {Academy} from '../meet-worker/worker.mjs';
test('SQL group storage is isolated from expired room cleanup',()=>{
 const db=new DatabaseSync(':memory:'),ctx={storage:{sql:{exec:(s,...args)=>db.prepare(s).all(...args)}},waitUntil(){}};
 const a=new Academy(ctx,{}),admin=a.hub.connect({uid:'a',role:'admin'},()=>{});
 const people=['teacher','student'].map(role=>({uid:role,role,name:role}));
 for(const p of people)a.saveMember(p);
 a.hub.act(admin,{op:'makeGroup',title:'test',people});
 const b=new Academy(ctx,{});assert.equal(b.hub.groups.size,1);assert.equal(b.hub.rooms.size,0)
})
test('progress isolates students and counts zero grades and overlapping attendance',()=>{
 const {h,t,s,b,out,id,now,advance}=setup();
 const send=(c,action,m={})=>h.act(c,{op:'homework',id,action,...m});
 send(t,'add',{days:7,text:'task'});send(s,'submit',{number:1,text:'secret'});
 send(t,'grade',{number:1,student:1,score:0,text:'feedback'});
 h.rooms.set('lesson',{id:'lesson',groupId:id,people:h.groups.get(id).people,start:now-60000,end:now,ended:now,reviews:[],logs:[{uid:t.uid,in:now-60000,out:now},{uid:s.uid,in:now-30000,out:now}]});
 h.lists();
 const progress=i=>out[i].groups[0].progress;
 assert.equal(progress(1).length,2);assert.equal(progress(2).length,1);
 assert.equal(progress(2)[0].graded,1);assert.equal(progress(2)[0].points,0);
 assert.equal(progress(2)[0].shared,30000);assert.equal(progress(2)[0].total,60000);
 assert.equal(progress(3)[0].sent,0);assert.equal(progress(3)[0].present,0);
 advance();h.list(b);assert.equal(progress(3)[0].overdue,1);assert.equal(progress(3)[0].sessions,0)
})
