import test from 'node:test';
import assert from 'node:assert/strict';
import {chatRequest} from '../dashboard/meet/chat-transport.mjs';
const user={getIdToken:async refresh=>refresh?'fresh':'old'};
const good=(x={})=>new Response(JSON.stringify({ok:true,...x}),{status:200});
test('web chat refreshes expired auth once and diagnoses malformed/network responses',async()=>{
 let n=0;const request=(fetcher)=>chatRequest('https://chat.invalid','/sync',{},user,()=>true,{bridge:null,fetcher});
 const r=await request(async(url,req)=>{
  assert.equal(url,'https://chat.invalid/sync');
  if(++n===1){assert.equal(req.headers.Authorization,'Bearer old');return new Response('{"error":"LOGIN_REQUIRED"}',{status:401})}
  assert.equal(req.headers.Authorization,'Bearer fresh');return good({threads:[]})
 });
 assert.deepEqual(r.threads,[]);assert.equal(n,2);
 await assert.rejects(request(async()=>new Response('<html>unavailable</html>',{status:503})),/CHAT_UNAVAILABLE/);
 await assert.rejects(request(async()=>{throw TypeError('failed')}),/CHAT_NETWORK/);
 await assert.rejects(request(async()=>new Response('{"error":"ACCOUNT_NOT_ACTIVE"}',{status:403})),/ACCOUNT_NOT_ACTIVE/);
 await assert.rejects(chatRequest('https://chat.invalid','/unapproved',{},user,()=>true,{bridge:null,fetcher:()=>{throw Error('should not request')}}),/STALE_SESSION/)
});
test('native transport forwards only the chat route and current token, refreshes 401, joins chunks and fails closed on account change',async()=>{
 let n=0;
 const bridge={chatRequest(id,path,token,body){
  assert.equal(path,'/sync');assert.equal(body,'{}');
  if(++n===1){assert.equal(token,'old');queueMicrotask(()=>globalThis.zadChatResponse(id,401,0,1,'{"error":"LOGIN_REQUIRED"}'))}
  else {assert.equal(token,'fresh');queueMicrotask(()=>{globalThis.zadChatResponse(id,200,0,2,'{"ok":true,');globalThis.zadChatResponse(id,200,1,2,'"threads":[]}')})}
  return true
 }};
 const result=await chatRequest('https://chat.invalid','/sync',{},user,()=>true,{bridge,fetcher:()=>{throw Error('web path used')}});assert.deepEqual(result.threads,[]);assert.equal(n,2);
 let current=true;const stale={chatRequest(id){queueMicrotask(()=>{current=false;globalThis.zadChatResponse(id,200,0,1,'{"ok":true}')});return true}};
 await assert.rejects(chatRequest('https://chat.invalid','/sync',{},user,()=>current,{bridge:stale}),/STALE_SESSION/);
 const network={chatRequest(id){queueMicrotask(()=>globalThis.zadChatResponse(id,0,0,1,'{"error":"CHAT_NETWORK"}'));return true}};
 await assert.rejects(chatRequest('https://chat.invalid','/sync',{},user,()=>true,{bridge:network}),/CHAT_NETWORK/)
});
test('large JSON attachment traverses the native bridge in bounded chunks, keeping Unicode intact',async()=>{
 const data={text:'x'.repeat(23990)+'🙂'+'ت'.repeat(70000),file:{data:'x'.repeat(53000)}};
 let chunks=[],expected=0;
 const bridge={chatRequest(){throw Error("large payload must be chunked")},chatBegin(id,path,token,count){assert.equal(path,'/send');expected=count;return true},chatPart(id,part,chunk){
  assert.equal(part,chunks.length);assert(chunk.length<=24000);assert(!/[\uD800-\uDBFF]$/.test(chunk));chunks.push(chunk);
  if(chunks.length===expected)queueMicrotask(()=>globalThis.zadChatResponse(id,200,0,1,'{"ok":true,"id":9}'));
  return true
 }};
 const r=await chatRequest('https://chat.invalid','/send',data,user,()=>true,{bridge});
 assert.equal(r.id,9);assert.deepEqual(JSON.parse(chunks.join('')),data)
});
