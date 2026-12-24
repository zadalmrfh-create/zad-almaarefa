import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../dashboard/meet/app.js',import.meta.url),'utf8');
const recovery=source.slice(source.indexOf('let authenticated=false,stopped='),source.lastIndexOf('\nstart()'));
function setup(){
 let time=0,seq=0;
 const timers=new Map(),events=[],sockets=[],media=[],calls=[],elements={};
 const clock=(fn,ms)=>{timers.set(++seq,{fn,ms});return seq};
 const make=()=>{
  const s={readyState:1,sent:[],close(){this.readyState=3},send(raw){this.sent.push(JSON.parse(raw))},
   list(id='s'){this.onmessage({data:JSON.stringify({type:'list',role:'student',uid:id,rows:[]})})}};
  sockets.push(s);return s
 };
 const c=vm.createContext({document:{hidden:false,addEventListener(){}},navigator:{onLine:true},window:{addEventListener(){}},
  performance:{now:()=>time},setTimeout:clock,setInterval:clock,clearTimeout:id=>timers.delete(id),clearInterval:id=>timers.delete(id),
  openSocket:async()=>make(),reportMeetEvent:(...args)=>events.push(args),$:(id)=>elements[id]??={hidden:true},
  socket:null,uid:'s',role:'student',active:'',self:null,ping:null,timer:null,transmitting:false,fileTransfer:null,
  rows:[],past:true,recording:false,closeTime:0,flushErrors(){},failWork(){},fault(){},exit(){},render(){},tick(){},note(){},
  av:{close(){media.push('close')}},view(){},joinOptions:()=>({}),send:op=>calls.push(op),now:()=>time,
  received(e){if(JSON.parse(e.data).type==='list')vm.runInContext('authenticated=true;attempts=0',c)}
 });
 vm.runInContext(recovery,c);
 const run=code=>vm.runInContext(code,c);
 function connect(){const ws=make();c.attach(ws);ws.list();return ws}
 return {c,events,sockets,media,calls,timers,run,connect,at:t=>time=t,inspect:()=>c.inspectConnection(c.socket)}
}
test('healthy connection survives ten minutes and suspended tab wakes before expiry',()=>{
 const h=setup(),ws=h.connect();
 for(let t=8000;t<=600000;t+=8000){
  h.at(t);h.timers.get(h.c.ping).fn();ws.onmessage({data:'{"type":"pong"}'});h.inspect();
 }
 h.at(680000);h.c.wakeConnection();h.inspect();assert.equal(ws.sent.at(-1).op,'ping');
 ws.list();h.at(687500);h.inspect();assert.equal(h.c.socket,ws);assert.equal(h.sockets.length,1)
});
test('a silent peer gets a final probe and one retry; stale close is ignored',()=>{
 const h=setup(),ws=h.connect();
 h.at(26000);h.inspect();assert.equal(ws.sent.length,1);assert.equal(h.c.socket,ws);
 h.at(33000);h.inspect();assert.equal(h.c.socket,null);assert.equal(h.events.at(-1)[0],'heartbeat');
 assert.equal(h.timers.size,1);assert.equal([...h.timers.values()][0].ms,200);
 const next=h.connect();ws.onclose({code:1006});assert.equal(h.c.socket,next)
});
test('repeated 180s closures use a validated standby only in the lobby',async()=>{
 const h=setup();
 for(const t of [180000,360000]){const ws=h.connect();h.at(t);ws.onclose({code:1006})}
 const third=h.connect();h.at(525000);third.list();h.inspect();await new Promise(resolve=>setImmediate(resolve));
 const standby=h.sockets.at(-1);assert.notEqual(standby,third);standby.list();
 h.at(539000);standby.list();h.at(540000);third.onclose({code:1006});
 assert.equal(h.c.socket,standby);assert.equal(h.run('authenticated'),true);
 assert.equal(h.media.length,0);assert.equal(h.events.at(-1)[0],'standby');assert.equal(h.calls.length,0);
});
test('a different account or refusal never transfers to the standby',async()=>{
 for(const denied of [true,false]){
  const h=setup(),ws=h.connect();
  await h.c.prepareBackup(ws);const backup=h.sockets.at(-1);backup.list(denied?'s':'other');
  ws.onclose({code:denied?1008:1006});assert.equal(h.c.socket,null);assert.equal(backup.readyState,3);
  if(denied){h.c.wakeConnection();assert.equal(h.timers.size,0);assert.equal(h.sockets.length,2)}
 }
});
test('live call recovers once and checks room validity before rejoin',()=>{
 const h=setup(),ws=h.connect();h.c.active='lesson';h.c.self={};h.c.rows=[{id:'lesson',end:900000}];
 h.run('pattern=true;nextBackupAt=1000');h.at(2000);h.inspect();assert.equal(h.sockets.length,1);
 ws.onclose({code:1006});assert.deepEqual(h.media,['close']);h.connect();h.c.resume();h.c.resume();assert.deepEqual(h.calls,['join']);
});
test('long outage slows retries and preserves the schedule',()=>{
 const h=setup();h.run('attempts=9');h.c.rows=[{id:'lesson'}];h.c.retry();
 assert.equal([...h.timers.values()][0].ms,60000);assert.equal(h.c.rows[0].id,'lesson')
});
test('temporary standby expires without touching the primary if it stays healthy',async()=>{
 const h=setup(),ws=h.connect();await h.c.prepareBackup(ws);const other=h.sockets.at(-1);other.list();
 [...h.timers.values()].find(t=>t.ms===45000).fn();
 assert.equal(h.c.socket,ws);assert.equal(ws.readyState,1);assert.equal(other.readyState,3)
});
test('repeated immediate closes back off instead of requesting continuous tickets',()=>{
 const h=setup();for(let i=0;i<4;i++)h.connect().onclose({code:1006});
 assert.equal(h.timers.size,1);assert.ok([...h.timers.values()][0].ms>=4000)
});
test('socket without an initial timetable times out even if other data arrives',()=>{
 const h=setup();const ws=h.connect();h.run('authenticated=false');h.at(26000);
 ws.onmessage({data:'{"type":"portrait"}'});h.inspect();
 assert.equal(h.c.socket,null);assert.equal(h.events.at(-1)[0],'handshake')
});
