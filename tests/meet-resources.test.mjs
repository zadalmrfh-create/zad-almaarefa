import test from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../meet-worker/engine.mjs';
function fixture(){
 let now=Date.now(),store=new Map(),out={};
 const h=new Hub([], (r,id)=>r?store.set(r.id,structuredClone(r)):store.delete(id),()=>now);
 const [a,t,s,x,u]=['admin','teacher','student','student','teacher'].map((role,i)=>h.connect({uid:'u'+i,role,name:'P'+i},m=>out[i]=m));
 h.act(a,{op:'makeGroup',title:'Math',people:[t,s]});
 const g=out[1].groups[0].id;
 h.act(a,{op:'schedule',groupId:g,title:'Algebra',minutes:60,starts:[now]});
 const r=out[1].rows[0].id;
 const add=(c,id,props={})=>h.act(c,{op:'library',id,action:'add',kind:'material',title:'Review',url:'https://example.org/worksheet.pdf',...props});
 return {h,a,t,s,x,u,out,g,r,add,store,advance:n=>now+=n};
}
test('library ACL, HTTPS validation, listing and immutable scope',()=>{
 const {h,t,s,x,u,out,g,r,add}=fixture();
 for(const c of [s,x,u])assert.throws(()=>add(c,g));
 for(const c of [s,x,u])assert.throws(()=>add(c,r));
 for(const url of ['javascript:alert(1)','http://example.com','https://user:pass@example.com','https://example.com:8080'])assert.throws(()=>add(t,g,{url}));
 add(t,g);add(t,r,{title:'Practice'});
 assert.equal(out[2].groups[0].resources[0].title,'Review');
 assert.equal(out[2].rows[0].resources[0].title,'Practice');
 assert.equal(out[3].groups.length,0);assert.equal(out[4].rows.length,0);
 const item=out[1].groups[0].resources[0].id;
 assert.throws(()=>add(t,r,{action:'edit',item,title:'other'}));
 assert.throws(()=>add(s,g,{action:'remove',item}));
 add(t,g,{action:'edit',item,title:'Updated'});assert.equal(out[2].groups[0].resources[0].title,'Updated');
 add(t,g,{action:'remove',item});assert.equal(out[2].groups[0].resources.length,0)
});
test('recordings require ended attended room and trusted link; legacy recording remains editable',()=>{
 const {h,a,t,out,g,r,add,advance}=fixture();
 const rec={kind:'recording',url:'https://drive.google.com/file/d/example/view',title:'Recording'};
 assert.throws(()=>add(t,g,rec));assert.throws(()=>add(t,r,rec));
 h.act(t,{op:'join',id:r,consent:true});advance(3600001);h.tick();assert.throws(()=>add(t,r,rec));advance(600000);h.tick();
 assert.throws(()=>add(t,r,{...rec,url:'https://evil.example/video'}));
 h.act(t,{op:'resource',id:r,url:'https://mega.nz/file/abc'});
 add(t,r,rec);
 assert.equal(out[2].rows[0].resources.length,2);
 add(t,r,{action:'edit',item:'legacy',...rec,title:'Old recording'});
 assert.equal(out[2].rows[0].resources.length,2);assert.equal(h.rooms.get(r).recording,'');
 const item=out[2].rows[0].resources[0].id;add(a,r,{action:'remove',item});assert.equal(out[2].rows[0].resources.length,1)
});
test('permanent group resources survive restart and room retention, archive is read-only',()=>{
 const {h,a,t,s,g,r,add,advance,store}=fixture();
 add(t,g);add(t,r);
 h.act(a,{op:'archiveGroup',id:g,archive:true});
 assert.throws(()=>add(t,g));assert.throws(()=>add(a,g,{action:'remove',item:h.groups.get(g).resources[0].id}));
 advance(3600001);h.tick();advance(31*86400000);h.tick();
 const restart=new Hub([...store.values()]);let list;
 restart.connect(s,m=>list=m);
 assert.equal(list.rows.length,0);assert.equal(list.groups[0].resources.length,1);
 assert.equal(list.groups[0].archived,true)
});
