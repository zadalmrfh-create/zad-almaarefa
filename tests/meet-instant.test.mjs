import test from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../meet-worker/engine.mjs';
test('instant lesson uses server clock, opens immediately, protects role and overlap',()=>{
 const now=Date.UTC(2026,11,19,22,30),out={},store=new Map();
 const h=new Hub([],r=>store.set(r.id,structuredClone(r)),()=>now);
 const [a,t,s,u]=['admin','teacher','student','student'].map((role,i)=>h.connect({uid:'u'+i,name:'P'+i,role},m=>out[i]=m));
 const m={op:'schedule',instant:true,starts:[now+86400000,now+172800000],title:'فقه',minutes:60,people:[t,s]};
 assert.throws(()=>h.act(t,m));assert.throws(()=>h.act(s,m));h.act(a,m);
 const [r]=h.rooms.values();
 assert.equal(h.rooms.size,1);assert.equal(r.start,now);assert.equal(r.end,now+3600000);assert.equal(store.get(r.id).start,now);assert.equal(out[3].rows.length,0);
 assert.throws(()=>h.act(a,m));
 h.act(a,{op:'join',id:r.id,consent:true});assert.equal(a.live,true);
 h.act(t,{op:'join',id:r.id,consent:true});assert.equal(t.live,true);
 h.act(s,{op:'join',id:r.id,consent:true});assert.equal(s.live,false);
 h.act(t,{op:'admit',id:r.id,target:s.uid});assert.equal(s.live,true);
 assert.throws(()=>h.act(a,{...m,people:[t,u]}))
});
