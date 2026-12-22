import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import worker,{ZadStage} from './index.mjs';
import {Source} from './source.mjs';
const makeStorage=()=>{const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 return {db,sql:{},transactionSync(f){db.exec('BEGIN IMMEDIATE');try{const r=f();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};
};
// The SQL shim executes statements eagerly, like Cloudflare SQL storage.
function storage(){
 const st=makeStorage();
 st.sql.exec=(q,...args)=>{const s=st.db.prepare(q),rows=s.columns().length?s.all(...args):(s.run(...args),[]);return {toArray:()=>rows}};
 return st;
}
const ports=JSON.parse(process.env.ZAD_EMULATOR_PORTS||'null');
test('stage API persists source and checkpoints across object restart; outage, retry, deletion and recovery',async t=>{
 const st=storage(),original=globalThis.fetch,docs=new Map(),key='a'.repeat(64);let object;
 const env={STAGE_ONLY:'yes',RUN:'test-'+randomUUID(),KEY:key,EXPIRES:String(Date.now()+600000),
  MEET1:'owner',MEET2:'owner',CHAT1:'owner',CHAT2:'owner',
  STAGE:{idFromName:x=>x,get:id=>({fetch:req=>object.fetch(req)})}};
 object=new ZadStage({storage:st},env);
 const request=(step,k=key)=>new Request('https://stage.invalid/'+step,{method:'POST',headers:{Authorization:'Bearer '+k}});
 const names=['zad-meet-1','zad-meet-2','zad-chat-1','zad-chat-2'];
 globalThis.fetch=async(url,init)=>{
  const u=new URL(url);assert.equal(u.hostname,'firestore.googleapis.com');assert.equal(init.redirect,'manual');
  const target=names.find(n=>u.pathname.includes('/projects/'+n+'/'));assert.ok(target);
  if(ports){
   const actual=String(url).replace('https://firestore.googleapis.com','http://127.0.0.1:'+ports[names.indexOf(target)]).replace('/projects/'+target+'/','/projects/demo-'+target+'/');
   const r=await original(actual,init);if(!r.ok)return r;const d=await r.json();d.name=d.name.replace('/demo-'+target+'/','/'+target+'/');return Response.json(d);
  }
  const name=u.pathname.slice(4);
  if(init.method==='POST'){const path=name+'/'+u.searchParams.get('documentId');if(docs.has(path))return new Response('{}',{status:409});const d={name:path,...JSON.parse(init.body)};docs.set(path,d);return Response.json(d)}
  return docs.has(name)?Response.json(docs.get(name)):new Response('{}',{status:404});
 };
 t.after(()=>{globalThis.fetch=original;st.db.close()});
 assert.equal((await worker.fetch(request('initial','wrong'),env)).status,403);
 assert.equal((await object.fetch(request('initial','wrong'))).status,403);
 assert.equal((await worker.fetch(request('recovery'),env)).status,409);
 for(const step of ['initial','failover','during-outage','deletion','recovery']){
  object=new ZadStage({storage:st},env);
  const res=await worker.fetch(request(step),env);const out=await res.json();assert.equal(res.status,200,JSON.stringify(out));assert.equal(out.ok,true);
  const repeat=await (await worker.fetch(request(step),env)).json();assert.equal(repeat.alreadyComplete,true);
 }
 const probe=await (await worker.fetch(request('probe'),env)).json();assert.equal(probe.storage,'ready');assert.equal(probe.progress,5);
 const binding=env.STAGE;env.STAGE={idFromName(){throw Error('private runtime detail')}};const failure=await (await worker.fetch(request('probe'),env)).json();assert.deepEqual(failure,{ok:false,error:'DO_BINDING_FAILED',kind:'Error'});env.STAGE=binding;
 const q=object.source.summary();assert.deepEqual(q.heads,{meet:3,chat:3});assert.deepEqual(q.checkpoints,{meet1:3,meet2:3,chat1:3,chat2:3});
 assert.equal(q.approvals,0);assert.equal(q.messages,2);assert.equal(q.rooms,0);
 env.EXPIRES='0';assert.equal((await worker.fetch(request('recovery'),env)).status,403);
});
test('atomic outbox, identical retries, and changed chat nonce reject even after deletion',async()=>{
 const st=storage(),s=new Source(st);
 const r={id:'test-room',title:'test-title',start:1,end:2,ended:null};
 const m={thread:'test-thread',sender:'test-a',peer:'test-b',nonce:'test-nonce',body:'test-message',created:1};
 try{
  assert.throws(()=>s.room(r,()=>{throw Error('rollback')}),/rollback/);
  assert.equal(s.summary().rooms,0);assert.equal(s.head('meet'),0);
  await assert.rejects(s.message(m,()=>{throw Error('rollback')}),/rollback/);
  assert.equal(s.summary().messages,0);assert.equal(s.head('chat'),0);
  assert.equal(s.room(r),true);assert.equal(s.room(r),false);assert.equal(s.head('meet'),1);
  const a=await s.message(m);assert.equal((await s.message(m)).id,a.id);assert.equal(s.head('chat'),1);
  s.deleteMessage(a.id);await assert.rejects(s.message({...m,body:'test-changed'}),/IDEMPOTENCY_CONFLICT/);
  assert.equal((await s.message(m)).duplicate,true);assert.equal(s.head('chat'),2);
  assert.throws(()=>s.ack('meet1',2),/BAD_CHECKPOINT/);
 }finally{st.db.close()}
});
