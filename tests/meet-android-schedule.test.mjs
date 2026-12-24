import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
const dir=process.env.MEET_APK_DIR||'dashboard/meet';
for(const channel of [7,8,10]){
 const manifest=JSON.parse(readFileSync(dir+'/android-plus'+channel+'.json','utf8'));
 const path=dir+'/Zad-Meet-Plus'+channel+'-'+manifest.version+'.apk';
 const asset=name=>execFileSync('unzip',['-p',path,'assets/'+name],{encoding:'utf8',maxBuffer:2**22});
 test('Android '+channel+' signed release feed matches the actual APK',()=>{
  assert.ok(manifest.versionCode>=53);
  assert.equal(manifest.mandatory,true);
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'),manifest.sha256);
 });
 test('Android '+channel+' receives the schedule before opening a socket, checks the account and preserves it on outage',async()=>{
  const platform=asset('platform.js'),app=asset('app.js');
  const openSource=platform.slice(platform.indexOf('export async function openSocket'),platform.indexOf('export async function directory')).replace('export async','async');
  const readSource=app.slice(app.indexOf('function validSchedule(m){'),app.indexOf('function schedulePending(){'));
  const retrySource=app.slice(app.indexOf('function retry(){'),app.indexOf('function resume(){'));
  const lostSource=app.slice(app.indexOf('function lost(ws,code){'),app.indexOf('function retry(){'));
  let renders=0,retries=[],notes=[],els={};
  const now=Date.now();
  const c=vm.createContext({uid:undefined,role:undefined,rows:[],groups:[],offset:0,scheduleLoaded:false,authenticated:false,stopped:false,locked:false,slowRetry:false,attempts:0,active:'',socket:null,retryTimer:0,connecting:false,checkedAccount:'',callsPending:false,noticeTimeout:0,transmitting:false,joining:false,resumeRoom:null,self:null,ping:0,timer:0,
    $:id=>els[id]??={hidden:true},render:()=>renders++,exit(){},clearTimeout(){},clearInterval(){},note:s=>notes.push(s),setTimeout:(fn,ms)=>{retries.push({fn,ms});return retries.length},start(){},navigator:{onLine:true},document:{hidden:false},show(){},failWork(){},fault(){}});
  vm.runInContext(readSource+lostSource+retrySource,c);
  const schedule={type:'list',uid:'student',role:'student',rows:[{id:'assigned-lesson',start:now+600000}],groups:[],now};
  const auth={authStateReady:async()=>{},currentUser:{uid:'student',getIdToken:async()=>'test-token'}};
  let steps=[];
  class Socket{constructor(){steps.push('socket');throw Error('socket blocked')}}
  const open=(payload,status=200)=>Function('auth','endpoint','fetch','WebSocket','onAuthStateChanged',openSource+';return openSocket')(auth,'https://api.example',async(url,opts)=>{
    assert.ok(url.endsWith('/ticket?schedule=1'));assert.equal(opts.headers.Authorization,'Bearer test-token');
    return Response.json(payload,{status})
  },Socket,()=>()=>{});
  const read=m=>{steps.push('schedule');c.readSchedule(m)};
  await assert.rejects(open({ticket:'test',schedule})(()=>{},read),/socket blocked/);
  assert.deepEqual(steps,['schedule','socket']);assert.equal(c.rows[0].id,'assigned-lesson');assert.equal(renders,1);assert.equal(c.authenticated,false);
  c.attempts=9;c.retry();assert.equal(retries.at(-1).ms,60000);assert.equal(c.rows.length,1);assert.equal(c.scheduleLoaded,true);
  steps=[];await assert.rejects(open({ticket:'test',schedule:{...schedule,uid:'other'}})(()=>{},read),/socket blocked/);
  assert.deepEqual(steps,['socket']);assert.equal(c.uid,'student');
  await assert.rejects(open({code:'BLOCKED'},403)(()=>{},()=>assert.fail('blocked account received schedule')),/موقوف/);
  c.socket={close(){}};c.lost(c.socket,1008);assert.equal(c.rows.length,0);assert.equal(c.scheduleLoaded,false);assert.equal(c.locked,true);
 });
 test('Android '+channel+' does not report zero lessons before data or enter a notification before socket authentication',()=>{
  const app=asset('app.js');
  const draw=app.slice(app.indexOf(' function drawCalendar(){'),app.indexOf('  const mode=filter.value,visible=',app.indexOf(' function drawCalendar(){')));
  const elements={},$=id=>elements[id]??={querySelector:()=>({}),replaceChildren(...children){this.children=children}};
  Function('$','currentCalendar','schedulePending','let calendarDay="2026-12-21",calendarPick="",role,scheduleLoaded=false;const now=Date.now,cairoDay=()=>"2026-12-21",calendarLabel=day=>day;'+draw+'};drawCalendar()')($,()=>({days:['2026-12-20','2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26'],rows:[],byDay:[]}),()=>'pending');
  assert.match($('calendarSummary').textContent,/لم يتم تحميل/);assert.equal($('calendarExport').disabled,true);assert.deepEqual($('calendarDays').children,['pending']);
  const deep=app.slice(app.indexOf('window.zadLesson=()=>{'),app.indexOf('let inviteTimer,',app.indexOf('window.zadLesson=()=>{')));
  const window={Zad:{takeLesson(){assert.fail('deep link consumed without authentication')}}};
  Function('window','let authenticated=false,uid="student",socket={readyState:1};'+deep+';window.zadLesson()')(window);
 });
}
