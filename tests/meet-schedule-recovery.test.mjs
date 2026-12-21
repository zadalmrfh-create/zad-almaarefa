import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker,{Academy} from '../meet-worker/worker.mjs';
import {Hub} from '../meet-worker/engine.mjs';

const origin='https://academy.example',teacher={uid:'t',role:'teacher',name:'Teacher'},student={uid:'s',role:'student',name:'Student'};
const admin={uid:'a',role:'admin',name:'Admin'};
function fixture(){
 const hub=new Hub(),host=hub.connect(admin,()=>{});
 hub.act(host,{op:'schedule',starts:[Date.now()+600000],title:'Math',minutes:60,price:0,people:[teacher,student]});
 hub.disconnect(host);
 const records=new Map([teacher,student,{uid:'other',role:'student',name:'Other'},{uid:'blocked',role:'blocked',name:'Blocked'}].map(u=>[u.uid,{...u,email:u.uid+'@example.test'}]));
 const academy={hub,tickets:new Map(),lookup:uid=>records.get(uid),sql:{exec:()=>[{n:records.size}]},saveMember:u=>records.set(u.uid,u)};
 const request=(user,query='?schedule=1')=>Academy.prototype.fetch.call(academy,new Request('https://internal/ticket'+query,{method:'POST',body:JSON.stringify(user)}));
 return {academy,request,hub};
}
test('HTTP ticket includes the same schedule that the signed-in user receives by socket',async()=>{
 const {academy,request,hub}=fixture();
 for(const user of [admin,teacher,student,{uid:'other',name:'Other'}]){
  const r=await request(user);assert.equal(r.status,200);
  const {ticket,schedule}=await r.json();assert.ok(ticket);
  const accepted=academy.tickets.get(ticket).user;
  let list;const c=hub.connect(accepted,m=>{list=m});hub.disconnect(c);
  assert.equal(schedule.uid,user.uid);assert.equal(schedule.role,accepted.role);
  assert.deepEqual(schedule.rows,list.rows);assert.deepEqual(schedule.groups,list.groups);
  assert.equal(schedule.rows.length,user.uid==='other'?0:1);
  if(user.uid!=='a')assert.equal('people' in (schedule.rows[0]||{}),false);
 }
 assert.equal(hub.clients.size,0);
});
test('blocked and pending users cannot obtain a schedule and old clients are unchanged',async()=>{
 const {request}=fixture();
 for(const [uid,expected] of [['blocked','BLOCKED'],['new','PENDING']]){
  const r=await request({uid,name:uid});assert.equal(r.status,403);assert.deepEqual(await r.json(),{code:expected});
 }
 const r=await request(student,'');assert.deepEqual(Object.keys(await r.json()),['ticket'])
});
test('public HTTP endpoint forwards the schedule flag only after token verification',async()=>{
 const {academy}=fixture(),oldFetch=globalThis.fetch;
 let identityChecks=0,forwarded=0;
 globalThis.fetch=async(url,cfg)=>{
  assert.equal(new URL(url).hostname,'identitytoolkit.googleapis.com');identityChecks++;
  assert.equal(JSON.parse(cfg.body).idToken,'test-token');
  return Response.json({users:[{localId:student.uid,email:'s@example.test',emailVerified:true}]})
 };
 const env={SITE_ORIGIN:origin,FIREBASE_WEB_KEY:'fake',MEET:{idFromName:()=>'',get:()=>({fetch:(url,init)=>{forwarded++;return Academy.prototype.fetch.call(academy,new Request(url,init))}})}};
 try{
  const req=(authorization,site=origin)=>new Request('https://api.example/ticket?schedule=1',{method:'POST',headers:{Origin:site,Authorization:authorization}});
  assert.equal((await worker.fetch(req('Bearer test-token','https://other.example'),env)).status,403);
  assert.equal((await worker.fetch(req(''),env)).status,403);
  const r=await worker.fetch(req('Bearer test-token'),env);assert.equal(r.status,200);
  assert.equal((await r.json()).schedule.rows.length,1);assert.equal(identityChecks,1);assert.equal(forwarded,1);
 }finally{globalThis.fetch=oldFetch}
});
const platform=readFileSync('dashboard/meet/platform.js','utf8');
const openSource=platform.slice(platform.indexOf('export async function openSocket'),platform.indexOf('export async function directory')).replace('export async','async');
test('client renders authorized schedule before opening the WebSocket and refreshes expired identity once',async()=>{
 const refresh=[],steps=[];
 const auth={authStateReady:async()=>{},currentUser:{uid:'s',getIdToken:async force=>{refresh.push(force);return 'fake'}}};
 const schedule={uid:'s',role:'student',now:Date.now(),rows:[{id:'lesson'}],groups:[],type:'list'};
 let attempts=0;
 const fetch=async url=>{assert.ok(url.endsWith('/ticket?schedule=1'));if(!attempts++)return new Response(null,{status:403});return Response.json({ticket:'fake',schedule})};
 class Socket{constructor(){steps.push('socket')}addEventListener(){}}
 const open=Function('auth','endpoint','fetch','WebSocket','onAuthStateChanged',openSource+';return openSocket')(auth,'https://api.example',fetch,Socket,()=>()=>{});
 await open(()=>{},m=>{assert.deepEqual(m,schedule);steps.push('schedule')});
 assert.deepEqual(steps,['schedule','socket']);assert.deepEqual(refresh,[false,true])
});
test('client does not render data for another user or bypass blocked membership',async()=>{
 const auth={authStateReady:async()=>{},currentUser:{uid:'s',getIdToken:async()=>''}};
 class Socket{addEventListener(){}}
 const open=fetch=>Function('auth','endpoint','fetch','WebSocket','onAuthStateChanged',openSource+';return openSocket')(auth,'https://api.example',fetch,Socket,()=>()=>{});
 await open(async()=>Response.json({ticket:'fake',schedule:{uid:'other',rows:[],groups:[]}}))(()=>{},()=>assert.fail('other account'));
 await assert.rejects(open(async()=>Response.json({code:'BLOCKED'},{status:403}))(()=>{},()=>assert.fail('blocked')),/موقوف/)
});
test('calendar shows a loading or failure state without inventing an empty schedule',()=>{
 const app=readFileSync('dashboard/meet/app.js','utf8');
 const draw=app.slice(app.indexOf(' function drawCalendar(){'),app.indexOf('  const mode=filter.value,visible=',app.indexOf(' function drawCalendar(){')));
 const elements={};
 const $=id=>elements[id]??(elements[id]={querySelector:()=>({}),replaceChildren(...children){this.children=children}});
 const currentCalendar=()=>({days:['2026-12-20','2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26'],rows:[],byDay:[]});
 Function('$','currentCalendar','schedulePending','let calendarDay="2026-12-21",calendarPick="",role,scheduleLoaded=false;const now=Date.now,cairoDay=()=>"2026-12-21",calendarLabel=day=>day;'+draw+'};drawCalendar()')($,currentCalendar,()=>'pending');
 assert.match($('calendarSummary').textContent,/لم يتم تحميل/);
 assert.equal($('calendarExport').disabled,true);
 assert.deepEqual($('calendarDays').children,['pending']);
});
