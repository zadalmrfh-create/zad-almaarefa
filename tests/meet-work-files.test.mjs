import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {Hub} from '../meet-worker/engine.mjs';
import {WorkFiles} from '../meet-worker/work-files.mjs';
test('persistent homework file bytes, role privacy, no forged file references, safe limits',()=>{
 const db=new DatabaseSync(':memory:'),sql={exec:(s,...args)=>db.prepare(s).all(...args)},h=new Hub(),out={};
 const [a,t,s,b,x]=['admin','teacher','student','student','student'].map((role,i)=>h.connect({uid:'u'+i,name:'p'+i,role},m=>out[i]=m));
 h.act(a,{op:'makeGroup',title:'class',people:[t,s,b]});const id=out[1].groups[0].id;
 const files=new WorkFiles(sql,h);h.fileFor=(r,c,key)=>files.validate(r,c,key);
 const action=(c,m)=>h.act(c,{op:'homework',id,...m});
 const data=btoa('%PDF-1.4 sample'),key=crypto.randomUUID(),m={id,key,kind:'pdf',count:1,part:0,data};
 assert.throws(()=>files.upload(x,m));assert.throws(()=>files.upload(t,{...m,data:'AAAA'}));
 files.upload(t,m);action(t,{action:'add',days:7,file:key});assert.throws(()=>action(t,{action:'add',days:7,file:crypto.randomUUID()}));assert.throws(()=>action(s,{action:'submit',number:1,file:key}));
 const reopened=new WorkFiles(sql,h);reopened.read(s,{id,key});assert.equal(out[2].data,data);assert.throws(()=>reopened.read(x,{id,key}));
 const solution=crypto.randomUUID();files.upload(s,{...m,key:solution});action(s,{action:'submit',number:1,file:solution});reopened.read(t,{id,key:solution});assert.equal(out[1].key,solution);
 assert.throws(()=>files.read(b,{id,key:solution}));action(b,{action:'list'});assert.ok(!JSON.stringify(out[3]).includes(solution));
 files.cleanup(Date.now()+2*86400000);files.read(s,{id,key});assert.equal(out[2].data,data);db.close()
})
