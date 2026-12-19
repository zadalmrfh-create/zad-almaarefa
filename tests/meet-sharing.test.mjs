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
test('legacy private and attachment methods are disabled on the server',()=>{
 const {s,b,t,act,m,room,permit}=live();
 assert.throws(()=>act(s,{op:'dm',target:t.uid,text:'secret'}));
 assert.throws(()=>act(t,{op:'file',target:'',key:'key',part:0,count:1,data:'JVBERi0x',kind:'pdf'}));
 for(const k of ['dm','files','peers'])assert.throws(()=>permit(s,k,true));
 assert.ok(!JSON.stringify(m(b)).includes('secret'));assert.ok(!JSON.stringify(room()).includes('secret'));
 act(s,{op:'chat',text:'group message'});assert.equal(m(b).at(-1).message.body,'group message');
 assert.throws(()=>act(s,{op:'permit',target:b.uid,key:'chat',on:false}));
 permit(s,'chat',false);assert.throws(()=>act(s,{op:'chat',text:'denied'}));
 act(s,{op:'leave'});act(s,{op:'join',consent:true});act(t,{op:'admit',target:s.uid});assert.throws(()=>act(s,{op:'chat',text:'denied'}))
})
