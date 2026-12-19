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
function live(){
 const f=fixture(),{t,s,b,act}=f;
 for(const c of [t,s,b])act(c,{op:'join',consent:true});
 for(const c of [s,b])act(t,{op:'admit',target:c.uid});
 return {...f,permit:(u,key,on)=>act(t,{op:'permit',target:u.uid,key,on})}
}
test('private text only to sender and recipient, never in transcript',()=>{
 const {s,b,t,act,m,room,permit}=live();
 act(s,{op:'dm',target:t.uid,text:'secret'});
 assert.equal(m(t).at(-1).body,'secret');assert.equal(m(s).at(-1).body,'secret');
 assert.ok(!JSON.stringify(m(b)).includes('secret'));assert.ok(!JSON.stringify(room()).includes('secret'));
 permit(s,'dm',false);assert.throws(()=>act(s,{op:'dm',target:t.uid,text:'hi'}))
});
test('peers must both be enabled and students cannot grant rights',()=>{
 const {s,b,t,act,permit}=live(),dm={op:'dm',target:b.uid,text:'hi'};
 assert.throws(()=>act(s,dm));permit(s,'peers',true);assert.throws(()=>act(s,dm));
 permit(b,'peers',true);act(s,dm);assert.throws(()=>act(s,{op:'permit',target:b.uid,key:'chat',on:false}));
 permit(s,'chat',false);assert.throws(()=>act(s,{op:'chat',text:'denied'}));
 act(s,{op:'leave'});act(s,{op:'join',consent:true});act(t,{op:'admit',target:s.uid});assert.throws(()=>act(s,{op:'chat',text:'denied'}))
});
const file={op:'file',key:'key',part:0,count:2,data:'JVBERi0x',kind:'pdf'};
test('file relay scope, revocation mid-transfer, and sequencing',()=>{
 const {t,s,b,act,permit,m,room}=live(),f={...file,target:t.uid};
 assert.throws(()=>act(s,f));permit(s,'files',true);assert.throws(()=>act(s,{...f,data:'AAAA'}));act(s,f);
 assert.equal(m(t).at(-1).data,f.data);assert.ok(!m(b).some(x=>x.type==='attachment'));
 permit(s,'files',false);assert.throws(()=>act(s,{...f,part:1}));assert.ok(!JSON.stringify(room()).includes(f.data))
});
test('group file reaches both live students only and sender receives completion',()=>{
 const {t,s,b,o,act,m}=live();act(t,{...file,target:'',count:1});
 for(const c of [s,b])assert.equal(m(c).at(-1).type,'attachment');
 assert.equal(m(t).at(-1).type,'fileSent');assert.ok(!m(o).some(x=>x.type==='attachment'))
})
