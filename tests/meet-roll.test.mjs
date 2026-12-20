import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {Academy} from '../meet-worker/worker.mjs';
import {advanceSnapshot} from '../dashboard/advance-credit.js';
import {suggestedPrice} from '../dashboard/meet/rates.mjs';
import {recordMeetAttendance} from '../push-worker/attendance.js';
function setup(){
 const db=new DatabaseSync(':memory:'),pending=[],writes=[],sent=[];
 const ctx={storage:{sql:{exec:(s,...args)=>db.prepare(s).all(...args)}},waitUntil:p=>pending.push(p)};
 const env={PUSH:{recordAttendance:async job=>{writes.push(job);return {state:'done'}}}};
 const a=new Academy(ctx,env),h=a.hub;
 const [admin,t,s,b]=['admin','teacher','student','student'].map((role,i)=>{
  const p={uid:'u'+i,name:'مشارك '+i,role};if(i)a.saveMember(p);
  return h.connect(p,m=>sent.push([i,m]))
 });
 h.act(admin,{op:'schedule',instant:true,title:'رياضيات',price:75.5,minutes:50,people:[t,s,b]});
 const r=[...h.rooms.values()][0],act=(client,op,m={})=>h.act(client,{op,id:r.id,consent:true,visual:true,...m});
 return {ctx,env,a,h,admin,t,s,b,r,act,sent,pending,writes}
}
test('admission from waiting, second teacher seat, rejoin, single create per student and no public prices',async()=>{
 const {a,h,t,s,b,r,act,admin,pending,writes,sent}=setup();
 assert.throws(()=>act(t,'setPrice',{price:1}));assert.throws(()=>act(admin,'setPrice',{price:-1}));
 act(admin,'join');act(s,'join');act(admin,'admit',{target:s.uid});assert.equal(writes.length,0);
 act(t,'join',{deviceKey:'a'.repeat(16)});act(b,'join');assert.equal(writes.length,1);
 const t2=h.connect({uid:t.uid,name:t.name,role:t.role},()=>{});
 act(t2,'join',{deviceKey:'b'.repeat(16),multiDevice:true});
 act(s,'leave');act(s,'join');act(t,'admit',{target:s.uid});act(t,'admit',{target:b.uid});
 await Promise.all(pending);await a.flushAttendance([r]);assert.deepEqual(writes.map(x=>x.student),['u2','u3']);
 assert.equal(writes[0].price,75.5);assert.ok(r.roll.every(x=>x.state==='done'));
 assert.throws(()=>act(admin,'setPrice',{price:12}));
 assert.ok(sent.filter(([i,m])=>i&&m.type==='list').every(([,m])=>m.rows.every(v=>!('price' in v)&&!('roll' in v))));
 act(t,'end');assert.equal(a.manage({action:'approve',id:r.id,uid:s.uid,price:1}).status,400)
});
test('failed writes survive restart, retry after room closes and do not repeat once complete',async()=>{
 const {a,t,s,r,act,env,ctx,pending}=setup();env.PUSH.recordAttendance=async()=>{throw Error('offline')};
 act(t,'join');act(s,'join');act(t,'admit',{target:s.uid});await Promise.all(pending);act(t,'end');
 assert.equal(r.roll[0].state,'pending');let count=0;env.PUSH.recordAttendance=async()=>{count++;return {state:'done'}};
 const restart=new Academy(ctx,env),loaded=restart.hub.rooms.get(r.id);loaded.roll[0].next=0;
 await restart.flushAttendance([loaded]);await restart.flushAttendance([loaded]);assert.equal(count,1)
});
test('the ledger allocates partial or full advances once, then releases the deduction on archive',async()=>{
 const {act,t,s,writes}=setup();act(t,'join');act(s,'join');act(t,'admit',{target:s.uid});
 let saved;
 const deps={base:()=> 'https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents',profile:async(_,id)=>({role:id===t.uid?'teacher':'student',status:'active'}),
 cairoMinute:()=> '2026-12-20T09:00',google:async(_,url,{writes:[w]})=>{
  assert.equal(w.currentDocument.exists,false);assert.match(w.update.name,/^projects\/p\/databases\/\(default\)\/documents\/lessonAttendance\/meet-.+-u2$/);
  if(saved)return {r:{ok:false},j:{error:{status:'ALREADY_EXISTS'}}};
  saved=w.update;return {r:{ok:true}}
 }};
 const save=()=>recordMeetAttendance({},writes[0],deps);assert.equal((await save()).state,'done');
 const row={id:saved.name,...Object.fromEntries(Object.entries(saved.fields).map(([k,v])=>[k,Object.values(v)[0]]))};
 assert.equal(row.paid,false);assert.equal(row.advanceUseMode,'deduct');
 for(const creditPiastres of [0,2500,7550,10000]){
  const payments=[{status:'approved',createdAt:{seconds:1800000000},creditPiastres}];
  const calc=()=>advanceSnapshot([row],payments);
  assert.equal(calc().unpaidAfterPiastres,Math.max(7550-creditPiastres,0));
  assert.equal(calc().availableAdvancePiastres,Math.max(creditPiastres-7550,0));
  row.deleted=true;await save();assert.equal(calc().availableAdvancePiastres,creditPiastres);assert.equal(calc().unpaidAfterPiastres,0);row.deleted=false
 }
});
test('visual off is room scoped, avatars are owned by the sender and removable',()=>{
 const {a,t,s,b,act,sent}=setup();act(t,'join');act(s,'join');act(b,'join');act(t,'admit',{target:s.uid});
 act(t,'visual',{value:'screen'});act(t,'visual',{value:'off'});
 assert.equal(sent.filter(([i,m])=>i===2&&m.type==='visual').at(-1)[1].value,'off');
 assert.throws(()=>act(b,'visual',{value:'camera'}));
 assert.throws(()=>a.savePhoto(s,'https://tracker.invalid/picture'));
 a.savePhoto(s,'data:image/jpeg;base64,/9j/abc=');assert.ok(a.photo(s.uid));assert.equal(a.photo(b.uid),'');
 assert.equal(sent.some(([i,m])=>i===3&&m.type==='face'),false);
 a.savePhoto(s,'');assert.equal(a.photo(s.uid),'');
});
test('rate suggestions use platform pricing, with unknown rates left for administration',()=>{
 for(const [title,price] of [['العلوم',60],['رياضيات',75],['فقه',75],['قرآن',50],['تجربة',null],['رياضيات مجانية',null]])assert.equal(suggestedPrice(title),price,title)
});
