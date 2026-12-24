import test from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../meet-worker/engine.mjs';
function fixture(){
 let now=Date.now();
 const h=new Hub([],()=>{},()=>now),last={};
 function add(uid,role){return h.connect({uid,name:uid,role},x=>{if(x.type==='room')last[uid]=x})}
 const a=add('a','admin'),t=add('t','teacher'),s=add('s','student'),b=add('b','student');
 h.act(a,{op:'schedule',title:'math',people:[t,s,b],starts:[now],minutes:30});
 const r=[...h.rooms.values()][0];
 const act=(c,op,data={})=>h.act(c,{id:r.id,op,...data});
 for(const u of [t,s,b])act(u,'join',{consent:true});
 for(const u of [s,b])act(t,'admit',{target:u.uid});
 const question={text:'2+2',choices:['3','4'],correct:1,seconds:15};
 return {act,t,s,b,last,question,advance:ms=>{now+=ms;h.tick()}}
}
test('only host starts and closes, one answer per student, no early disclosure',()=>{
 const {act,t,s,b,last,question}=fixture();
 assert.throws(()=>act(s,'quizStart',question));
 act(t,'quizStart',question);
 const data={question:last.s.quiz.id,choice:1};
 act(s,'quizAnswer',data);assert.throws(()=>act(s,'quizAnswer',data));
 assert.equal(last.s.quiz.mine,1);assert.equal(last.b.quiz.mine,undefined);
 assert.equal(last.b.quiz.answers,undefined);assert.equal(last.s.quiz.correct,undefined);
 assert.equal(last.t.quiz.answers[0].choice,1);
 assert.throws(()=>act(b,'quizEnd',data));act(t,'quizEnd',data);
 assert.equal(last.s.quiz.correct,1);assert.throws(()=>act(b,'quizAnswer',data))
});
test('timeout and stale submissions',()=>{
 const {act,t,s,last,question,advance}=fixture();
 act(t,'quizStart',question);const id=last.s.quiz.id;advance(15000);
 assert.equal(last.s.quiz.closed,true);act(t,'quizStart',question);
 assert.throws(()=>act(s,'quizAnswer',{question:id,choice:0}))
});
test('hand order and host moderation',()=>{
 const {act,t,s,b,last,advance}=fixture();
 act(s,'hand',{on:true});advance(500);act(b,'hand',{on:true});
 const members=last.t.members;assert.ok(members[1].handAt<members[2].handAt);
 assert.throws(()=>act(b,'lowerHand',{target:'s'}));
 act(t,'lowerHand',{target:'s'});assert.equal(last.s.members[1].hand,false);
});
