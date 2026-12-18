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
test('derive role from account and database; reject disabled or pending users',async t=>{
 let state='active',disabled=false,issued;
 t.mock.method(globalThis,'fetch',async url=>{
  if(url.includes('identitytoolkit.'))return Response.json({users:[{localId:'user1',disabled}]});
  if(url.includes('/admins/'))return new Response(null,{status:404});
  return Response.json({fields:{role:{stringValue:'teacher'},status:{stringValue:state}}})
 });
 const env={SITE_ORIGIN:'https://example.org',FIREBASE_WEB_KEY:'demo',MEET:{idFromName:()=>0,get:()=>({fetch:async(url,opts)=>{issued=JSON.parse(opts.body);return Response.json({ticket:'test'})}})}};
 const ticket=()=>worker.fetch(new Request('https://localhost/ticket',{method:'POST',headers:{Origin:env.SITE_ORIGIN,Authorization:'Bearer dummy'},body:'{"role":"admin"}'}),env);
 assert.equal((await ticket()).status,200);assert.equal(issued.role,'teacher');state='pending';assert.equal((await ticket()).status,403);disabled=true;state='active';assert.equal((await ticket()).status,403)
});
