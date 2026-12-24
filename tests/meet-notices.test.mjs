import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {Academy} from '../meet-worker/worker.mjs';
import worker from '../meet-worker/worker.mjs';
import {dueRooms,nextAlarm,lead} from '../meet-worker/notices.mjs';
import {randomUUID} from 'node:crypto';
function fixture(){
 const db=new DatabaseSync(':memory:'),sent=[],native=[],alarms=[];
 let result={done:true};
 const storage={sql:{exec:(q,...a)=>db.prepare(q).all(...a)},getAlarm:async()=>null,setAlarm:async at=>alarms.push(at)};
 const a=new Academy({storage,waitUntil(){}},{PUSH:{notifyMeet:async(...data)=>{sent.push(data);return result}}});
 const t={uid:'t',name:'T',role:'teacher'},s={uid:'s',name:'S',role:'student'},other={uid:'other',name:'O',role:'student'};
 for(const p of [t,s,other])a.saveMember(p);
 function schedule(start){const c=a.hub.connect({uid:'admin',name:'A',role:'admin'},()=>{});a.hub.act(c,{op:'schedule',title:'math',minutes:30,starts:[start],people:[t,s]});return [...a.hub.rooms.values()].find(r=>r.start===start)}
 function listen(p){const key=a.issueNotices(p,randomUUID());a.listeners.set(key,{uid:p.uid,role:p.role,notice:true,sent:new Set(),expires:Date.now()+3600000,ws:{send:x=>native.push([p.uid,JSON.parse(x)]),close(){}}});return key}
 return {a,t,s,other,sent,native,alarms,schedule,listen,storage,setResult:r=>result=r};
}
test('only assigned active teacher and student receive due server notifications without an admin session',async()=>{
 const f=fixture(),now=Date.now(),r=f.schedule(now+360000);
 f.listen(f.t);f.listen(f.s);f.listen(f.other);
 for(const c of [...f.a.hub.clients])f.a.hub.disconnect(c);
 assert.equal(f.a.hub.clients.size,0);
 await f.a.deliverNotices(now);
 assert.deepEqual(f.sent.map(x=>x[0]),['t','s']);
 assert.deepEqual(f.native.map(x=>x[0]),['t','s']);
 assert.ok(f.native.every(x=>x[1].id===r.id&&x[1].kind==='reminder'));
 await f.a.deliverNotices(now+1000);assert.equal(f.sent.length,2);assert.equal(f.native.length,2);
 // A reconnect after the reminder is due receives the same key; device dedupes it.
 const key=f.listen(f.s);f.a.notifyNative(r,key,now+2000);assert.equal(f.native.length,3);
});
test('future alarms, no early spam, cancellation, suspended accounts, and bounded retry',async()=>{
 const f=fixture(),now=Date.now(),r=f.schedule(now+lead+60000);
 assert.equal(dueRooms([r],now).length,0);assert.equal(nextAlarm([r],now),r.start-lead);
 f.listen(f.t);f.listen(f.s);await f.a.deliverNotices(now);assert.equal(f.sent.length,0);
 const later=r.start-lead+1000;f.a.saveMember({...f.s,role:'blocked'});f.setResult({done:false});
 await f.a.deliverNotices(later);assert.deepEqual(f.sent.map(x=>x[0]),['t']);
 f.setResult({done:true});await f.a.deliverNotices(later+1000);assert.equal(f.sent.length,2);await f.a.deliverNotices(later+2000);assert.equal(f.sent.length,2);
 r.ended=later;r.calendarHidden=true;await f.a.deliverNotices(later+3000);assert.equal(f.sent.length,2);
});
test('notification keys are role checked, device renewal revokes old token, cron runs off private binding',async()=>{
 const f=fixture(),device=randomUUID(),a=f.a;
 assert.equal(a.issueNotices({uid:'t',role:'student'},device),undefined);
 const old=a.issueNotices(f.t,device),next=a.issueNotices(f.t,device);
 assert.notEqual(old,next);assert.equal((await a.callStream(new Request('https://internal/calls',{headers:{Authorization:'Bearer '+old}}))).status,403);
 f.a.saveMember({...f.t,role:'blocked'});assert.equal((await a.callStream(new Request('https://internal/calls',{headers:{Authorization:'Bearer '+next}}))).status,403);
 let request;await worker.scheduled({}, {MEET:{idFromName:x=>x,get:()=>({fetch:(url,o)=>{request=[url,o];return Promise.resolve(new Response())}})}},{waitUntil:p=>p});
 assert.deepEqual(request,['https://internal/notice-tick',{method:'POST'}]);
 const denied=await worker.fetch(new Request('https://example.com/notice-tick',{method:'POST',headers:{Origin:'https://site.com'}}),{SITE_ORIGIN:'https://site.com',MEET:{idFromName:x=>x,get:()=>({})}});assert.equal(denied.status,404);
});
test('admin instant session immediately notifies the assigned devices, even before teacher arrival or alarm',async()=>{
 const f=fixture(),a=f.a;
 f.listen(f.t);f.listen(f.s);f.listen(f.other);
 const admin=a.hub.connect({uid:'admin',role:'admin',name:'A'},()=>{});
 a.hub.act(admin,{op:'schedule',instant:true,people:[f.t,f.s],title:'رياضيات',minutes:45});
 const r=[...a.hub.rooms.values()][0];
 assert.equal(r.started,0);
 const calls=f.native.filter(([,m])=>m.seconds>0);
 assert.deepEqual(calls.map(([uid])=>uid),['t','s']);
 assert.equal(calls[0][1].id,r.id);assert.ok(calls[0][1].seconds<=45);
 const reminders=f.native.filter(([,m])=>m.kind==='reminder');
 assert.deepEqual(reminders.map(([uid])=>uid),['t','s']);
 for(const [,m] of reminders){
  assert.equal(m.kind,'reminder');assert.equal(m.id,r.id);
  assert.equal(m.title,'رياضيات');assert.ok(m.start<=m.now&&m.until>m.now)
 }
 a.ring(r);
 await a.deliverNotices();await a.alarm();
 assert.equal(f.native.length,4);assert.equal(f.sent.length,2);
 const legacy=[];
 a.listeners.set('legacy',{uid:'s',expires:Date.now()+60000,ws:{send:data=>legacy.push(JSON.parse(data))}});
 a.ring(r,'legacy');assert.equal(legacy.length,1);
 r.start-=46000;r.started=Date.now();
 a.listeners.get('legacy').lastRing=null;
 a.ring(r,'legacy');assert.equal(legacy.length,1)
});
test('test call reaches only the signed-in device and reports its own result',()=>{
 const f=fixture(),a=f.a,device=randomUUID(),responses=[],messages=[];
 const key=a.issueNotices(f.s,device),s={...f.s,ws:{send:x=>messages.push(JSON.parse(x))}};
 a.listeners.set(key,s);
 const send=m=>responses.push(m.status);
 a.testRing({...f.t,send},device);assert.deepEqual(responses,['offline']);assert.equal(messages.length,0);
 a.testRing({...f.s,send},device);assert.equal(messages[0].kind,'probe');
 assert.equal(a.acceptReceipt(s,'bad'),false);
 a.acceptReceipt(s,JSON.stringify({id:messages[0].id,status:'posted'}));
 a.testRing({...f.s,send},device);assert.deepEqual(responses,['offline','posted','busy']);
 assert.equal(a.hub.rooms.size,0)
});
test('only the initiating admin sees device status and only after a matching receipt',()=>{
 const f=fixture(),a=f.a,events=[],other=[];
 const key=f.listen(f.s);
 const c=a.hub.connect({uid:'admin',role:'admin',name:'A'},m=>events.push(m));
 a.hub.connect({uid:'admin2',role:'admin',name:'B'},m=>other.push(m));
 a.hub.act(c,{op:'schedule',instant:true,people:[f.t,f.s],title:'math',minutes:45});
 const r=[...a.hub.rooms.values()][0];a.hub.act(c,{op:'ringStatus',id:r.id});
 assert.throws(()=>a.hub.act(a.hub.connect(f.s,()=>{}),{op:'ringStatus',id:r.id}));
 assert.deepEqual(events.at(-1).rows.map(p=>p.status),['offline','sent']);
 a.acceptReceipt(a.listeners.get(key),JSON.stringify({id:r.id,status:'blocked'}));
 assert.deepEqual(events.at(-1).rows.map(p=>p.status),['offline','blocked']);
 assert.ok(!other.some(m=>m.type==='ringStatus'))
});
test('lost ring is retried within the same window, with no duplicate after receipt, join, end or expiry',async()=>{
 const f=fixture(),a=f.a,key=f.listen(f.s),teacher=f.listen(f.t);
 const c=a.hub.connect({uid:'admin',role:'admin',name:'A'},()=>{});
 const views=[],outsider=[];
 const student=a.hub.connect(f.s,m=>views.push(m));a.hub.connect(f.other,m=>outsider.push(m));
 a.hub.act(c,{op:'schedule',instant:true,people:[f.t,f.s],title:'math',minutes:45});
 const r=[...a.hub.rooms.values()][0];
 assert.equal(views.at(-1).rows[0].inviteUntil,r.start+45000);
 assert.equal(outsider.at(-1).rows.length,0);
 const calls=()=>f.native.filter(([,m])=>m.seconds);
 a.acceptReceipt(a.listeners.get(teacher),JSON.stringify({id:r.id,status:'posted'}));
 await a.planAlarm(true);assert.equal(f.alarms.at(-1),r.start+4500);
 await a.deliverNotices(r.start+5000);assert.deepEqual(calls().map(([u])=>u),['s','t','s']);
 assert.equal(calls().at(-1)[1].seconds,40);
 a.acceptReceipt(a.listeners.get(key),JSON.stringify({id:r.id,status:'failed'}));
 await a.deliverNotices(r.start+12500);assert.equal(calls().length,4);
 a.acceptReceipt(a.listeners.get(key),JSON.stringify({id:r.id,status:'posted'}));
 await a.deliverNotices(r.start+25000);assert.equal(calls().length,4);
 a.listeners.get(key).receipt=null;
 a.hub.act(student,{op:'join',id:r.id,consent:true});
 await a.deliverNotices(r.start+37000);assert.equal(calls().length,4);
 a.hub.disconnect(student);
 await a.deliverNotices(r.start+46000);assert.equal(calls().length,4);
 r.ended=Date.now();a.ring(r,null,r.start+38000);assert.equal(calls().length,4);
});
test('admin directory distinguishes disconnected and unregistered phones without exporting connection state',async()=>{
 const f=fixture(),a=f.a;
 f.listen(f.t);a.issueNotices(f.s,randomUUID());
 const people=await a.manage({action:'list'}).json();
 assert.deepEqual(Object.fromEntries(people.map(p=>[p.uid,p.phoneStatus])),{t:'connected',s:'offline',other:'disabled'});
 const sync=await a.manage({action:'list',platformSync:true}).json();
 assert.ok(sync.members.every(p=>!('phoneStatus' in p)))
});
test('offline native phone can still get a browser push and the admin sees acceptance separately',async()=>{
 const f=fixture(),a=f.a,events=[];
 f.setResult({done:true,sent:1});
 const admin=a.hub.connect({uid:'admin',role:'admin',name:'A'},m=>events.push(m));
 a.hub.act(admin,{op:'schedule',instant:true,people:[f.t,f.s],title:'math',minutes:45});
 const r=[...a.hub.rooms.values()][0];
 a.hub.act(admin,{op:'ringStatus',id:r.id});
 await a.deliverNotices();
 assert.equal(f.native.length,0);
 assert.deepEqual(f.sent.map(x=>x[0]),['t','s']);
 assert.equal(events.at(-1).rows[1].status,'offline');
 assert.equal(events.at(-1).rows[1].web,'accepted');
 await a.alarm();assert.equal(f.sent.length,2);
 assert.ok(!JSON.stringify(a.hub.rooms.get(r.id)).includes('accepted'))
});
test('authenticated FCM registration and offline invitation wake only eligible devices, once',async()=>{
 const f=fixture(),a=f.a,deliveries=[];
 a.env.PUSH.wakeMeet=async(...args)=>{deliveries.push(args);return 'accepted'};
 const env={SITE_ORIGIN:'https://example.org',MEET:{idFromName:x=>x,get:()=>a}};
 async function register(key,tag,address){
  const body=JSON.stringify({address,tag});
  return (await worker.fetch(new Request('https://example.org/android-device',{method:'POST',body,headers:{Origin:env.SITE_ORIGIN,'Content-Length':String(body.length),Authorization:'Bearer '+key}}),env)).status
 }
 assert.equal(await register(randomUUID()+randomUUID(),randomUUID(),'x'.repeat(80)),403);
 const keys={},events=[];
 for(const u of [f.s,f.t,f.other]){
  const key=keys[u.uid]=a.issueNotices(u,randomUUID());
  assert.equal(await register(key,randomUUID(),'invalid'),400);
  assert.equal(await register(key,randomUUID(),u.uid.repeat(80)),204);
 }
 const admin=a.hub.connect({uid:'admin',role:'admin',name:'A'},m=>events.push(m));
 a.hub.act(admin,{op:'schedule',instant:true,people:[f.t,f.s],title:'math',minutes:45});
 const r=[...a.hub.rooms.values()][0];
 await a.deliverNotices();await a.wakeAndroid(r,Date.now());
 assert.deepEqual(deliveries.map(x=>x[0][0]),['t','s']);
 assert.ok(deliveries.every(([,id,tag,until])=>id===r.id&&tag.length===36&&until===r.start+45000));
 assert.deepEqual((await a.manage({action:'list'}).json()).map(p=>p.phoneStatus),['push','push','push']);
 a.hub.act(admin,{op:'ringStatus',id:r.id});
 async function receipt(key,id,receipt){
  const body=JSON.stringify({id,receipt});
  return (await worker.fetch(new Request('https://example.org/android-device',{method:'POST',body,headers:{Origin:env.SITE_ORIGIN,'Content-Length':String(body.length),Authorization:'Bearer '+key}}),env)).status
 }
 assert.equal(await receipt(keys.other,r.id,'posted'),403);
 assert.equal(await receipt(keys.s,randomUUID(),'posted'),403);
 assert.equal(await receipt(keys.s,r.id,'invalid'),400);
 assert.equal(await receipt(keys.s,r.id,'posted'),204);
 assert.equal(await receipt(keys.s,r.id,'failed'),204);
 assert.equal(await receipt(keys.t,r.id,'silent'),204);
 assert.deepEqual(events.at(-1).rows.map(p=>p.status),['silent','posted']);
 assert.ok(!JSON.stringify(events).includes(keys.s));
 a.androidSent.delete(r);a.saveMember({...f.s,role:'blocked'});r.blocked.push('t');
 await a.wakeAndroid(r,Date.now());assert.equal(deliveries.length,2);
 r.blocked=[];await a.wakeAndroid(r,r.start+45000);assert.equal(deliveries.length,2);
});
test('web push schedules start independently from advance reminders and suppresses repeats',async()=>{
 const f=fixture(),now=Date.now(),r=f.schedule(now+35000);
 assert.equal(nextAlarm([r],now),r.start);
 await f.a.deliverNotices(now);await f.a.deliverNotices(r.start);await f.a.deliverNotices(r.start+100);
 assert.deepEqual(f.sent.map(x=>[x[0],x[6]]),[['t','reminder'],['s','reminder'],['t','start'],['s','start']])
});
