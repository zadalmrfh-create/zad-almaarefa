// Linux browser smoke test. Serve only the test fixture on a random loopback port.
// No Firebase session, cloud traffic, credentials, real media devices or paid services.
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
 for(const d of pages)click(d,'cam');
 await until(()=>pages.every(d=>[...d.querySelectorAll('#tiles video')].filter(v=>v.videoWidth&&v.srcObject.getAudioTracks().length).length===4),'4x4 media');
 const teacherTile=()=>[...student.querySelectorAll('#tiles figure')].find(x=>x.querySelector('figcaption').textContent.includes('مشارك 1'));
 await until(()=>teacherTile()?.querySelector('.cameraFace').hidden,'teacher camera visible');
 click(teacher,'cam');
 await until(()=>teacherTile()?.classList.contains('noFrame')&&teacherTile().querySelector('.cameraFace b').textContent==='م','camera off with initial');
 click(teacher,'board');
 await until(()=>teacherTile()?.querySelector('.cameraFace').hidden,'board replaces initial');
 click(teacher,'board');
 await until(()=>teacherTile()?.classList.contains('noFrame'),'board stopped, no frozen frame');
 click(teacher,'cam');
 await until(()=>teacherTile()?.querySelector('.cameraFace').hidden,'camera resumed');
 if(mobile.documentElement.scrollWidth>mobile.documentElement.clientWidth+2)throw Error('mobile overflow');
 // Same authenticated teacher, another browsing session. The additional seat does
 // not evict the first, and its speakers are initially muted to avoid echo.
 const companionFrame=document.createElement('iframe');companionFrame.width='390';companionFrame.height='750';companionFrame.src='index.html?i=4';document.body.append(companionFrame);
 await until(()=>companionFrame.contentDocument?.getElementById('state')?.textContent.startsWith('متصل'),'teacher second sign-in');
 const companion=companionFrame.contentDocument;
 btn(companion,'دخول الحصة').click();click(companion,'enter');
 await until(()=>!el(companion,'call').hidden&&pages.every(d=>d.querySelectorAll('#tiles video').length===5)&&companion.querySelectorAll('#tiles video').length===5,'teacher two devices');
 if(el(companion,'deviceSound').getAttribute('aria-pressed')!=='true'||[...companion.querySelectorAll('#tiles audio')].some(a=>!a.muted))throw Error('second device audio not muted');
 if(!el(teacher,'people').textContent.includes('جهاز 2'))throw Error('second teacher device label missing');
 click(companion,'leave');await until(()=>pages.every(d=>d.querySelectorAll('#tiles video').length===4)&&el(companion,'call').hidden,'teacher second device leaves only');
 companionFrame.remove();

 click(mobile,'hand');el(student,'text').value='تجربة';el(student,'chat').requestSubmit();
 await until(()=>el(admin,'messages').textContent.includes('تجربة')&&el(teacher,'people').textContent.includes('✋'),'group activity');
 click(admin,'mic');
 click(admin,'record');
 await until(()=>!el(teacher,'rec').hidden,'admin recording');
 await delay(3500);click(admin,'record');
 await until(()=>el(admin,'downloads').querySelector('a'),'admin download');
 async function audible(d){
  const blob=await (await fetch(el(d,'downloads').querySelector('a').href)).blob();
  const ac=new AudioContext();
  try{
   const decoded=await ac.decodeAudioData(await blob.arrayBuffer());
   if(!decoded.getChannelData(0).some(x=>Math.abs(x)>.001))throw Error('silent audio')
  }finally{await ac.close()}
 }
 await audible(admin);
 click(teacher,'board');click(teacher,'record');
 await until(()=>!el(admin,'rec').hidden,'start recording');
 await delay(1700);click(teacher,'record');
 await until(()=>el(teacher,'downloads').querySelector('a')&&el(teacher,'rec').hidden,'stop teacher recording');
 await audible(teacher);
 click(teacher,'record');
 await until(()=>!el(admin,'rec').hidden,'restart recording');
 await delay(1800);teacher.defaultView.confirm=()=>true;click(teacher,'end');
 await until(()=>el(teacher,'downloads').querySelectorAll('a').length===2,'automatic recording');
 for(const a of el(teacher,'downloads').querySelectorAll('a'))if((await (await fetch(a.href)).blob()).size<500)throw Error('empty recording');
 await until(()=>btn(student,'تقييم الحصة والمعلّم'),'review');
 student.defaultView.prompt=()=> '5';btn(student,'تقييم الحصة والمعلّم').click();
 await until(()=>el(student,'cards').textContent.includes('تم التقييم'),'evaluation saved');
 click(admin,'past');btn(admin,'سجل الحصة').click();
 await until(()=>el(admin,'report').querySelectorAll('button.primary:not(:disabled)').length===2,'two approvals');
 // Remove only from the calendar; the lesson remains in the attendance/history.
 click(admin,'calendarTab');click(student,'calendarTab');
 await until(()=>el(admin,'calendarDays').querySelectorAll('.calendarLesson').length>0,'calendar shows completed lesson');
 if(el(admin,'calendarDays').querySelectorAll('.calendarDay').length!==7||el(admin,'calendarStrip').children.length!==7)throw Error('weekly agenda layout');
 el(admin,'calendarStrip').querySelector('button').click();if(el(admin,'calendarDays').querySelectorAll('.calendarDay').length!==1)throw Error('day selection');
 click(admin,'calendarAll');admin.defaultView.confirm=()=>true;btn(admin,'حذف من التقويم').click();
 await until(()=>!el(admin,'calendarDays').querySelector('.calendarLesson')&&!el(student,'calendarDays').querySelector('.calendarLesson'),'hide calendar for both roles');
 el(admin,'calendarFilter').value='hidden';el(admin,'calendarFilter').dispatchEvent(new admin.defaultView.Event('change'));
 await until(()=>!!btn(admin,'استعادة العرض'),'deleted filter');
 btn(admin,'استعادة العرض').click();await until(()=>!el(admin,'calendarDays').querySelector('.calendarLesson')&&el(student,'calendarDays').querySelector('.calendarLesson'),'restore calendar');

}
test('Zad Meet • four Chromium participants, A/V, waiting, chat, board, recording, feedback and review',{skip:!binary,timeout:85000},async()=>{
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
   // Like the production socket, ignore messages queued before a transport closed.
   try{const m=JSON.parse(body);if(m.op!=='ping'&&hub.clients.has(clients[i]))hub.act(clients[i],m)}catch(e){fail(e)}return res.end()
  }
  if(f==='result'){const err=url.searchParams.get('error');if(err)fail(Error(err));else done();return res.end()}
  res.setHeader('Content-Type',(f.endsWith('html')?'text/html':f.endsWith('css')?'text/css':'text/javascript')+';charset=utf-8');
  if(f==='run.html')return res.end('<style>body{margin:0;display:grid;grid-template-columns:49% 49%}iframe{border:0;transform:scale(.4);transform-origin:top left;margin-bottom:-440px}</style><body data-when="'+local(Date.now())+'">'+users.slice(0,4).map((u,j)=>'<iframe width="'+(j===3?390:1050)+'" height="750" src="index.html?i='+j+'"></iframe>').join('')+'<script>window.onload=()=>('+run.toString()+')().then(()=>fetch("result"),e=>fetch("result?error="+encodeURIComponent(e.message)))</script>');
  if(f==='config.js')return res.end('export const iceServers=[];');
  if(f==='platform.js')return res.end('export const admin=async()=>[],directory=async()=>'+JSON.stringify(users.slice(0,4))+',cancelReminders=async()=>{},approved=async()=>false,approve=async()=>{},remind=async()=>{},openSocket=async()=>{const s=new EventSource("events"+location.search);let q=Promise.resolve();s.send=m=>q=q.then(()=>fetch("act"+location.search,{method:"POST",body:m}));return s}');
  if(f==='booking-core.js')return res.end(readFileSync('sections/booking/booking-core.js'));
  if(f==='rates.mjs')return res.end(readFileSync('dashboard/meet/rates.mjs','utf8').replace('../../sections/booking/','./'));
  if(!['app.js','time.mjs','calendar.mjs','index.html','board.js','media.js','meet.css'].includes(f))return res.end();
  return res.end(readFileSync('dashboard/meet/'+f))
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const child=spawn(binary,[...(binary.startsWith('/tmp/')?['--no-sandbox','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns']:[]),'--headless','--window-size=1400,1100','--no-first-run','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--mute-audio','--user-data-dir='+root,'http://127.0.0.1:'+server.address().port+'/'+key+'/run.html'],{stdio:'ignore'});
 child.on('error',fail);child.on('exit',code=>fail(Error('Chromium exit '+code)));
 const timer=setTimeout(()=>fail(Error('browser timed out')),73000);
 try{await result}finally{clearTimeout(timer);child.kill();server.closeAllConnections();server.close();rmSync(root,{recursive:true,force:true,maxRetries:3})}
});

