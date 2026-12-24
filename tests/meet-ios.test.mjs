import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {initApple,registerApple,wakeApple} from '../meet-worker/ios-calls.mjs';
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const env={APNS_TEAM_ID:'mock',APNS_KEY_ID:'mock',APNS_PRIVATE_KEY:Buffer.from(await crypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64')};
function setup(){
 const db=new DatabaseSync(':memory:'),sent=[],people=['teacher','student','student'].map((role,i)=>({uid:String(i),role}));
 const a={sql:{exec:(q,...args)=>db.prepare(q).all(...args)},env,lookup:uid=>people[+uid],hub:{peers:()=>[]}};
 initApple(a.sql);
 const devices=people.map(({uid})=>({uid,token:uid.repeat(64),binding:crypto.randomUUID(),sandbox:uid==='0'}));
 for(const d of devices)assert.equal(registerApple(a,d).status,200);
 const r={people:people.slice(0,2),id:crypto.randomUUID(),instant:true,start:Date.now()-50,end:Date.now()+100000};
 const run=()=>wakeApple(a,r,Date.now(),async(url,opts)=>{sent.push({url,...opts});return new Response(null,{status:200})});
 return {a,r,sent,devices,run}
}
test('real instant invites target only assigned teacher and student once, with a signed Apple request',async()=>{
 const {sent,run,r}=setup();
 await Promise.all([run(),run()]);
 assert.equal(sent.length,2);
 assert.match(sent[0].url,/api\.sandbox\.push\.apple\.com/);
 assert.match(sent[1].url,/api\.push\.apple\.com/);
 for(const {headers,body} of sent){
  assert.equal(headers['apns-expiration'],'0');
  assert.equal(headers['apns-push-type'],'voip');
  assert.equal(JSON.parse(body).room,r.id);
  const [h,b,s]=headers.authorization.slice(7).split('.');
  assert.ok(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pair.publicKey,Buffer.from(s,'base64url'),Buffer.from(h+'.'+b)))
 }
});
test('no ring on reminders, cancelled, stale or hidden events, or for blocked attendees',async()=>{
 const {r,sent,run}=setup();
 r.instant=false;await run();
 r.started=Date.now()-50000;await run();
 r.started=Date.now();r.ended=true;await run();
 r.ended=false;r.calendarHidden=true;await run();
 r.calendarHidden=false;r.blocked=['1'];await run();
 assert.equal(sent.length,0);
 r.blocked=[];await run();assert.equal(sent.length,1);assert.ok(sent[0].url.endsWith('1'.repeat(64)))
});
test('logout, reassigned token, wrong role, missing Apple secrets and existing peers',async()=>{
 const {a,devices,run,sent}=setup();
 assert.equal(registerApple({...a,env:{}},devices[0]).status,503);
 assert.equal(registerApple(a,{...devices[0],uid:'9'}).status,403);
 registerApple(a,{...devices[0],remove:true});
 registerApple(a,{...devices[1],uid:'2',binding:crypto.randomUUID()});
 await run();assert.equal(sent.length,0);
 registerApple(a,devices[1]);a.hub.peers=()=>[{uid:'1'}];await run();assert.equal(sent.length,0)
});
