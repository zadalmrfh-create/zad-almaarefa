// Two synthetic participants, local signalling. No real users or recordings.
import {withRelay} from '../meet-worker/relay.mjs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const version=process.env.CLIENT;
const protocol=process.env.TRANSPORT;
const localRun=process.env.LOCAL_TEST==='yes';
const pair=(process.env.RTC_PAIR||'').trim().split(/\r?\n/).map(x=>x.trim());
delete process.env.RTC_PAIR;
if(pair.length!==2||pair.some(x=>!x||/redacted/i.test(x)))throw Error('Two valid relay settings required');
const settings={MEET_TURN_HOST:'free.expressturn.com',MEET_TURN_USER:pair[0],MEET_TURN_PASSWORD:pair[1]};
if(!['web','7','8','10'].includes(version)||!['udp','tcp','both'].includes(protocol)||!settings.MEET_TURN_USER||!settings.MEET_TURN_PASSWORD)throw Error('Missing test configuration');
function deliver(m,c){
 const update=withRelay(m,c,settings);
 if(!update.relay)return update;
 update.relay.urls=update.relay.urls.filter(t=>protocol==='both'||t.endsWith('='+protocol)).map(t=>localRun?t.replace('free.expressturn.com','127.0.0.1'):t);
 return update
}
import {test} from 'node:test';
import {existsSync,mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {Hub} from '../meet-worker/engine.mjs';
import {local} from '../dashboard/meet/time.mjs';
const binary=['/usr/bin/google-chrome','/usr/lib/chromium/chromium','/tmp/chrome-headless-shell-linux64/chrome-headless-shell'].find(existsSync);
const apk='dashboard/meet/Zad-Meet-Plus'+version+'-0.51.apk';
if(version!=='web'&&createHash('sha256').update(readFileSync(apk)).digest('hex')!==JSON.parse(readFileSync('dashboard/meet/android-plus'+version+'.json')).sha256)throw Error('APK verification failed');
const asset=f=>version==='web'?readFileSync('dashboard/meet/'+f,'utf8'):execFileSync('unzip',['-p',apk,'assets/'+f],{encoding:'utf8'});
async function run(){
 const delay=t=>new Promise(r=>setTimeout(r,t));
 const until=async(f,label)=>{for(let i=0;i<155;i++){if(await f())return;await delay(100)}throw Error(label)};
 const pages=Array.from(document.querySelectorAll('iframe'),x=>x.contentDocument);
 const [admin,teacher,student,mobile]=pages;
 const el=(d,k)=>d.getElementById(k);
 const click=(d,k)=>el(d,k).click();
 const btn=(d,t)=>[...d.querySelectorAll('button')].find(x=>x.innerText===t);
 await until(()=>pages.every(d=>el(d,'state')?.textContent.startsWith('متصل')),'sign-ins');
 click(admin,'new');await until(()=>el(admin,'first').options.length>1,'directory');
 for(const [k,v] of Object.entries({title:'رياضيات',teacher:'u1',first:'u2',second:'',duration:'47',date:document.body.dataset.when.slice(0,10)}))el(admin,k).value=v;
 const [hour,minute,period]=el(admin,'startTime').querySelectorAll('select'),hh=Number(document.body.dataset.when.slice(11,13));
 hour.value=String(hh%12||12);minute.value=document.body.dataset.when.slice(14);period.value=hh>=12?'pm':'am';
 el(admin,'title').dispatchEvent(new Event('input'));
 if(el(admin,'lessonPrice').value!=='75')throw Error('lesson rate');
 click(admin,'save');
 await until(()=>pages.every(d=>btn(d,'دخول الحصة')),'schedule');
 async function enter(d){
  btn(d,'دخول الحصة').click();click(d,'testMic');
  await until(()=>el(d,'testMic').textContent.startsWith('إيقاف'),'fake microphone');
  click(d,'enter')
 }
 await enter(teacher);
 for(const d of [student]){
  await enter(d);await until(()=>!el(d,'wait').hidden&&btn(teacher,'قبول'),'waiting room');
  if(d.querySelector('#tiles video'))throw Error('media before admission');
  btn(teacher,'قبول').click();await until(()=>!el(d,'call').hidden,'admitted')
 }
 const link=d=>d.defaultView.links?.find(p=>p.connectionState==='connected');
 await until(()=>link(teacher)&&link(student),'ice');
 const ctx=new AudioContext();
 for(const page of [teacher,student]){
  const pc=link(page);
  await until(()=>page.querySelector('#tiles audio')?.srcObject?.getAudioTracks().length,'audio');
  const audio=page.querySelector('#tiles audio');
  const src=ctx.createMediaStreamSource(audio.srcObject),an=ctx.createAnalyser();src.connect(an);
  const samples=new Float32Array(an.fftSize);
  await until(()=>{an.getFloatTimeDomainData(samples);return !audio.paused&&samples.some(x=>Math.abs(x)>.001)},'waveform');
  let initial=null;
  await until(async()=>{
   const stats=await pc.getStats(), rows=[...stats.values()];
   const transport=rows.find(r=>r.type==='transport'&&r.selectedCandidatePairId);
   const selected=transport?stats.get(transport.selectedCandidatePairId):rows.find(r=>r.type==='candidate-pair'&&r.nominated&&r.state==='succeeded');
   const voice=rows.find(r=>r.type==='inbound-rtp'&&r.kind==='audio');
   if(selected?.state!=='succeeded'||stats.get(selected.localCandidateId)?.candidateType!=='relay'||!voice){initial=null;return false}
   if(!initial||initial.route!==selected.id)initial={route:selected.id,packets:voice.packetsReceived,bytes:selected.bytesReceived};
   an.getFloatTimeDomainData(samples);
   return voice.packetsReceived>initial.packets+25&&selected.bytesReceived>initial.bytes&&samples.some(x=>Math.abs(x)>.001)
  },'route');
  await until(()=>page.getElementById('tiles').textContent.includes('TURN'),'indicator');
  src.disconnect()
 }
 await ctx.close()
}
test(version+' '+protocol+' relayed audio in both directions',{timeout:65000},async()=>{
 const root=mkdtempSync(join(tmpdir(),'zad-meet-')),key=randomUUID(),clients=[],hub=new Hub();
 const users=['admin','teacher','student','student'].map((role,i)=>({uid:'u'+i,role,name:'مشارك '+i}));users.push({...users[1]});
 let done,fail;const result=new Promise((resolve,reject)=>{done=resolve;fail=reject});
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),i=Number(url.searchParams.get('i')),path=url.pathname;
  if(req.headers.host!=='127.0.0.1:'+server.address().port||!path.startsWith('/'+key+'/')){res.writeHead(404);return res.end()}
  const f=path.split('/').pop();
  if(f==='events'){
   res.writeHead(200,{'Content-Type':'text/event-stream'});res.write(':ok\n\n');
   const c=hub.connect(users[i],m=>res.write('data: '+JSON.stringify(deliver(m,clients[i]))+'\n\n'));clients[i]=c;
   res.on('close',()=>hub.disconnect(c));return
  }
  if(f==='act'){
   let body='';for await(const s of req)body+=s;
   try{const m=JSON.parse(body);if(m.op!=='ping')hub.act(clients[i],m)}catch(e){fail(Error('hub'))}return res.end()
  }
  if(f==='result'){const err=url.searchParams.get('error');if(err)fail(Error(['ice','waveform','audio','indicator','packets','route','sign-ins','schedule','admitted'].includes(err)?err:'media'));else done();return res.end()}
  res.setHeader('Content-Type',(f.endsWith('html')?'text/html':f.endsWith('css')?'text/css':'text/javascript')+';charset=utf-8');
  if(f==='run.html')return res.end('<style>body{margin:0;display:grid;grid-template-columns:49% 49%}iframe{border:0;transform:scale(.4);transform-origin:top left;margin-bottom:-440px}</style><body data-when="'+local(Date.now())+'">'+users.slice(0,3).map((u,j)=>'<iframe width="'+(j===3?390:1050)+'" height="750" src="index.html?i='+j+'"></iframe>').join('')+'<script>window.onload=()=>('+run.toString()+')().then(()=>fetch("result"),e=>fetch("result?error="+encodeURIComponent(e.message)))</script>');
  if(f==='stat'){const code=url.searchParams.get('code');if(/^(relay|401|403|437|438|441|442|486|508|701)$/.test(code))console.log('ICE event',code);return res.end()}
  if(f==='config.js')return res.end(`export const iceServers=[];
  window.Zad={beforeJoin:i=>window.zadVersion(i,true),needsNotices:()=>false,noticesOn:()=>false};
  window.RTCPeerConnection=class extends window.RTCPeerConnection{
   constructor(config){
    super({...config,iceTransportPolicy:'relay'});(window.links??=[]).push(this);
    this.addEventListener('icecandidate',e=>{if(e.candidate?.type==='relay')fetch('stat?code=relay')});
    this.addEventListener('icecandidateerror',e=>fetch('stat?code='+Number(e.errorCode)))
   }
  };`);
  if(f==='index.html')return res.end(asset('index.html').replace(/<script[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>','<script type="module" src="app.js"></script></body>'));
  if(['app.js','media.js','board.js'].includes(f))return res.end(asset(f));
  if(f==='platform.js')return res.end('export const admin=async()=>[],directory=async()=>'+JSON.stringify(users.slice(0,3))+',cancelReminders=async()=>{},approved=async()=>false,approve=async()=>{},remind=async()=>{},openSocket=async()=>{const s=new EventSource("events"+location.search);let q=Promise.resolve();s.send=m=>q=q.then(()=>fetch("act"+location.search,{method:"POST",body:m}));return s}');
  if(f==='booking-core.js')return res.end(readFileSync('sections/booking/booking-core.js'));
  if(f==='rates.mjs')return res.end(readFileSync('dashboard/meet/rates.mjs','utf8').replace('../../sections/booking/','./'));
  if(!['app.js','time.mjs','calendar.mjs','index.html','board.js','media.js','meet.css'].includes(f))return res.end();
  return res.end(readFileSync('dashboard/meet/'+f))
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const child=spawn(binary,['--no-sandbox','--allow-loopback-in-peer-connection','--disable-background-networking','--disable-features=WebRtcHideLocalIpsWithMdns','--headless','--window-size=1400,1100','--no-first-run','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--mute-audio','--user-data-dir='+root,'http://127.0.0.1:'+server.address().port+'/'+key+'/run.html'],{stdio:'ignore'});
 child.on('error',fail);child.on('exit',code=>fail(Error('Chromium exit '+code)));
 const timer=setTimeout(()=>fail(Error('browser timed out')),53000);
 try{await result}finally{clearTimeout(timer);child.kill();server.closeAllConnections();server.close();rmSync(root,{recursive:true,force:true,maxRetries:3})}
});

