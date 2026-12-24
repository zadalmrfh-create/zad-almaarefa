import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../meet-worker/worker.mjs';
test('reject cross-origin and anonymous calls before allocating sockets',async()=>{
 const env={SITE_ORIGIN:'https://example.org',FIREBASE_WEB_KEY:'demo',MEET:{get:()=>({}),idFromName:()=>0}};
 for(const origin of [env.SITE_ORIGIN,'https://other.invalid']){
 const r=await worker.fetch(new Request('https://localhost/ticket',{method:'POST',headers:{Origin:origin}}),env);
 assert.equal(r.status,403)
 }
});
import {Academy} from '../meet-worker/worker.mjs';
import {DatabaseSync} from 'node:sqlite';
function setup(t){
 const db=new DatabaseSync(':memory:');
 const ctx={storage:{sql:{exec:(s,...args)=>db.prepare(s).all(...args)}},waitUntil(){}};
 const hub=new Academy(ctx,{});
 const env={SITE_ORIGIN:'https://test.org',FIREBASE_WEB_KEY:'dummy',ADMIN_EMAIL:'owner@test.org',MEET:{idFromName:()=>1,get:()=>({fetch:(url,opts)=>hub.fetch(new Request(url,opts))})}};
 const profile={localId:'user1',emailVerified:true,email:'member@test.org',displayName:'M'};
 const urls=[];
 t.mock.method(globalThis,'fetch',async url=>{urls.push(url);return Response.json({users:[profile]})});
 const call=(body,path=body?'manage':'ticket')=>worker.fetch(new Request('https://test.org/'+path,{method:'POST',headers:{Origin:env.SITE_ORIGIN,Authorization:'Bearer test',Upgrade:'websocket'},body:JSON.stringify(body)}),env);
 return {hub,profile,call,urls,ctx}
}
test('independent directory denies self-grants and revokes tickets immediately',async t=>{
 const {hub,profile,call,urls,ctx}=setup(t);
 assert.equal((await (await call()).json()).code,'PENDING');
 const grant={action:'role',uid:'user1',role:'teacher'};
 assert.equal((await call({action:'diagnostics'})).status,403);
 assert.equal((await call(grant)).status,403);
 assert.equal((await call({role:'admin'},'ws')).status,404);
 const owner={localId:'boss',email:'owner@test.org'};
 Object.assign(profile,owner,{emailVerified:false});assert.equal((await call(grant)).status,403);
 profile.emailVerified=true;assert.equal((await call(grant)).status,200);
 Object.assign(profile,{localId:'user1',email:'member@test.org'});
 const key=(await (await call()).json()).ticket;assert.equal(hub.tickets.get(key).user.role,'teacher');
 profile.disabled=true;assert.equal((await call()).status,403);
 Object.assign(profile,owner,{disabled:false});await call({...grant,role:'blocked'});
 assert.equal(hub.tickets.has(key),false);
 await call({action:'import',users:[{uid:'user1',role:'student',name:'x'}]});
 assert.equal(new Academy(ctx,{}).lookup('user1').role,'blocked');
 assert.ok(urls.every(url=>url.startsWith('https://identitytoolkit.googleapis.com/')))
});
test('existing scheduled participants keep their own roles and transfers are idempotent',async t=>{
 const {hub,ctx}=setup(t);
 const room={id:'s',title:'a',start:Date.now()+5000,end:Date.now()+600000,people:[{uid:'t',role:'teacher',name:'teacher'},{uid:'s',role:'student',name:'student'}],logs:[],ended:0};
 hub.hub.save(room);
 const h=new Academy(ctx,{});
 assert.equal(h.lookup('s').role,'student');assert.equal(h.lookup('t').role,'teacher');
 const cmd={id:'s',uid:'s',action:'approve',price:75};
 assert.equal(h.manage(cmd).status,400);
 h.hub.rooms.get('s').ended=Date.now();
 assert.equal(h.manage(cmd).status,200);assert.equal(h.manage(cmd).status,400);
 const read=()=>h.manage({action:'pull'}).json();
 const jobs=await read();assert.equal(jobs.length,1);assert.deepEqual(await read(),jobs);
 h.manage({action:'ack',ids:[jobs[0].id]});assert.deepEqual(await read(),[])
});
