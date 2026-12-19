import {test} from 'node:test';
import assert from 'node:assert/strict';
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
