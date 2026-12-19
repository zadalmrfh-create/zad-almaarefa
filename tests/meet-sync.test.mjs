import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import worker from '../meet-worker/worker.mjs';
test('Meet mirrors only fresh grants and checks identity on every ticket',async t=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const account={private_key:privateKey.export({format:'pem',type:'pkcs8'}),project_id:'zad-meet-6018a',client_email:'zad-meet-worker@zad-meet-6018a.iam.gserviceaccount.com'};
 let doc,issued,quota=false,disabled=false,verified=false,role='teacher',status='active',reads=0;
 const env={MEET_SERVICE_ACCOUNT:JSON.stringify(account),SITE_ORIGIN:'https://example.org',FIREBASE_WEB_KEY:'test',ADMIN_EMAIL:'owner@example.org',MEET:{idFromName:()=>1,get:()=>({fetch:async(_,o)=>{issued=JSON.parse(o.body);return Response.json({ticket:'test'})}})}};
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(url.includes('identitytoolkit.'))return Response.json({users:[{localId:'abc',disabled,emailVerified:verified,email:env.ADMIN_EMAIL}]});
  if(url.includes('oauth2.'))return Response.json({access_token:'service',expires_in:3600});
  if(url.includes('/zad-meet-6018a/')){
   assert.equal(o.headers.Authorization,'Bearer service');
   if(o.method==='PATCH')doc=JSON.parse(o.body);
   return doc?Response.json(doc):new Response(null,{status:404})
  }
  reads++;
  assert.equal(o.headers.Authorization,'Bearer dummy');
  if(quota)return new Response(null,{status:429});
  if(url.includes('/admins/'))return new Response(null,{status:404});
  return Response.json({fields:{role:{stringValue:role},status:{stringValue:status}}})
 });
 const ticket=async()=> (await worker.fetch(new Request('https://example.org/ticket',{method:'POST',headers:{Origin:env.SITE_ORIGIN,Authorization:'Bearer dummy'}}),env)).status;
 assert.equal(await ticket(),200);assert.equal(issued.role,'teacher');assert.ok(doc);
 quota=true;assert.equal(await ticket(),200);assert.equal(reads,2);
 doc.fields.role.stringValue='student';assert.equal(await ticket(),503);doc.fields.role.stringValue='teacher';
 disabled=true;assert.equal(await ticket(),403);disabled=false;
 doc.fields.checked.integerValue=String(Date.now()-121000);assert.equal(await ticket(),503);
 doc.fields.checked.integerValue=String(Date.now());doc.fields.role.stringValue='admin';assert.equal(await ticket(),503);
 verified=true;assert.equal(await ticket(),200);assert.equal(issued.role,'admin');
 verified=false;quota=false;role='student';assert.equal(await ticket(),200);assert.equal(issued.role,'student');
 doc=undefined;status='pending';assert.equal(await ticket(),403);
 env.MEET_SERVICE_ACCOUNT='bad';status='active';assert.equal(await ticket(),200)
});
test('admin read throttling preserves only a verified active profile',async t=>{
 let role='student',status='active',issued;
 const env={SITE_ORIGIN:'https://example.org',FIREBASE_WEB_KEY:'demo',MEET:{idFromName:()=>0,get:()=>({fetch:async(_,o)=>{issued=JSON.parse(o.body);return Response.json({ticket:'test'})}})}};
 t.mock.method(globalThis,'fetch',async url=>{
  if(url.includes('identitytoolkit.'))return Response.json({users:[{localId:'abc'}]});
  if(url.includes('/admins/'))return new Response(null,{status:429});
  return Response.json({fields:{role:{stringValue:role},status:{stringValue:status}}})
 });
 const ticket=()=>worker.fetch(new Request('https://example.org/ticket',{method:'POST',headers:{Origin:env.SITE_ORIGIN,Authorization:'Bearer dummy'}}),env);
 for(role of ['student','teacher']){assert.equal((await ticket()).status,200);assert.equal(issued.role,role)}
 status='pending';const res=await ticket();assert.equal(res.status,503);assert.equal((await res.json()).code,'ADMIN_LIMIT')
});
test('ticket retries once for temporary errors and never repeats denials',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync('dashboard/meet/platform.js','utf8').split('export async function openSocket')[1].split('export async function directory')[0];
 let codes=[],calls=0,reason='PROFILE_TEMP';
 const open=Function('auth','endpoint','fetch','setTimeout','WebSocket','onAuthStateChanged','return async function openSocket'+source)(
  {authStateReady:async()=>{},currentUser:{uid:'abc',getIdToken:async()=>'dummy'}},'https://example.org',async()=>{calls++;return Response.json({code:reason,ticket:'ok'},{status:codes.shift()})},fn=>fn(),class{addEventListener(){}},()=>()=>{});
 codes=[503,200];await open();assert.equal(calls,2);
 calls=0;codes=[503,503];await assert.rejects(open(),/بيانات الحساب/);assert.equal(calls,2);
 reason='PROFILE_LIMIT';calls=0;codes=[503];await assert.rejects(open(),/429/);assert.equal(calls,1);
 for(const code of [403,429]){calls=0;codes=[code];await assert.rejects(open());assert.equal(calls,1)}
});
