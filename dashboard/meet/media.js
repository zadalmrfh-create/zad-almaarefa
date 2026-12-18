import {iceServers} from './config.js';
import {initBoard} from './board.js';
export function media($,send,note){
 const peers=new Map(),tiles=new Map(),clearBoard=initBoard($,note);
 let local=new MediaStream(),display=null,mode='',audio=null,levelTimer,me=null,recorder=null,generation=0;
 const streamFor=id=>id===me?.uid?local:peers.get(id)?.stream;
 const track=kind=>local.getTracks().find(t=>t.kind===kind&&t.readyState==='live')||null;
 function ctx(){if(!audio)audio=new AudioContext();audio.resume().catch(()=>{});return audio}
 function labels(){
  for(const [id,kind,name] of [['mic','audio','الميكروفون'],['cam','video','الكاميرا']]){
   const on=!!track(kind)?.enabled;
   for(const el of [$(id),$(id==='mic'?'testMic':'testCam')]){el.textContent=(on?'إيقاف ':'تشغيل ')+name;el.setAttribute('aria-pressed',String(on))}
  }
  $('screen').textContent=mode==='screen'?'إنهاء المشاركة':'مشاركة الشاشة';
  $('board').textContent=mode==='board'?'إغلاق السبورة':'السبورة';$('pad').hidden=mode!=='board'
 }
 function update(){
  const video=display||track('video');
  for(const p of peers.values()){
   p.video?.replaceTrack(video).catch(()=>note('تعذّر تغيير مصدر الصورة'));
   p.audio?.replaceTrack(track('audio')).catch(()=>note('تعذّر تغيير مصدر الصوت'))
  }
  if(me&&tiles.has(me.uid)){const v=tiles.get(me.uid).video;if(display?v.srcObject?.getVideoTracks()[0]!==display:v.srcObject!==local)v.srcObject=display?new MediaStream([display]):local;v.play().catch(()=>{})}
  labels()
 }
 async function toggle(kind){
  if(kind==='audio'&&me?.muted||kind==='video'&&(me?.videoOff||!+$('quality').value))return;
  const prev=track(kind);if(prev){prev.stop();local.removeTrack(prev);update();return}
  const gen=generation;
  try{
   const h=+$('quality').value;
   const stream=await navigator.mediaDevices.getUserMedia(kind==='audio'?{audio:{echoCancellation:true,noiseSuppression:true}}:{video:{height:{ideal:h,max:h},frameRate:{ideal:18,max:24}}});
   const t=stream.getTracks()[0];
   if(gen!==generation||track(kind)||(kind==='audio'?me?.muted:me?.videoOff)){t.stop();return}
   local.addTrack(t);t.onended=update;
   if(kind==='audio'){
    const ac=ctx(),an=ac.createAnalyser(),buf=new Uint8Array(256);ac.createMediaStreamSource(stream).connect(an);
    clearInterval(levelTimer);levelTimer=setInterval(()=>{an.getByteTimeDomainData(buf);$('level').value=Math.max(...buf)-128},140)
   }
   update()
  }catch{note('تعذر تشغيل الجهاز. راجع أذونات المتصفح أو ادخل للاستماع فقط.')}
 }
 function unshare(){
  const t=display;display=null;mode='';if(t){t.onended=null;t.stop()}update()
 }
 async function share(which){
  if(!me||me.role==='student'&&!me.share)return;
  if(mode===which)return unshare();
  if(which==='screen'&&typeof navigator.mediaDevices?.getDisplayMedia!=='function')return note('المتصفح ده مش بيدعم مشاركة شاشة الجهاز. استخدم السبورة هنا أو شارك الشاشة من الكمبيوتر.');
  const gen=generation;
  try{
   const stream=which==='board'?$('paper').captureStream(15):await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
   const t=stream.getVideoTracks()[0];
   if(gen!==generation||!me||me.role==='student'&&!me.share){t.stop();return}
   unshare();mode=which;display=t;t.onended=unshare;update()
  }catch(e){note(which==='board'?'تعذر عرض السبورة في المتصفح ده.':e.name==='NotAllowedError'?'المشاركة اتلغت أو الإذن مرفوض.':'تعذر بدء مشاركة الشاشة. جرّب الكمبيوتر أو استخدم السبورة.')}
 }
 for(const id of ['mic','testMic'])$(id).onclick=()=>toggle('audio');
 for(const id of ['cam','testCam'])$(id).onclick=()=>toggle('video');
 $('quality').onchange=async()=>{const t=track('video');if(t){await toggle('video');if(+$('quality').value)await toggle('video')}};
 $('screen').onclick=()=>share('screen');$('board').onclick=()=>share('board');
 function peer(uid){
  const pc=new RTCPeerConnection({iceServers}),stream=new MediaStream();
  const p={pc,stream,pending:[],queue:Promise.resolve()};
  peers.set(uid,p);
  pc.ontrack=e=>{stream.addTrack(e.track);const tile=tiles.get(uid);if(tile){tile.video.srcObject=stream;tile.video.play().catch(()=>{})}};
  pc.onicecandidate=e=>{if(e.candidate&&peers.get(uid)===p)send('signal',{target:uid,data:e.candidate.toJSON()})};
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')note('تعذّر اتصال أحد المشاركين. أعد الدخول أو جرّب شبكة أخرى. قد تحتاج الشبكة لخادم TURN.')};
  if(me.uid<uid)for(const kind of ['audio','video']){
   p[kind]=pc.addTransceiver(kind,{direction:'sendrecv'}).sender;
   p[kind].replaceTrack(kind==='audio'?track('audio'):display||track('video')).catch(()=>note('تعذر تشغيل الوسائط'))
  }
  if(me.uid<uid)p.queue=pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>{if(peers.get(uid)===p)send('signal',{target:uid,data:pc.localDescription.toJSON()})}).catch(()=>note('تعذر بدء الاتصال'));
 }
 function signal({from,data}){
  const p=peers.get(from);if(!p)return;
  p.queue=p.queue.then(async()=>{
   const pc=p.pc;
   if(data.type){
    await pc.setRemoteDescription(data);
    if(data.type==='offer'){
     for(const tx of pc.getTransceivers()){
      const kind=tx.receiver.track.kind;
      tx.direction='sendrecv';p[kind]=tx.sender;
      await tx.sender.replaceTrack(kind==='audio'?track('audio'):display||track('video'))
     }
     await pc.setLocalDescription(await pc.createAnswer());
     send('signal',{target:from,data:pc.localDescription.toJSON()})
    }
    for(const x of p.pending)await pc.addIceCandidate(x);p.pending=[]
   }else if(pc.remoteDescription)await pc.addIceCandidate(data);else p.pending.push(data)
  }).catch(()=>note('تعذر إكمال الاتصال بأحد المشاركين. أعد الدخول.'))
 }
 function sync(members,self){
  me=self;clearInterval(levelTimer);$('local').srcObject=null;
  $('mic').disabled=self.muted;$('cam').disabled=self.videoOff||!+$('quality').value;
  $('screen').hidden=$('board').hidden=self.role==='student'&&!self.share;
  if($('board').hidden&&display)unshare();
  for(const t of local.getTracks())if(t.kind==='audio'?self.muted:self.videoOff){t.stop();local.removeTrack(t)}
  for(const [id,t] of tiles)if(!members.some(x=>x.uid===id)){
   peers.get(id)?.pc.close();peers.delete(id);t.el.remove();tiles.delete(id)
  }
  for(const x of members){
   if(!tiles.has(x.uid)){
    if(x.uid!==me.uid)peer(x.uid);
    const el=document.createElement('figure'),video=document.createElement('video'),label=document.createElement('figcaption');
    video.muted=x.uid===me.uid;video.playsInline=true;video.autoplay=true;video.srcObject=streamFor(x.uid);
    el.append(video,label);$('tiles').append(el);tiles.set(x.uid,{el,video,label});video.play().catch(()=>{});
    el.onclick=()=>{el.classList.toggle('big');video.play().catch(()=>{})}
   }
   tiles.get(x.uid).label.textContent=x.name+(x.uid===self.uid?' • أنت':'')+(x.hand?' ✋':'')
  }
  update()
 }
 // Record a local composite. Streams and files never enter the signalling server.
 function startRecording(){
  if(recorder)return;
  const ac=ctx(),mix=ac.createMediaStreamDestination(),sources=new Map(),chunks=[];
  const cv=document.createElement('canvas');cv.width=1280;cv.height=720;
  const g=cv.getContext('2d'),out=cv.captureStream(15);
  out.addTrack(mix.stream.getAudioTracks()[0]);
  let rec;
  for(const mimeType of ['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm','video/mp4']){
   try{
    if(!MediaRecorder.isTypeSupported(mimeType))continue;
    rec=new MediaRecorder(out,{mimeType,videoBitsPerSecond:1300000,audioBitsPerSecond:128000});
    rec.start(3000);
    break
   }catch{rec=null}
  }
  if(!rec){out.getTracks().forEach(t=>t.stop());throw Error('No recording format')}
  const name='Zad-Meet-'+new Date().toISOString().slice(0,19).replace(/:/g,'-');
  function draw(){
   g.fillStyle='#102b40';g.fillRect(0,0,1280,720);
   const views=[...tiles.entries()].sort((a,b)=>Number(b[1].el.classList.contains('big'))-Number(a[1].el.classList.contains('big')));
   const focus=display?me.uid:views.find(([,t])=>t.el.classList.contains('big'))?.[0];
   let side=0;
   for(const [i,[id,t]] of views.entries()){
    const tr=streamFor(id)?.getAudioTracks().find(t=>t.readyState==='live');
    if(tr&&!sources.has(tr)){const node=ac.createMediaStreamSource(new MediaStream([tr]));node.connect(mix);sources.set(tr,node)}
    const main=focus===id,solo=views.length===1;
    const w=solo?1280:focus?(main?980:300):640,h=solo?720:focus?(main?720:240):360;
    const x=focus?(main?0:980):(i%2)*640,y=focus?(main?0:side++*240):Math.floor(i/2)*360;
    const v=t.video;if(v.videoWidth&&v.readyState>=2){const s=Math.min(w/v.videoWidth,(h-34)/v.videoHeight);g.drawImage(v,x+(w-v.videoWidth*s)/2,y,v.videoWidth*s,v.videoHeight*s)}
    g.font='20px sans-serif';g.fillStyle='white';g.fillText(t.label.textContent,x+14,y+h-10,w-28)
   }
   for(const [tr,node] of sources)if(tr.readyState==='ended'){node.disconnect();sources.delete(tr)}
  }
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  rec.onerror=()=>{note('توقف التسجيل. افحص مساحة الجهاز.');send('record',{on:false})};
  let timer;
  rec.onstop=()=>{
   clearInterval(timer);sources.forEach(x=>x.disconnect());out.getTracks().forEach(x=>x.stop());
   if(!chunks.length)return note('لم ينتج ملف تسجيل. راجع أذونات الجهاز.');
   const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(chunks,{type:rec.mimeType}));
   link.download=name+(rec.mimeType.includes('mp4')?'.mp4':'.webm');link.textContent='تحميل التسجيل مجددًا • '+link.download;
   const preview=document.createElement('video');
   preview.controls=true;preview.playsInline=true;preview.preload='none';preview.src=link.href;
   preview.style.cssText='display:block;width:min(100%,360px);max-height:210px';
   const tip=document.createElement('p');
   tip.textContent='شغّل التسجيل واتأكد من الصوت قبل الإرسال. '+(link.download.endsWith('.webm')?'التسجيل WebM. لو التطبيق رفضه كفيديو، ابعته كمستند.':'لو الإرسال كفيديو فشل جرّب إرساله كمستند.');
   $('downloads').append(link,tip,preview);link.click()
  };
  draw();timer=setInterval(draw,67);recorder=rec
 }
 function record(on){
  if(!on&&recorder){if(recorder.state!=='inactive')recorder.stop();recorder=null}
  else if(on&&!recorder)try{startRecording()}catch{note('التسجيل غير مدعوم في المتصفح الحالي');send('record',{on:false})}
 }
 function close(){
  generation++;record(false);clearInterval(levelTimer);me=null;peers.forEach(x=>x.pc.close());peers.clear();tiles.clear();$('tiles').replaceChildren();
  unshare();clearBoard();local.getTracks().forEach(t=>t.stop());local=new MediaStream();$('local').srcObject=null;
  audio?.close();audio=null;$('level').value=0
 }
 return {signal,sync,record,close,prepare(){close();$('local').srcObject=local;labels()},resume(){ctx();tiles.forEach(x=>x.video.play().catch(()=>{}))}}
}
