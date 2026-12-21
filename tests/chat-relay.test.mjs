import test from 'node:test';
import assert from 'node:assert/strict';
import {allowChat,relayChat} from '../server/chat-relay.js';
const pages='https://zadalmrfh-create.github.io',base='https://zad-chat.maleksameh121.workers.dev',relay='https://zad-almaarefa.vercel.app/api/meet-messages';
const user={getIdToken:async()=>'test.token.value'};
function req(){return {method:'POST',headers:{origin:pages,authorization:'Bearer test.token.value',cookie:'omit-me'},params:{op:'sync'},is:()=>true,body:{}}}
function res(){return {headers:{},set(k,v){this.headers[k]=v},status(n){this.n=n;return this},type(){return this},json(v){this.value=v},send(v){this.value=v},end(){}}}
test('Chat relay only accepts approved origin, operations and bearer POSTs',()=>{
 for(const change of [{headers:{origin:pages+'.invalid'}},{params:{op:'admin'}},{method:'GET'},{headers:{origin:pages}}]){
  const r=res();allowChat({...req(),...change},r,()=>assert.fail());assert.ok(r.n>=400)
 }
 const r=res();allowChat({...req(),method:'OPTIONS'},r,()=>assert.fail());assert.equal(r.n,204);assert.equal(r.headers['Access-Control-Allow-Origin'],pages)
});
test('Chat passes identity to the existing service, preserves permission errors and never forwards cookies',async()=>{
 const a=req(),b=res();let ok=false;allowChat(a,b,()=>{ok=true});assert.ok(ok);
 let sent;await relayChat(a,b,async(url,options)=>{sent={url,options};return Response.json({error:'THREAD_DENIED'},{status:403})});
 assert.equal(sent.url,base+'/sync');assert.equal(sent.options.headers.Authorization,a.headers.authorization);
 assert.equal(sent.options.headers.Origin,pages);assert.equal(sent.options.headers.cookie,undefined);
 assert.equal(sent.options.redirect,'error');assert.equal(b.n,403);assert.match(b.headers['Cache-Control'],/no-store/)
});
async function client(t){
 const old=Object.getOwnPropertyDescriptor(globalThis,'location');
 Object.defineProperty(globalThis,'location',{configurable:true,value:{origin:pages}});
 t.after(()=>{if(old)Object.defineProperty(globalThis,'location',old);else delete globalThis.location});
 return (await import('../dashboard/meet/chat-transport.mjs?case='+encodeURIComponent(t.name))).chatRequest
}
test('GitHub Meet recovers sync and contacts when direct network fails',async t=>{
 const send=await client(t),urls=[];
 const fetcher=async url=>{urls.push(url);if(url.startsWith(base))throw TypeError();return Response.json({ok:true,threads:[]})};
 for(const op of ['/sync','/contacts'])await send(base,op,{},user,()=>true,{fetcher});
 assert.deepEqual(urls,[base+'/sync',relay+'/sync',relay+'/contacts'])
});
test('Chat never automatically repeats an unacknowledged send',async t=>{
 const send=await client(t);let count=0;
 await assert.rejects(send(base,'/send',{},user,()=>true,{fetcher:async()=>{count++;throw TypeError()}}),/CHAT_NETWORK/);
 assert.equal(count,1)
});
test('Chat does not fail over on permissions or a changed user',async t=>{
 const send=await client(t);let count=0,current=true;
 await assert.rejects(send(base,'/sync',{},user,()=>true,{fetcher:async()=>{count++;return Response.json({error:'THREAD_DENIED'},{status:403})}}),/THREAD_DENIED/);
 await assert.rejects(send(base,'/sync',{},user,()=>current,{fetcher:async()=>{count++;current=false;throw TypeError()}}),/STALE_SESSION/);
 assert.equal(count,2)
});
