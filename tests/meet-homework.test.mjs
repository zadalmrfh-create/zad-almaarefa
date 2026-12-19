import test from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../meet-worker/engine.mjs';
function fixture(){
 let time=Date.now(),last={},sent={};
 const h=new Hub([],r=>last=structuredClone(r),()=>time);
 const [a,t,s,b,o]=['admin','teacher','student','student','student'].map((role,i)=>{
 const uid='u'+i;sent[uid]=[];return h.connect({uid,name:uid,role},m=>sent[uid].push(m))});
 h.act(a,{op:'schedule',title:'Arabic',people:[t,s,b],starts:[time],minutes:30});
 const id=last.id,act=(c,m)=>h.act(c,{id,op:'homework',...m});
 return {a,t,s,b,o,act,m:c=>sent[c.uid],advance:n=>time+=n,room:()=>last}
}
test('web roles, edits, grade zero, privacy, deadline and persistence',()=>{
 const {t,s,b,o,act,m,advance,room}=fixture(),add={action:'add',days:1,text:'task'},sub={action:'submit',number:1,text:'private'},grade={action:'grade',number:1,student:1,score:0,text:'try again'};
 assert.throws(()=>act(s,add));act(t,add);assert.throws(()=>act(o,sub));act(s,sub);
 assert.throws(()=>act(b,grade));act(t,grade);assert.throws(()=>act(s,sub));
 act(b,{action:'list'});assert.ok(!JSON.stringify(m(b)).includes('private'));assert.equal(m(b).at(-1).tasks[0].students.length,1);
 assert.equal(room().tasks[0].answers[0].score,0);advance(86400001);assert.throws(()=>act(b,sub));act(s,{action:'list'});assert.equal(m(s).at(-1).tasks[0].students[0].answer.feedback,'try again')
});
test('homework and slash commands are unavailable inside calls',()=>{
 const {t,s,b,act,m,room}=fixture();
 for(const c of [t,s,b])act(c,{op:'join',consent:true});
 for(const c of [s,b])act(t,{op:'admit',target:c.uid});
 assert.throws(()=>act(t,{op:'chat',text:'/واجب 7 task'}));
 assert.throws(()=>act(t,{action:'add',days:7,text:'task'}));
 assert.throws(()=>act(s,{op:'chat',text:'/حل 1 secret'}));
 assert.equal(room().chat.length,0);
 act(t,{op:'leave'});act(t,{action:'add',days:7,text:'task',link:'https://example.com/worksheet'});
 act(s,{op:'leave'});act(s,{action:'submit',number:1,link:'https://example.com/solution'});
 act(t,{action:'list'});assert.equal(m(t).at(-1).tasks[0].students[0].answer.link,'https://example.com/solution');
 assert.throws(()=>act(t,{action:'add',days:7,link:'javascript:alert(1)'}))
})
test('center counts each submission and only returns the current student score',()=>{
 const {t,s,b,act,m}=fixture();
 const work=c=>m(c).filter(x=>x.type==='list').at(-1).rows[0].work[0].slice(1);
 act(t,{action:'add',days:1,text:'math'});
 assert.deepEqual(work(s),[1,0,0,null]);
 act(s,{action:'submit',number:1,text:'private'});
 assert.deepEqual(work(t),[1,1,0,null]);
 assert.deepEqual(work(b),[1,0,0,null]);
 act(t,{action:'grade',number:1,student:1,score:0,text:''});
 assert.deepEqual(work(s),[0,0,1,0]);
 assert.deepEqual(work(t),[1,0,1,null]);
 assert.deepEqual(work(b),[1,0,0,null])
})
