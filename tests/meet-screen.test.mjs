// Linux browser smoke test. Serve only the test fixture on a random loopback port.
// No Firebase session, cloud traffic, credentials, real media devices or paid services.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {screenProfile} from '../dashboard/meet/media.js';
test('screen sharing reserves audio and limits total bitrate and pixel work',()=>{
 const fast=screenProfile(0,2000,1),moderate=screenProfile(1,350,1),severe=screenProfile(2,120,1);
 assert.deepEqual(fast,{bitrate:850000,fps:12,edge:1280});
 assert.ok(moderate.bitrate<=140000&&moderate.fps===4&&moderate.edge===640);
 assert.ok(severe.bitrate>0&&severe.bitrate<=25000&&severe.fps===1);
 assert.equal(screenProfile(2,65,1).bitrate,0);
 assert.ok(screenProfile(2,Infinity,1).bitrate<=65000);
 assert.ok(screenProfile(0,2000,3).bitrate*3<=960000);
 assert.ok(screenProfile(0,Infinity,1).bitrate<=380000);
 assert.ok(screenProfile(0,2000,1,true).bitrate<=160000);
});

import {existsSync,mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {Hub} from '../meet-worker/engine.mjs';
import {local} from '../dashboard/meet/time.mjs';
const binary=['/usr/bin/google-chrome','/usr/lib/chromium/chromium','/tmp/chrome-headless-shell-linux64/chrome-headless-shell'].find(existsSync);
async function run(){
 const delay=t=>new Promise(r=>setTimeout(r,t));
 const until=async(f,label)=>{for(let i=0;i<220;i++){if(f())return;await delay(100)}throw Error(label+' '+pages.map(d=>[el(d,'notice')?.innerText,[...d.querySelectorAll('#tiles video')].map(v=>v.videoWidth+'/'+v.paused+'/'+v.srcObject?.getTracks().length).join(',')+' audio:'+Array.from(d.querySelectorAll('#tiles audio'),a=>[a.readyState,a.paused,a.currentTime,a.srcObject?.getTracks().length].join('/')).join(',')]).join(';'))};
 const pages=Array.from(document.querySelectorAll('iframe'),x=>x.contentDocument);
 const [admin,teacher,student,mobile]=pages;
 const el=(d,k)=>d.getElementById(k);
 const click=(d,k)=>el(d,k).click();
 const btn=(d,t)=>[...d.querySelectorAll('button')].find(x=>x.innerText===t);
 await until(()=>pages.every(d=>el(d,'state')?.textContent.startsWith('متصل')),'four sign-ins');
 click(admin,'new');await until(()=>el(admin,'first').options.length>1,'directory');
 for(const [k,v] of Object.entries({title:'رياضيات',teacher:'u1',first:'u2',second:'u3',duration:'47',date:document.body.dataset.when.slice(0,10)}))el(admin,k).value=v;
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
 for(const d of [student,mobile]){
  await enter(d);await until(()=>!el(d,'wait').hidden&&btn(teacher,'قبول'),'waiting room');
  if(d.querySelector('#tiles video'))throw Error('media before admission');
  btn(teacher,'قبول').click();await until(()=>!el(d,'call').hidden,'admitted')
 }
 await enter(admin);
 await until(()=>pages.every(d=>[...d.querySelectorAll('#tiles audio')].length===3&&[...d.querySelectorAll('#tiles audio')].every(a=>a.srcObject?.getAudioTracks().length===1&&!a.paused)),'audio-only playback');
 if(pages.some(d=>[...d.querySelectorAll('#tiles video')].some(v=>v.videoWidth>0)))throw Error('camera was enabled without request');
 const audioContext=new AudioContext(),audioNodes=[];
 try{
  const remote=el(student,'tiles').querySelector('audio');
  const source=audioContext.createMediaStreamSource(remote.srcObject),an=audioContext.createAnalyser();source.connect(an);audioNodes.push(source,an);
  const samples=new Float32Array(an.fftSize);
  await until(()=>{an.getFloatTimeDomainData(samples);return samples.some(x=>Math.abs(x)>.001)},'audio signal with camera off');
 }finally{audioNodes.forEach(n=>n.disconnect());await audioContext.close()}

 // Test actual synthetic display frames over WebRTC without sharing a real desktop.
 const tw=teacher.defaultView,canvas=teacher.createElement('canvas');
 canvas.width=1280;canvas.height=720;
 const draw=canvas.getContext('2d');let frame=0;
 const timer=tw.setInterval(()=>{draw.fillStyle=frame++%2?'#008070':'#ffdd66';draw.fillRect(0,0,1280,720);draw.fillStyle='black';draw.font='40px sans-serif';draw.fillText('Synthetic share '+frame,40,70)},80);
 tw.navigator.mediaDevices.getDisplayMedia=async()=>canvas.captureStream(12);
 const voices=tw.links.map(pc=>pc.getSenders().find(s=>s.track?.kind==='audio')).map(s=>[s,s.track]);
 click(teacher,'screen');
 const videoSender=pc=>pc.getSenders().find(s=>s.track?.kind==='video');
 await until(()=>tw.links.length===3&&tw.links.every(pc=>videoSender(pc)?.getParameters().encodings?.[0]?.maxBitrate<=320000),'bounded upstream screen bitrate');
 const teacherTile=()=>[...student.querySelectorAll('#tiles figure')].find(x=>x.querySelector('figcaption').textContent.includes('مشارك 1'));
 await until(()=>teacherTile()?.querySelector('video').videoWidth>0,'display video arrived');
 const remote=teacherTile().querySelector('audio'),initial=remote.srcObject.getAudioTracks()[0];
 const ctx=new AudioContext(),src=ctx.createMediaStreamSource(remote.srcObject),an=ctx.createAnalyser();src.connect(an);const samples=new Float32Array(an.fftSize);
 await until(()=>{an.getFloatTimeDomainData(samples);return samples.some(x=>Math.abs(x)>.001)},'audio during screen share');
 if(voices.some(([s,t])=>s.track!==t))throw Error('microphone track replaced during screen start');
 const pane=(d,n)=>d.querySelector('.callNav [data-pane="'+n+'"]');
 pane(mobile,'chat').click();
 if(el(mobile,'callPane-chat').hidden||!el(mobile,'callPane-video').hidden||!el(mobile,'callPane-people').hidden)throw Error('call pages not isolated');
 pane(mobile,'board').click();
 if(el(mobile,'callPane-board').hidden||!el(mobile,'callPane-chat').hidden)throw Error('board page not isolated');
 if(!mobile.defaultView.zadDismissSheet()||el(mobile,'callPane-video').hidden)throw Error('back from workspace');
 const rx=student.defaultView.links.find(pc=>pc.getReceivers().some(r=>r.track===initial));
 rx.weak=.09;
 await until(()=>tw.links.every(pc=>videoSender(pc))&&tw.links.some(pc=>videoSender(pc).getParameters().encodings?.[0]?.maxBitrate<=65000),'screen remains attached at low bitrate on weak peer');
 await until(()=>{an.getFloatTimeDomainData(samples);return samples.some(x=>Math.abs(x)>.001)},'audio during severe network weakness');
 rx.weak=0;
 click(teacher,'screen');
 await until(()=>tw.links.every(pc=>!videoSender(pc)),'screen stopped');
 if(voices.some(([s,t])=>s.track!==t)||remote.srcObject.getAudioTracks()[0]!==initial)throw Error('audio track changed');
 click(teacher,'board');
 await until(()=>!el(teacher,'pad').hidden&&!el(mobile,'guestBoard').hidden&&!el(mobile,'callPane-board').hidden,'remote board opens full-screen');
 await until(()=>el(mobile,'guestPaper').getBoundingClientRect().height>250,'board fills mobile viewport');
 if(!el(mobile,'callPane-video').hidden||!el(mobile,'callPane-chat').hidden)throw Error('board contains other page');
 const paper=el(mobile,'guestPaper'),paperPane=paper.parentElement;
 if(paper.offsetWidth>paperPane.clientWidth+1||paper.offsetHeight>paperPane.clientHeight+1)throw Error('viewer must see the entire page initially');
 const before=paper.getBoundingClientRect().width;
 click(mobile,'fitGuest');
 if(paper.getBoundingClientRect().width<before-1)throw Error('fill page');
 click(mobile,'fitGuest');
 if(paper.getBoundingClientRect().width>before+1)throw Error('fit page');
 if(mobile.defaultView.getComputedStyle(el(mobile,'controls')).display!=='none')throw Error('call dock takes board space');
 const localPaper=el(teacher,'paper');
 localPaper.setPointerCapture=()=>{};
 function stroke(y){
  const r=localPaper.getBoundingClientRect(),e=x=>({pointerId:1,isPrimary:true,clientX:r.left+x*r.width/localPaper.width,clientY:r.top+y*r.height/localPaper.height});
  localPaper.onpointerdown(e(150));localPaper.onpointermove(e(450));localPaper.onpointerup()
 }
 const pixel=y=>paper.getContext('2d').getImageData(300,y,1,1).data[0];
 stroke(160);await until(()=>pixel(160)<150,'first board stroke arrives');
 click(teacher,'clear');await until(()=>pixel(160)>245,'erased board stroke disappears');
 stroke(220);await until(()=>pixel(220)<150,'new stroke after erase arrives');
 if(pixel(160)<245)throw Error('stale board stroke returned');
 click(teacher,'board');await until(()=>el(mobile,'guestBoard').hidden,'board closed');
 if(student.documentElement.scrollWidth>student.documentElement.clientWidth+2||mobile.documentElement.scrollWidth>mobile.documentElement.clientWidth+2)throw Error('mobile overflow');
 src.disconnect();await ctx.close();tw.clearInterval(timer);

}
test('Zad Meet • screen sharing with three peers preserves voice and backs off on a weak link',{skip:!binary,timeout:85000},async()=>{
 const root=mkdtempSync(join(tmpdir(),'zad-meet-')),key=randomUUID(),clients=[],hub=new Hub();
 const users=['admin','teacher','student','student'].map((role,i)=>({uid:'u'+i,role,name:'مشارك '+i}));users.push({...users[1]});
 let done,fail;const result=new Promise((resolve,reject)=>{done=resolve;fail=reject});
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),i=Number(url.searchParams.get('i')),path=url.pathname;
  if(!path.startsWith('/'+key+'/')){res.writeHead(404);return res.end()}
  const f=path.split('/').pop();
  if(f==='events'){
   res.writeHead(200,{'Content-Type':'text/event-stream'});res.write(':ok\n\n');
   const c=hub.connect(users[i],m=>res.write('data: '+JSON.stringify(m)+'\n\n'));clients[i]=c;
   res.on('close',()=>hub.disconnect(c));return
  }
  if(f==='act'){
   let body='';for await(const s of req)body+=s;
   try{const m=JSON.parse(body);if(m.op!=='ping')hub.act(clients[i],m)}catch(e){fail(e)}return res.end()
  }
  if(f==='result'){const err=url.searchParams.get('error');if(err)fail(Error(err));else done();return res.end()}
  res.setHeader('Content-Type',(f.endsWith('html')?'text/html':f.endsWith('css')?'text/css':'text/javascript')+';charset=utf-8');
  if(f==='run.html')return res.end('<style>body{margin:0;display:grid;grid-template-columns:49% 49%}iframe{border:0;transform:scale(.4);transform-origin:top left;margin-bottom:-440px}</style><body data-when="'+local(Date.now())+'">'+users.slice(0,4).map((u,j)=>'<iframe width="'+(j===3?390:1050)+'" height="750" src="index.html?i='+j+'"></iframe>').join('')+'<script>window.onload=()=>('+run.toString()+')().then(()=>fetch("result"),e=>fetch("result?error="+encodeURIComponent(e.message)))</script>');
  if(f==='config.js')return res.end(`export const iceServers=[];
  const Base=window.RTCPeerConnection;
  window.RTCPeerConnection=class extends Base{
   constructor(...args){
    super(...args);(window.links??=[]).push(this);
    const real=this.getStats.bind(this);
    this.getStats=async(...args)=>{
     const stats=await real(...args);
     return new Map([...stats].map(([key,r])=>[key,r.type==='inbound-rtp'&&r.kind==='audio'&&this.weak?{...r,jitter:this.weak}:r]))
    };
    this.addEventListener('icegatheringstatechange',async()=>{
     if(this.iceGatheringState!=='complete'||this.localDescription.sdp.includes('a=candidate:'))return;
     for(const v of (await this.getStats()).values())if(v.type==='local-candidate'&&v.address==='0.0.0.0'&&v.protocol==='udp'){
      const candidate=new RTCIceCandidate({candidate:'candidate:'+v.foundation+' 1 udp '+v.priority+' 127.0.0.1 '+v.port+' typ host',sdpMLineIndex:0,sdpMid:this.getTransceivers()[0].mid,usernameFragment:v.usernameFragment});
      this.onicecandidate?.({candidate})
     }
    });
   }
  };`);
  if(f==='platform.js')return res.end('export const admin=async()=>[],directory=async()=>'+JSON.stringify(users.slice(0,4))+',cancelReminders=async()=>{},approved=async()=>false,approve=async()=>{},remind=async()=>{},openSocket=async()=>{const s=new EventSource("events"+location.search);let q=Promise.resolve();s.send=m=>q=q.then(()=>fetch("act"+location.search,{method:"POST",body:m}));return s}');
  if(f==='booking-core.js')return res.end(readFileSync('sections/booking/booking-core.js'));
  if(f==='rates.mjs')return res.end(readFileSync('dashboard/meet/rates.mjs','utf8').replace('../../sections/booking/','./'));
  if(!['app.js','time.mjs','calendar.mjs','index.html','board.js','media.js','meet.css'].includes(f))return res.end();
  return res.end(readFileSync('dashboard/meet/'+f))
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const child=spawn(binary,['--no-sandbox','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--headless','--window-size=1400,1100','--no-first-run','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--mute-audio','--user-data-dir='+root,'http://127.0.0.1:'+server.address().port+'/'+key+'/run.html'],{stdio:'ignore'});
 child.on('error',fail);child.on('exit',code=>fail(Error('Chromium exit '+code)));
 const timer=setTimeout(()=>fail(Error('browser timed out')),73000);
 try{await result}finally{clearTimeout(timer);child.kill();server.closeAllConnections();server.close();rmSync(root,{recursive:true,force:true,maxRetries:3})}
});

