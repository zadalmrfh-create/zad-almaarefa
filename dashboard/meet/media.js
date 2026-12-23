import {iceServers} from './config.js';
import {initBoard,pinch} from './board.js?v=workspace57';
// Per connection. Loss is a ratio and all times here are in milliseconds.
export function audioPressure(loss=0,jitter=0,concealed=0){
 return loss>=.06||jitter>=65||concealed>=.09?2:loss>=.018||jitter>=28||concealed>=.025?1:0
}
export function linkPressure(p,local,remote,capacity,rtt,videoLoss,now){
 const upstream=capacity<180||rtt>=580||videoLoss>=.15?2:capacity<460||rtt>=240||videoLoss>=.04?1:0;
 const requested=now<p.requestUntil?p.request:0;
 const next=Math.max(local,remote,requested,upstream,p.failAt?2:0);
 const current=p.level||0;
 // Back off on the first bad sample. Restore one step only after sustained recovery.
 if(next>=current){p.stableSince=null;p.level=next}
 else{
  p.stableSince??=now;
  if(now-p.stableSince>=6000){p.level=current-1;p.stableSince=null}
 }
 return p.level
}
// Reserve voice and signaling bandwidth, and cap the combined screen streams.
export function screenProfile(level,capacity=Infinity,viewers=1,saver=false){
 const n=Math.max(1,viewers);
 const available=Number.isFinite(capacity)?Math.max(0,(capacity-85)*650):380000;
 const budget=Math.min(available,Math.floor(960000/n),level>=2?65000:level||saver?160000:850000);
 // Keep a low-rate shared document alive rather than hiding it at the first weak sample.
 // Suspend only when there is no meaningful bandwidth left after voice.
 if(budget<18000)return {bitrate:0,fps:0,edge:360};
 if(budget<80000)return {bitrate:Math.floor(budget/5000)*5000,fps:budget<40000?1:2,edge:budget<40000?360:480};
 if(budget<180000)return {bitrate:Math.min(140000,Math.floor(budget/10000)*10000),fps:4,edge:640};
 if(budget<430000)return {bitrate:Math.floor(budget/20000)*20000,fps:8,edge:960};
 return {bitrate:Math.floor(budget/50000)*50000,fps:12,edge:1280}
}
function listenForPressure(p){
 // Negotiated separately from the board. Older clients simply ignore this channel.
 try{
  const ch=p.pc.createDataChannel('zad-voice-health',{negotiated:true,id:12,ordered:false,maxRetransmits:0});
  p.feedback=ch;
  ch.onmessage=({data})=>{
   if(typeof data!=='string'||!/^[012]$/.test(data))return;
   p.request=Number(data);p.requestUntil=Date.now()+4000
  }
 }catch{}
}
function protectReceiver(p,level){
 const target=[35,70,110][level],receiver=p.receiver;
 if(receiver&&'jitterBufferTarget' in receiver&&p.bufferTarget!==target){
  try{receiver.jitterBufferTarget=target;p.bufferTarget=target}catch{}
 }
 const ch=p.feedback;
 if(ch?.readyState==='open'&&ch.bufferedAmount===0&&(level||p.reported)){
  try{ch.send(String(level));p.reported=level}catch{}
 }
}
export function media($,send,note,fault=()=>{},reportQuality=()=>{}){
 const peers=new Map(),tiles=new Map(),paper=initBoard($,note,null);
 let local=new MediaStream(),display=null,mode='',audio=null,levelTimer,me=null,recorder=null,generation=0;
 // Mirror only the selected video. The existing call remains the sole audio source.
 const miniNative=!!window.Zad?.lessonMode;
 let miniLive=false,miniShown=false,miniWin=null,miniTarget=null,miniVideo=null,miniLabel=null,miniFace=null,miniTrack=null;
 function miniPick(){
  let choice,score=-1;
  for(const [id,t] of tiles){
   const remote=id!==me?.uid;
   const video=t.video.srcObject?.getVideoTracks().find(v=>v.readyState==='live'&&v.enabled&&!v.muted);
   const visible=video&&t.visual!=='off'&&!t.el.classList.contains('noFrame');
   const shared=visible&&(t.visual==='screen'||t.visual==='board');
   const rank=(remote?100:0)+(shared?80:0)+(visible?30:0)+(t.role==='teacher'?12:0)+(t.el.classList.contains('theater')?20:0);
   if(rank>score){score=rank;choice={tile:t,video:visible?video:null}}
  }
  return choice
 }
 function refreshMini(){
  if(!miniShown||!miniTarget)return;
  const item=miniLive&&miniPick(),t=item?.tile,v=item?.video||null;
  if(v!==miniTrack){
   miniTrack=v;miniVideo.srcObject=v?new MediaStream([v]):null;
   if(v)miniVideo.play().catch(()=>{})
  }
  miniVideo.hidden=!v;miniFace.hidden=!!v;
  miniFace.textContent=t?Array.from(t.name||'؟')[0]:'…';
  miniLabel.textContent=(miniLive?(t?.name||'زاد ميت'):'جارٍ استعادة الاتصال')+($('rec').hidden?'':' • تسجيل')+(track('audio')?' • الميكروفون مفتوح':'')
 }
 function detachMini(){
  miniShown=false;miniTrack=null;
  if(miniVideo)miniVideo.srcObject=null;
  miniTarget?.remove();miniTarget=miniVideo=miniLabel=miniFace=null;
 }
 function miniLayout(doc){
  detachMini();miniShown=true;
  if(doc===document){
   for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  }
  const box=miniTarget=doc.createElement('div');
  box.id='lessonMini';box.dir='rtl';
  box.style.cssText='position:fixed;inset:0;z-index:2147483647;background:radial-gradient(ellipse,#18465b,#091c2b);color:white;font-family:Tahoma,Arial;display:grid;place-items:center;overflow:hidden;pointer-events:auto';
  miniVideo=doc.createElement('video');miniVideo.autoplay=true;miniVideo.muted=true;miniVideo.playsInline=true;
  miniVideo.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#081924;max-height:none;border-radius:0';
  miniFace=doc.createElement('b');miniFace.style.cssText='padding:5vh 8vh;border-radius:50%;background:#087769;font-size:24vh';
  miniLabel=doc.createElement('div');miniLabel.style.cssText='position:absolute;inset:auto 0 0;background:#051827bb;text-align:center;padding:2vh;font-size:clamp(10px,7vh,19px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  box.append(miniVideo,miniFace,miniLabel);doc.body.append(box);refreshMini()
 }
 function stopMini(){
  if(miniWin){miniWin.close();miniWin=null}
  for(const t of tiles.values())if(t.video.webkitPresentationMode==='picture-in-picture')try{t.video.webkitSetPresentationMode('inline')}catch{}
  if(document.pictureInPictureElement&&$('tiles').contains(document.pictureInPictureElement))document.exitPictureInPicture().catch(()=>{});
  detachMini()
 }
 async function openMini(){
  if(!miniLive)return;
  if(miniNative)return Zad.openMini();
  if(miniWin&&!miniWin.closed)return miniWin.focus();
  if(window.documentPictureInPicture?.requestWindow){
   try{
    const w=await window.documentPictureInPicture.requestWindow({width:384,height:216});
    if(!miniLive){w.close();return}
    miniWin=w;miniLayout(w.document);
    w.addEventListener('pagehide',()=>{if(miniWin===w){miniWin=null;detachMini()}},{once:true});return
   }catch{}
  }
  const chosen=miniPick();
  if(document.pictureInPictureEnabled&&chosen?.video){
   try{await chosen.tile.video.requestPictureInPicture();return}catch{}
  }
  if(chosen?.video&&chosen.tile.video.webkitSupportsPresentationMode?.('picture-in-picture')){
   try{chosen.tile.video.webkitSetPresentationMode('picture-in-picture');return}catch{}
  }
  note('التصغير غير متاح حاليًا. تأكد من وجود فيديو شغّال ودعم المتصفح لصورة داخل صورة.')
 }
 $('miniLesson').onclick=openMini;
 window.zadMiniChanged=shown=>{if(shown&&miniLive)miniLayout(document);else detachMini()};
 function miniMode(live){
  if(live===miniLive)return;
  miniLive=live;
  if(miniNative)Zad.lessonMode(live);
  else try{navigator.mediaSession?.setActionHandler('enterpictureinpicture',live?openMini:null)}catch{}
  if(!live)stopMini()
 }
 new MutationObserver(refreshMini).observe($('tiles'),{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden']});
 const streamFor=id=>id===me?.uid?local:peers.get(id)?.stream;
 const track=kind=>local.getTracks().find(t=>t.kind===kind&&t.readyState==='live')||null;
 // Never depend on a remote video frame for audio playback. Keep a dedicated
 // audio-only stream and element for each participant throughout camera changes.
 let deviceMuted=false;
 function audioButton(){ $('playCallAudio').hidden=![...tiles.values()].some(t=>t.audioBlocked&&!t.audio?.muted) }
 function deviceSound(){
  $('deviceSound').hidden=me?.role!=='teacher';
  $('deviceSound').textContent=deviceMuted?'تشغيل سماعات هذا الجهاز':'كتم سماعات هذا الجهاز';
  $('deviceSound').setAttribute('aria-pressed',String(deviceMuted));
  for(const t of tiles.values())if(t.audio){t.audio.muted=!!t.sameAccount||deviceMuted;if(!t.audio.muted)playAudio(t)}
  audioButton()
 }
 $('deviceSound').onclick=()=>{deviceMuted=!deviceMuted;deviceSound()};

 function playAudio(tile){
  if(!tile?.audio||!tile.audio.srcObject?.getAudioTracks().length)return;
  tile.audio.play().then(()=>{tile.audioBlocked=false;audioButton()}).catch(()=>{
   if(me&&tile.audio.srcObject){tile.audioBlocked=true;audioButton()}
  })
 }
 function removeAudio(tile){
  if(tile.audio){tile.audio.pause();tile.audio.srcObject=null;tile.audioBlocked=false}
 }
 $('playCallAudio').onclick=()=>{ctx();tiles.forEach(playAudio)};

 function ctx(){
  if(!audio){
   try{audio=new AudioContext({sampleRate:48000,latencyHint:'interactive'})}catch{audio=new AudioContext({latencyHint:'interactive'})}
   const ac=audio;ac.addEventListener('statechange',()=>{
    if(ac!==audio||!micInput||micInput.readyState!=='live')return;
   if(ac.state==='running'){
    if(enhanced&&!fast&&!filter&&!loading)refreshNoise();
    return
   }
   if(!filter)return;
    revision++;clearFilter();if(!local.getAudioTracks().includes(micInput))local.addTrack(micInput);loading=false;update();noiseLabels()
   })
  }
  audio.resume().catch(()=>{});return audio
 }
 let mixOut=null,micNode=null,micTrack=null,systemTrack=null,systemNode=null,systemGain=null;
 function outbound(){
  if(!mixOut)return track('audio');
  if(micTrack!==track('audio')){
   micNode?.disconnect();micTrack=track('audio');
   if(micTrack){micNode=audio.createMediaStreamSource(new MediaStream([micTrack]));micNode.connect(mixOut)}
  }
  return me?.muted?null:mixOut.stream.getAudioTracks()[0]
 }
 function stopSound(){
  systemNode?.disconnect();systemNode=null;systemGain?.disconnect();systemGain=null;systemTrack?.stop();systemTrack=null;
  micNode?.disconnect();micNode=null;micTrack=null;mixOut?.stream.getTracks().forEach(t=>t.stop());mixOut=null
 }
 let stopMix=null,sharedFrame=null,refreshShare=null;
 function sizeControls(el,video,label,remote){
  const pane=document.createElement('div'),bar=document.createElement('div');
  pane.className='viewPane';bar.className='viewBar';
  const indicator=document.createElement('span');indicator.className='viewRec';indicator.textContent='● تسجيل';bar.append(indicator);
  el.insertBefore(pane,video);pane.append(video);el.insertBefore(bar,label);bar.append(label);
  let zoom=1;
  function setZoom(n){
   zoom=Math.min(4,Math.max(1,n));el.style.setProperty('--zoom',zoom);
   reset.textContent=zoom===1?'احتواء':Math.round(zoom*100)+'٪';
   video.style.width=video.style.height='';
   if(zoom>1&&video.videoWidth){
    const scale=Math.min(pane.clientWidth/video.videoWidth,pane.clientHeight/video.videoHeight)*zoom;
    video.style.width=Math.ceil(video.videoWidth*scale)+'px';
    video.style.height=Math.ceil(video.videoHeight*scale)+'px'
   }
   pane.scrollTop=0;pane.scrollLeft=0;
  }
  function action(text,title,fn){
   const btn=document.createElement('button');btn.type='button';btn.textContent=text;btn.title=title;btn.setAttribute('aria-label',title);
   btn.onclick=e=>{e.stopPropagation();fn()};bar.append(btn);return btn
  }
  const full=action('ملء الشاشة','ملء الشاشة',()=>{
   if(el.classList.contains('theater')){
    if(document.fullscreenElement===el)document.exitFullscreen().catch(()=>{});
    normal();return
   }
   el.classList.add('theater');full.textContent='رجوع';full.setAttribute('aria-label','رجوع');setZoom(1);
   if(!window.Zad)el.requestFullscreen?.().catch(()=>{})
  });
  action('−','تصغير',()=>setZoom(zoom-.5));
  const reset=action('احتواء','احتواء الصورة كاملة',()=>setZoom(1));
  action('+','تكبير',()=>setZoom(zoom+.5));
  pinch(pane,()=>zoom,setZoom);
  function normal(){el.classList.remove('theater');full.textContent='ملء الشاشة';full.setAttribute('aria-label','ملء الشاشة');setZoom(1)}
  el.onfullscreenchange=()=>{if(document.fullscreenElement!==el)normal()};
  video.onresize=()=>{
   if(!video.videoWidth)return;
   const tall=remote&&video.videoHeight>video.videoWidth;
   if(zoom>1)setZoom(zoom);
   if(tall!==el.classList.contains('portraitView')){
    el.classList.toggle('portraitView',tall);if(tall)el.classList.add('big');
    setZoom(1)
   }
  };
  video.onloadedmetadata=video.onresize;
  video.onresize();
 }
 function mixedScreen(source){
  const output=document.createElement('canvas'),g=output.getContext('2d',{alpha:false});
  const makeVideo=()=>{const v=document.createElement('video');v.muted=true;v.playsInline=true;v.autoplay=true;return v};
  const camera=makeVideo(),screen=source instanceof HTMLCanvasElement?source:makeVideo();
  if(screen!==source){screen.srcObject=new MediaStream([source]);screen.play().catch(()=>{})}
  let lastCamera=null,lastDraw=-Infinity;
  const sourceCanvas=screen===source;
  function draw(){
   const active=[...peers.values()];
   const profiles=active.map(p=>screenProfile(Math.max(p.level||0,saver.checked?1:0),p.shareCapacity,peers.size,saver.checked));
   const edge=Math.max(360,...profiles.map(p=>p.edge),!peers.size?960:0);
   const fps=Math.max(1,...profiles.map(p=>p.fps),!peers.size?8:0);
   const now=performance.now();
   if(now-lastDraw<1000/fps-3)return false;
   if(!sourceCanvas&&screen.readyState<2)return false;
   lastDraw=now;
   const cfg=source.getSettings?.()||{};
   const w=screen.videoWidth||screen.width||cfg.width||1280,h=screen.videoHeight||screen.height||cfg.height||720;
   const scale=Math.min(1,edge/Math.max(w,h));
   const W=2*Math.ceil(w*scale/2),H=2*Math.ceil(h*scale/2);
   const cam=edge>=640?track('video'):null,side=H>W&&cam?2*Math.floor(Math.min(W*.45,(H-W-12)/2)):0;
   const wide=side>80?W+side:W;
   if(output.width!==wide||output.height!==H){output.width=wide;output.height=H}
   if(wide>W){g.fillStyle='#0a1c2b';g.fillRect(W,0,wide-W,H)}
   if(screen!==source&&screen.readyState<2)return;
   g.drawImage(screen,0,0,W,H);
   if(cam!==lastCamera){
    lastCamera=cam;camera.srcObject=cam?new MediaStream([cam]):null;
    if(cam)camera.play().catch(()=>{})
   }
   if(!cam||cam.muted||!cam.enabled||camera.readyState<2||!camera.videoWidth)return true;
   const width=wide>W?side-16:Math.round(Math.min(W*.38,H*.50)),height=Math.round(width*.75);
   const x=wide>W?W+8:W-width-12,y=wide>W?Math.round((H-height)/2):H-height-12;
   const s=Math.max(width/camera.videoWidth,height/camera.videoHeight);
   g.fillStyle='#fff';g.fillRect(x-3,y-3,width+6,height+6);
   g.drawImage(camera,(camera.videoWidth-width/s)/2,(camera.videoHeight-height/s)/2,width/s,height/s,x,y,width,height);
   return true
  }
  draw();
  // Canvas capture on frame arrival, not a second asynchronous queue. In older
  // WebViews without requestFrame, a bounded 8 fps stream remains supported.
  let result=output.captureStream(0).getVideoTracks()[0];
  if(typeof result?.requestFrame!=='function'){result?.stop();result=output.captureStream(8).getVideoTracks()[0]}
  refreshShare=()=>{if(draw())result.requestFrame?.()};
  result.requestFrame?.();
  const timer=sourceCanvas?null:setInterval(refreshShare,83);
  if(screen!==source)source.onended=unshare;
  sharedFrame=output;
  stopMix=()=>{sharedFrame=null;refreshShare=null;clearInterval(timer);camera.srcObject=null;if(screen!==source){source.onended=null;source.stop();screen.srcObject=null}};
  result.contentHint='detail';return result
 }
 function labels(){
  for(const [id,kind,name] of [['mic','audio','الميكروفون'],['cam','video','الكاميرا']]){
   const on=!!track(kind)?.enabled;
   for(const el of [$(id),$(id==='mic'?'testMic':'testCam')]){el.textContent=(on?'إيقاف ':'تشغيل ')+name;el.setAttribute('aria-pressed',String(on))}
  }
  $('systemSound').disabled=!!me?.muted||!!display;
  $('screen').textContent=mode==='screen'?'إنهاء المشاركة':'مشاركة الشاشة';
  $('board').textContent=mode==='board'?'إغلاق السبورة':'السبورة';$('pad').hidden=mode!=='board'
 }
 let announced='';
 function drawFace(t){
  const initial=Array.from((t.name||'').trim().replace(/^[\s\u200e\u200f\u2066-\u2069]+/u,''))[0]||'؟';
  t.initial.textContent=initial.toUpperCase();
  if(!t.photo){t.pic.hidden=true;t.pic.removeAttribute('src');return}
  t.pic.onerror=()=>{t.pic.hidden=true};
  t.pic.onload=()=>{t.pic.hidden=false};
  if(t.pic.getAttribute('src')!==t.photo)t.pic.src=t.photo
 }
 function hideFrame(t){
  t.epoch=(t.epoch||0)+1;t.el.classList.add('noFrame');t.face.hidden=false
 }
 function renderVisual(id,value,force=false){
  const t=tiles.get(id);if(!t||(!force&&t.visual===value&&t.initialized))return;
  if(t.visual!==value){t.el.classList.toggle('big',value==='screen'||value==='board');t.el.classList.toggle('sharedVisual',value==='screen'||value==='board')}
  t.initialized=true;t.visual=value;hideFrame(t);
  const video=t.video,epoch=t.epoch;
  const live=()=>tiles.get(id)===t&&epoch===t.epoch&&t.visual!=='off'&&video.srcObject?.getVideoTracks().some(x=>x.readyState==='live'&&x.enabled&&!x.muted);
  if(!live())return;
  const show=()=>{
   if(!live()||video.readyState<2||!video.videoWidth)return;
   t.el.classList.remove('noFrame');t.face.hidden=true
  };
  video.play().catch(()=>{});
  const decoded=()=>video.getVideoPlaybackQuality?.().totalVideoFrames??video.webkitDecodedFrameCount;
  const first=decoded();
  if(video.requestVideoFrameCallback)video.requestVideoFrameCallback(show);
  if(!video.requestVideoFrameCallback&&first==null){
   if(video.readyState>=2)setTimeout(show,125);
   else video.addEventListener('playing',show,{once:true})
  }else{
   let attempts=0;
   const check=()=>{
    if(!live()||!t.el.classList.contains('noFrame')||++attempts>40)return;
    if(Number.isFinite(first)&&decoded()>first&&video.readyState>=2)show();
    else setTimeout(check,150)
   };
   setTimeout(check,150)
  }
 }
 function visual(m){
  const t=tiles.get(m.uid);if(!t)return;
  if(m.type==='face'){t.photo=m.photo;drawFace(t)}
  else renderVisual(m.uid,m.value)
 }
 function addFace(t,x){
  t.name=x.name;t.face=document.createElement('div');t.face.className='cameraFace';
  const disc=document.createElement('span');t.pic=document.createElement('img');t.pic.alt='';t.initial=document.createElement('b');
  disc.append(t.initial,t.pic);t.face.append(disc);t.video.parentElement.append(t.face);
  drawFace(t);hideFrame(t)
 }

 function update(){
  const video=display||track('video');
  const value=display?mode:video?.enabled?'camera':'off';
  if(me&&value!==announced){announced=value;send('visual',{value})}
  for(const p of peers.values()){
   const outgoing=outbound();
   const desired=display?(screenProfile(Math.max(p.level||0,saver.checked?1:0),p.shareCapacity,peers.size,saver.checked).bitrate?video:null):(p.level===2?null:video);
   if(p.video&&p.video.track!==desired)
    p.video.replaceTrack(desired).then(()=>limit(p)).catch(()=>note('تعذّر تغيير مصدر الصورة'));
   else limit(p);
   if(p.audio&&p.audio.track!==outgoing)
    p.audio.replaceTrack(outgoing).then(()=>tuneVoice(p)).catch(()=>note('تعذّر تغيير مصدر الصوت'));
   else tuneVoice(p)
  }
  if(me&&tiles.has(me.uid)){
   const v=tiles.get(me.uid).video;
   // Keep the captured desktop out of its own preview. The board is independent.
   const board=mode==='board'&&display;
   if(board?v.srcObject?.getVideoTracks()[0]!==board:v.srcObject!==local)
    v.srcObject=board?new MediaStream([board]):local;
   v.play().catch(()=>{});
   const t=tiles.get(me.uid),preview=board||track('video');
   renderVisual(me.uid,board?'board':preview?'camera':'off',t.preview!==preview);t.preview=preview
  }
  labels()
 }
 let enhanced=localStorage.getItem('zadNoise')!=='off',micInput=null,filter=null,loader=null,revision=0;
 let fast=localStorage.getItem('zadFast')==='on',loading=false,focusMode=localStorage.getItem('zadFocus')==='natural'?'natural':'focus';
 const buttons=[$('testNoise'),$('noise')];
 function voiceOptions(){
  return {echoCancellation:true,noiseSuppression:enhanced,autoGainControl:true,channelCount:{ideal:1},sampleRate:{ideal:48000},latency:{ideal:.01}}
 }
 function noiseLabels(){
  const cfg=micInput?.getSettings?.()||{};
  for(const b of buttons){
   b.textContent='عزل الضوضاء • '+(enhanced?'مفعّل':'متوقف');
   b.setAttribute('aria-pressed',String(enhanced));
   const quick=$(b.id+'Fast');
   quick.textContent='الصوت السريع • '+(fast?'مفعّل':'متوقف');
   quick.setAttribute('aria-pressed',String(fast));
   const strength=$(b.id+'Mode');strength.value=focusMode;strength.disabled=!enhanced||fast;
   $(b.id+'State').textContent=!micInput?'شغّل الميكروفون لاختبار الصوت':[
    !enhanced?'بدون فلتر إضافي':filter?(focusMode==='natural'?'العزل الطبيعي يعمل':'تركيز الكلام يعمل'):loading?'جارٍ تشغيل العزل':cfg.noiseSuppression===true?'عزل الجهاز يعمل':'عزل الجهاز غير مؤكّد',
    cfg.echoCancellation===true?'إلغاء الصدى يعمل':cfg.echoCancellation===false?'إلغاء الصدى غير متاح':'إلغاء الصدى حسب الجهاز',
    fast?'مسار مباشر لتقليل التأخير':''
   ].filter(Boolean).join(' • ')
  }
 }
 for(const b of buttons)$(b.id+'Fast').onclick=()=>{
  fast=!fast;localStorage.setItem('zadFast',fast?'on':'off');refreshNoise()
 };
 for(const b of buttons)$(b.id+'Mode').onchange=e=>{
  focusMode=e.target.value==='natural'?'natural':'focus';
  localStorage.setItem('zadFocus',focusMode);
  filter?.node.port.postMessage({mode:focusMode});
  noiseLabels()
 };
 function clearFilter(){
  if(!filter)return;
  const {src,high,node,clean}=filter;filter=null;
  src.disconnect();high.disconnect();node.disconnect();node.port.postMessage('destroy');node.port.close();
  local.removeTrack(clean);clean.stop()
 }
 function stopInput(){
  revision++;loading=false;clearFilter();
  if(micInput){micInput.onended=null;micInput.stop();local.removeTrack(micInput);micInput=null}
  clearInterval(levelTimer);noiseLabels()
 }
 async function refreshNoise(){
  const raw=micInput,rev=++revision;
  clearFilter();loading=!!raw&&enhanced&&!fast;
  if(!raw){noiseLabels();return}
  if(!local.getTracks().includes(raw))local.addTrack(raw);
  update();noiseLabels();
  try{await raw.applyConstraints({...raw.getConstraints?.(),...voiceOptions()})}catch{}
  if(rev===revision)noiseLabels();
  if(!enhanced||fast||rev!==revision)return;
  try{
   const ac=ctx();
   if(!ac.audioWorklet||ac.sampleRate!==48000)throw Error();
   if(!loader)loader=Promise.all([ac.audioWorklet.addModule(new URL('./noise-worklet.js?v=55',import.meta.url)),
    fetch(new URL('./rnnoise.wasm',import.meta.url)).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})]);
   const [,wasmBinary]=await loader;
   if(rev!==revision||raw.readyState!=='live')return;
   const node=new AudioWorkletNode(ac,'@sapphi-red/web-noise-suppressor/rnnoise',{channelCount:1,channelCountMode:'explicit',outputChannelCount:[1],processorOptions:{maxChannels:1,wasmBinary,mode:focusMode}});
   try{
    await new Promise((ok,fail)=>{
     const id=setTimeout(fail,4000);
     node.port.onmessage=e=>{clearTimeout(id);e.data==='ready'?ok():fail()};
     node.onprocessorerror=fail
    });
   }catch(e){node.port.postMessage('destroy');node.port.close();throw e}
   if(rev!==revision||raw.readyState!=='live'){node.port.postMessage('destroy');node.port.close();return}
   if(ac.state!=='running'){node.port.postMessage('destroy');node.port.close();throw Error('audio context paused')}
   const src=ac.createMediaStreamSource(new MediaStream([raw])),dest=ac.createMediaStreamDestination();
   dest.channelCount=1;
   const high=ac.createBiquadFilter();high.type='highpass';high.frequency.value=65;high.Q.value=.707;
   src.connect(high);high.connect(node);node.connect(dest);loading=false;
   const clean=dest.stream.getAudioTracks()[0];
   filter={node,src,high,clean,dest};node.port.postMessage({mode:focusMode});
   node.onprocessorerror=()=>{if(filter?.node===node){clearFilter();local.addTrack(raw);update();noiseLabels();note('تم الرجوع لعزل الضوضاء الأساسي.')}};
   local.removeTrack(raw);local.addTrack(clean);update();noiseLabels()
  }catch{if(rev===revision){loading=false;loader=null;noiseLabels();note('تعذر العزل المحسّن. اضغط زر العزل لإعادة المحاولة أو اختر الصوت السريع.')}}
 }
 for(const b of buttons)b.onclick=()=>{enhanced=!enhanced;if(enhanced){fast=false;localStorage.setItem('zadFast','off')}localStorage.setItem('zadNoise',enhanced?'on':'off');refreshNoise()};
 noiseLabels();
 const dev=navigator.mediaDevices, nativeRoute=!!window.Zad?.audioRoutes;
 const selected={audio:'',video:'',output:''};
 const inputBox={audio:$('micDevice'),video:$('camDevice')},speaker=$('speakerDevice');
 const message=s=>{$('deviceInfo').textContent=s};
 const sinkSupported='setSinkId' in HTMLMediaElement.prototype;
 let scan=0;
 function fill(box,rows,id,title){
  box.replaceChildren(new Option(title,''));
  for(const r of rows)if(r.id&&r.id!=='default')box.add(new Option(r.label,r.id));
  box.value=[...box.options].some(o=>o.value===id)?id:''
 }
 async function refreshDevices(){
  const token=++scan;
  try{
   const list=await dev.enumerateDevices();
   if(token!==scan)return;
   const items=(kind,name)=>list.filter(d=>d.kind===kind&&d.deviceId).map((d,i)=>({id:d.deviceId,label:d.label||name+' '+(i+1)}));
   const mics=items('audioinput','ميكروفون'),cams=items('videoinput','كاميرا');
   const outs=nativeRoute?JSON.parse(Zad.audioRoutes()):items('audiooutput','سماعة');
   if(nativeRoute&&cams.length<2)cams.push({id:'front',label:'الكاميرا الأمامية'},{id:'back',label:'الكاميرا الخلفية'});
   if(nativeRoute)for(const o of outs)if(/بلوتوث|سلكية|USB/.test(o.label))mics.push({id:'pair:'+o.id,label:o.label+' (الصوت والمايك)'});
   fill(inputBox.audio,mics,selected.audio,'الميكروفون التلقائي');
   fill(inputBox.video,cams,selected.video,'الكاميرا التلقائية');
   fill(speaker,outs,selected.output,'سماعة النظام');
   speaker.disabled=!nativeRoute&&!sinkSupported;
   $('allowDevices').hidden=list.some(d=>d.kind==='videoinput'&&d.label)&&list.some(d=>d.kind==='audioinput'&&d.label);
   $('moreSpeakers').hidden=nativeRoute||!sinkSupported||typeof dev.selectAudioOutput!=='function';
   if(selected.output&&!speaker.value){await route('');message('تم الرجوع لسماعة النظام بعد فصل الجهاز.')}
  }catch{message('تعذّر عرض الأجهزة. راجع أذونات الصوت والكاميرا.')}
 }
 function deviceOptions(kind){
  const id=selected[kind];
  if(kind==='video'&&(id==='front'||id==='back'))return {facingMode:{exact:id==='back'?'environment':'user'}};
  return id&&!id.startsWith('pair:')?{deviceId:{exact:id}}:{}
 }
 async function route(id){
  if(nativeRoute){
   if(!Zad.chooseRoute(id))throw Error();
  }else{
   if(!sinkSupported)throw Error();
   const probe=new Audio();await probe.setSinkId(id);
   await Promise.all([...tiles].filter(([uid])=>uid!==me?.uid).map(([,t])=>t.audio.setSinkId(id)))
  }
  selected.output=id;
  if(selected.audio.startsWith('pair:')&&selected.audio!=='pair:'+id){selected.audio='';inputBox.audio.value=''}
 }
 async function setSpeaker(id){
  speaker.disabled=true;
  try{await route(id);message('تم اختيار السماعة.');await refreshDevices()}
  catch{try{await route(nativeRoute?'':selected.output)}catch{}speaker.value=selected.output;message('تعذّر اختيار السماعة. تأكد من اتصالها والسماح باستخدامها.')}
  finally{speaker.disabled=false}
 }
 speaker.onchange=()=>setSpeaker(speaker.value);
 $('moreSpeakers').onclick=async()=>{try{const d=await dev.selectAudioOutput();await setSpeaker(d.deviceId)}catch{message('لم يتم اختيار سماعة جديدة.')}};
 $('allowDevices').onclick=async()=>{
  let failed=false;
  for(const k of ['audio','video']){
   if(track(k)|| (k==='audio'?me?.muted:me?.videoOff))continue;
   try{const temp=await dev.getUserMedia({[k]:true});temp.getTracks().forEach(t=>t.stop())}catch{failed=true}
  }
  await refreshDevices();message(failed?'بعض الأجهزة غير متاحة. راجع أذونات الجهاز.':'تم تحديث القائمة. لم يتم بث أي صوت أو صورة أثناء الفحص.')
 };
 $('refreshDevices').onclick=refreshDevices;
 for(const k of ['audio','video']){
  const box=inputBox[k];
  box.onchange=async()=>{
   const prev=selected[k],next=box.value,gen=generation;box.disabled=true;
   try{
    if(next.startsWith('pair:')){await route(next.slice(5));speaker.value=selected.output}
    else if(prev.startsWith('pair:')){await route('');speaker.value=''}
    selected[k]=next;
    if(!track(k)){message('هيتم استخدام اختيارك عند التشغيل.');return}
    await toggle(k);
    if(gen!==generation)return;
    await toggle(k);
    if(!track(k)){
     selected[k]=prev;box.value=prev;
     if(gen===generation&&!track(k))await toggle(k);
     message('تعذّر التبديل. راجع الجهاز والإذن.');return
    }
    message('تم تبديل الجهاز.')
   }catch{box.value=prev;selected[k]=prev;message('تعذّر تبديل الجهاز.')}
   finally{box.disabled=false}
  }
 }
 window.zadDevicesChanged=()=>{if($('meetSettings').open)refreshDevices()};
 dev?.addEventListener?.('devicechange',window.zadDevicesChanged);
 $('meetPrefs').addEventListener('click',()=>{
  message(nativeRoute?'بعض سماعات الهاتف تستخدم الميكروفون والسماعة معًا.':sinkSupported?'اختار جهازك، والتغيير بيتطبّق فورًا.':'المتصفح يستخدم سماعة النظام. غيّرها من إعدادات الجهاز.');
  refreshDevices()
 });
 async function toggle(kind){
  if(kind==='audio')ctx();
  const prev=track(kind);if(prev){if(kind==='audio')stopInput();else{prev.stop();local.removeTrack(prev)}update();return}
  if(kind==='audio'&&me?.muted||kind==='video'&&(me?.videoOff||!+$('quality').value))return;
  const gen=generation;
  try{
   const h=+$('quality').value;
   const stream=await navigator.mediaDevices.getUserMedia(kind==='audio'?{audio:{...deviceOptions(kind),...voiceOptions()}}:{video:{...deviceOptions(kind),height:{ideal:h,max:h},frameRate:{ideal:18,max:24}}});
   const t=stream.getTracks()[0];
   if(gen!==generation||track(kind)||(kind==='audio'?me?.muted:me?.videoOff)){t.stop();return}
   local.addTrack(t);t.onended=()=>{local.removeTrack(t);selected.video='';update();window.zadDevicesChanged?.()};
   if(kind==='audio'){
    micInput=t;t.onended=()=>{if(micInput===t){selected.audio='';stopInput();update();window.zadDevicesChanged?.()}};refreshNoise();
    const ac=ctx(),an=ac.createAnalyser(),buf=new Uint8Array(256);let meterSource,meterTrack;
    clearInterval(levelTimer);levelTimer=setInterval(()=>{
     const live=track('audio');
     if(live!==meterTrack){meterSource?.disconnect();meterTrack=live;if(live){meterSource=ac.createMediaStreamSource(new MediaStream([live]));meterSource.connect(an)}}
     an.getByteTimeDomainData(buf);$('level').value=Math.max(...buf)-128},140)
   }
   update()
  }catch(e){fault(e.name==='NotAllowedError'?'permission':kind==='audio'?'mic':'camera');note('تعذر تشغيل الجهاز. راجع أذونات المتصفح أو ادخل للاستماع فقط.')}
 }
 function unshare(){
  if(mode==='screen')$('systemSound').checked=false;stopSound();paper.toggle(false);stopMix?.();stopMix=null;
  const t=display;display=null;mode='';if(t){t.onended=null;t.stop()}update()
 }
 async function share(which){
  if(!me||me.role==='student'&&!me.share)return;
  if(mode===which)return unshare();
  if(which==='screen'&&!navigator.mediaDevices?.getDisplayMedia){$('shareOptions').hidden=false;return}
  $('shareOptions').hidden=true;
  const gen=generation;
  try{
   const wantSound=which==='screen'&&$('systemSound').checked&&!me.muted;
   if(wantSound)ctx();
   const stream=which==='board'?$('paper').captureStream(15):await navigator.mediaDevices.getDisplayMedia({video:{width:{ideal:1280,max:1280},height:{ideal:720,max:720},frameRate:{ideal:12,max:12}},audio:wantSound,systemAudio:wantSound?'include':'exclude',selfBrowserSurface:'exclude'});
   const t=stream.getVideoTracks()[0];
   if(gen!==generation||!me||me.role==='student'&&!me.share){stream.getTracks().forEach(x=>x.stop());return}
   unshare();mode=which;try{
    if(wantSound&&!me.muted&&stream.getAudioTracks().length){
     systemTrack=stream.getAudioTracks()[0];mixOut=ctx().createMediaStreamDestination();
     systemNode=ctx().createMediaStreamSource(new MediaStream([systemTrack]));systemGain=ctx().createGain();systemGain.gain.value=.45;systemNode.connect(systemGain);systemGain.connect(mixOut);
     systemTrack.onended=()=>{if(systemTrack?.readyState==='ended'){stopSound();update()}}
    }else{
     stream.getAudioTracks().forEach(x=>x.stop());
     if(wantSound)note('الشاشة بدون صوت الجهاز. اختر تبويبًا وفعّل مشاركة الصوت من نافذة المتصفح.')
    }
    display=which==='screen'?mixedScreen(t):t}catch(e){stream.getTracks().forEach(x=>x.stop());stopSound();mode='';throw e}display.onended=unshare;display.contentHint='detail';paper.toggle(which==='board');update()
  }catch(e){
   if(which==='screen')$('shareOptions').hidden=false;
   note(e.name==='NotAllowedError'?'اتلغت المشاركة أو الإذن مرفوض.':'تعذر تشغيل المشاركة في المتصفح ده.')
  }
 }
 for(const id of ['mic','testMic'])$(id).onclick=()=>toggle('audio');
 for(const id of ['cam','testCam'])$(id).onclick=()=>toggle('video');
 $('quality').onchange=async()=>{const t=track('video');if(t){await toggle('video');if(+$('quality').value)await toggle('video')}};
 $('dismiss').onclick=()=>$('shareOptions').hidden=true;
 for(const [id,input] of [['pickImage','photo'],['pickPdf','pdf']]){
  $(id).onclick=()=>$(input).click();
  $(input).addEventListener('change',e=>{
   if(e.target.files.length&&mode!=='board')share('board');
   $('shareOptions').hidden=true
  },true)
 }
 $('screen').onclick=()=>share('screen');$('board').onclick=()=>share('board');
 const saver=$('saveData'),status=$('linkStatus');
 let watch,captureKey='',camera,scanning=false;
 try{saver.checked=localStorage.getItem('meet.saver')==='1'||navigator.connection?.saveData===true}catch{}
 saver.onchange=()=>{
  try{localStorage.setItem('meet.saver',saver.checked?'1':'0')}catch{}
  for(const p of peers.values())limit(p);
  capture()
 };
 function capture(){
  const t=track('video');if(!t)return;
  const levels=[...peers.values()].map(p=>p.level||0);
  const slow=levels.length&&levels.every(x=>x>=1);
  const economy=saver.checked||slow||document.hidden;
  const height=Math.min(+$('quality').value||360,economy?240:720);
  const fps=document.hidden?6:economy?10:18,key=height+'/'+fps;
  if(t===camera&&captureKey===key)return;
  camera=t;captureKey=key;
  t.applyConstraints({height:{ideal:height,max:height},frameRate:{ideal:fps,max:fps}}).catch(()=>t.applyConstraints({frameRate:{ideal:fps}}).catch(()=>{}))
 }
 document.addEventListener('visibilitychange',()=>{if(me)capture()});
 async function limit(p){
  const sender=p.video,source=display||track('video');
  if(!sender||!source||p.adjusting||p.pc.signalingState!=='stable')return;
  const level=Math.max(p.level||0,saver.checked?1:0);
  const height=source.getSettings?.().height||360;
  const shared=display?screenProfile(level,p.shareCapacity,peers.size,saver.checked):null,off=shared?!shared.bitrate:level===2;
  const fps=shared?shared.fps:level?7:18;
  const bitrate=shared?shared.bitrate:level?85000:height>480?1150000:520000;
  const scale=shared?Math.max(1,(Math.max(height,source.getSettings?.().width||height))/shared.edge):level?Math.max(1,height/180):1;
  const key=[level,bitrate,height,fps,Math.round(scale*10),!!shared].join('/');
  if(p.key===key&&source===p.source&&sender.track===source)return;
  p.adjusting=true;
  try{
   if(off){
    if(sender.track)await sender.replaceTrack(null);
    p.key=null;return
   }
   // Reattach only the current visual, never a stopped camera or share.
   if(sender.track!==source&&source.readyState==='live')await sender.replaceTrack(source);
   if(source!==(display||track('video')))return;
   const params=sender.getParameters();
   if(!params.encodings?.length)return;
   for(const e of params.encodings){
    e.active=!off;e.maxBitrate=bitrate;e.maxFramerate=fps;
    e.scaleResolutionDownBy=scale;
   }
   if(shared)try{
    params.degradationPreference=level?'balanced':'maintain-resolution';
    for(const e of params.encodings){e.priority='low';e.networkPriority='low'}
    await sender.setParameters(params);
   }catch{
    const fallback=sender.getParameters();
    for(const e of fallback.encodings){e.active=!off;e.maxBitrate=bitrate;e.maxFramerate=fps;e.scaleResolutionDownBy=scale}
    await sender.setParameters(fallback)
   }else await sender.setParameters(params);
   if(source!==(display||track("video")))return;

   p.key=key;p.source=source
  }catch{
   p.key=null
  }finally{p.adjusting=false}
 }
 function repair(id,p,requested=false){
  const pc=p.pc,now=Date.now();
  if(!me||peers.get(id)!==p||pc.signalingState==='closed')return;
  const failed=['failed','disconnected'].includes(pc.connectionState)||['failed','disconnected'].includes(pc.iceConnectionState);
  const up=!failed&&(pc.connectionState==='connected'||(!pc.connectionState&&['connected','completed'].includes(pc.iceConnectionState)));
  if(up&&!requested){p.failAt=0;p.tries=0;p.next=0;return}
  // Initial SDP may have been lost, or a failed restart may stay in checking.
  if(!p.failAt&&!requested&&!failed&&now-p.created<10000)return;
  if(!p.failAt)p.failAt=now;
  if(now<(p.next||0)||(!requested&&failed&&!p.tries&&now-p.failAt<3500))return;
  p.tries=(p.tries||0)+1;p.next=now+Math.min(20000,6000*p.tries);
  if(me.uid>id){
   // Ask the designated offerer to restart, avoiding simultaneous offers.
   send('signal',{target:id,data:{candidate:'',restartRequest:true}});
   return
  }
  fault("ice");
  p.queue=p.queue.then(async()=>{
   if(peers.get(id)!==p||!me||(!p.failAt&&!requested))return;
   if(p.tries>=3){rebuild(id,p);return}
   if(pc.signalingState==='have-local-offer')await pc.setLocalDescription({type:'rollback'});
   if(pc.signalingState!=='stable')return;
   await pc.setLocalDescription(await pc.createOffer({iceRestart:true}));
   if(peers.get(id)===p)send('signal',{target:id,data:pc.localDescription.toJSON()})
  }).catch(()=>{})
 }
 async function tuneVoice(p){
  const sender=p.audio,level=Math.max(p.level||0,saver.checked?1:0);
  if(!sender?.track||p.voiceBusy||p.pc.signalingState!=='stable')return;
  const rate=[40000,24000,18000][level];
  if(p.voiceRate===rate&&p.voiceTrack===sender.track)return;
  p.voiceBusy=true;
  try{
   for(const priority of [true,false]){
    try{
     const params=sender.getParameters();if(!params.encodings?.length)return;
     for(const e of params.encodings){
      e.maxBitrate=rate;
      if(priority){e.priority='high';e.networkPriority='high'}
     }
     await sender.setParameters(params);p.voiceRate=rate;p.voiceTrack=sender.track;break
    }catch{}
   }
  }finally{p.voiceBusy=false}
 }
 function voiceStats(peer,stats){
  const sample={at:Date.now()};
  for(const x of stats.values()){
   if(x.type==='candidate-pair'&&x.state==='succeeded'&&x.nominated){
    if(Number.isFinite(x.currentRoundTripTime))sample.rtt=x.currentRoundTripTime*1000;
    if(x.availableOutgoingBitrate>0)sample.capacity=x.availableOutgoingBitrate/1000
   }
   if((x.kind||x.mediaType)!=='audio')continue;
   if(x.type==='remote-inbound-rtp'){
    if(Number.isFinite(x.fractionLost))sample.sentLoss=Math.max(0,x.fractionLost)*100;
    if(Number.isFinite(x.roundTripTime))sample.rtt=x.roundTripTime*1000;
   }
   if(x.type!=='inbound-rtp')continue;
   const old=peer.previousAudio;peer.previousAudio=x;
   if(!old||x.id!==old.id)continue;
   const received=x.packetsReceived-old.packetsReceived,lost=Math.max(0,x.packetsLost-old.packetsLost);
   if(received>=0&&received+lost>0)sample.loss=100*lost/(received+lost);
   sample.receiving=received>0;
   const total=x.totalSamplesReceived-old.totalSamplesReceived;
   const concealed=x.concealedSamples-old.concealedSamples;
   const silent=(x.silentConcealedSamples||0)-(old.silentConcealedSamples||0);
   if(total>0&&concealed>=0)sample.concealed=Math.max(0,concealed-silent)/total;
   if(received>0&&Number.isFinite(x.jitter))sample.jitter=x.jitter*1000;
   const emitted=x.jitterBufferEmittedCount-old.jitterBufferEmittedCount;
   if(emitted>0&&x.jitterBufferDelay>=old.jitterBufferDelay)sample.buffer=1000*(x.jitterBufferDelay-old.jitterBufferDelay)/emitted
  }
  sample.problem=peer.failAt?'الاتصال منقطع، جارٍ استعادته':sample.loss>=5?'صوت الطرف الآخر بيوصل متقطّع. جرّب شبكة أقوى.':sample.sentLoss>=5?'في فقد في صوتك عند الطرف الآخر. قلّل استخدام الإنترنت أثناء الحصة.':sample.jitter>40?'توقيت وصول الصوت متذبذب. جرّب شبكة أكثر استقرارًا.':sample.rtt>320||sample.capacity<380?'الشبكة بطيئة. جرّب توفير الباقة أو اقفل الكاميرا.':sample.buffer>100?'الصوت بيتخزن مؤقتًا قبل التشغيل. راجع استقرار الشبكة.':'';
  const history=peer.voiceHistory??=[];
  history.push(sample);if(history.length>30)history.shift();return sample
 }
 function qualityPanel(){
  const box=$('qualityPanel');if(!box?.open)return;
  const list=$('qualityRows');list.replaceChildren();
  const fmt=(n,u=' ملّي ثانية')=>Number.isFinite(n)?(u==='٪'?n.toFixed(1):Math.round(n))+u:'—';
  const add=(parent,tag,text)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e};
  if(!peers.size)add(list,'p','القياس هيبدأ لما ينضم شخص تاني.');
  for(const [id,p] of peers){
   const card=add(list,'article','');card.className='card';card.style.marginBlock='8px';
   const history=p.voiceHistory||[],s=history.at(-1);
   add(card,'strong',tiles.get(id)?.label.dataset.person||'مشارك');
   if(!s||Date.now()-s.at>7000){add(card,'p','بانتظار قياسات حديثة…');continue}
   add(card,'p',s.problem||(s.rtt==null&&s.loss==null?'القياسات غير كافية':'لم يظهر خلل واضح في القياسات المتاحة.'));
   add(card,'div','زمن الذهاب والعودة • '+fmt(s.rtt));
   add(card,'div','فقد الصوت المستقبَل • '+fmt(s.loss,'٪')+' | المرسَل • '+fmt(s.sentLoss,'٪'));
   add(card,'div','تذبذب الوصول • '+fmt(s.jitter)+' | التخزين المؤقت • '+fmt(s.buffer));
   add(card,'div','سرعة الرفع المتاحة تقديريًا • '+fmt(s.capacity,' كيلوبت/ث'));
   const graph=add(card,'div','');graph.style.cssText='display:flex;gap:3px;align-items:end;direction:ltr;height:38px';graph.setAttribute('aria-hidden','true');
   for(const h of history){
    const bar=add(graph,'span','');bar.style.cssText='flex:1;max-width:14px;border-radius:3px;height:'+Math.max(4,Math.min(36,(h.rtt||0)/20))+'px;background:'+(h.problem?'#e88226':h.rtt==null?'#92999c':'#10947d')
   }
   add(card,'small','زمن الذهاب والعودة • آخر '+history.length+' قراءة، منها '+history.filter(h=>h.problem).length+' بتنبيه. الأحدث يمينًا.')
  }
 }
 $('qualityPanel')?.addEventListener('toggle',qualityPanel);
 async function sample(id,p){
  repair(id,p);
  let rtt=0,videoLoss=0,kbps=Infinity,known=false,remote=0,videoMeasured=false,receivedVideoLoss=null;
  const stats=await p.pc.getStats();
  if(peers.get(id)!==p)return;
  let route='';
  for(const s of stats.values()){
   if(s.type==='candidate-pair'&&s.state==='succeeded'&&s.nominated){
    const a=stats.get?.(s.localCandidateId),b=stats.get?.(s.remoteCandidateId);
    if(a?.candidateType==='relay'||b?.candidateType==='relay')route=' • TURN';
    else if(a&&b&&!route)route=' • مباشر';
    if(s.currentRoundTripTime!=null){rtt=s.currentRoundTripTime*1000;known=true}
    if(s.availableOutgoingBitrate>0){kbps=s.availableOutgoingBitrate/1000;known=true}
   }
   const kind=s.kind||s.mediaType;
   if(s.type==='inbound-rtp'&&kind==='video'){
    const old=p.previousReportVideo;p.previousReportVideo=s;
    if(old&&old.id===s.id){
     const received=s.packetsReceived-old.packetsReceived,lost=Math.max(0,s.packetsLost-old.packetsLost);
     if(received>=0&&received+lost>0)receivedVideoLoss=100*lost/(received+lost)
    }
   }
   if(s.type!=='remote-inbound-rtp')continue;
   if(kind==='video'&&p.level===2&&!p.video?.track)continue;
   if(kind==='audio')remote=Math.max(remote,audioPressure(s.fractionLost,(s.jitter||0)*1000));
   if(kind==='video'&&Number.isFinite(s.fractionLost)){videoMeasured=true;videoLoss=Math.max(videoLoss,s.fractionLost)};
   if(s.roundTripTime!=null){known=true;rtt=Math.max(rtt,s.roundTripTime*1000)}
  }
  const s=voiceStats(p,stats);
  const losses=[s.loss,s.sentLoss].filter(Number.isFinite),videos=[videoMeasured?videoLoss*100:null,receivedVideoLoss].filter(Number.isFinite);
  p.reportSample={at:s.at,rtt:s.rtt,audioLoss:losses.length?Math.max(...losses):null,jitter:s.jitter,videoLoss:videos.length?Math.max(...videos):null};
  const local=audioPressure((s.loss||0)/100,s.jitter,s.concealed);
  protectReceiver(p,local);
  if(Number.isFinite(kbps))p.shareCapacity=p.shareCapacity==null?kbps:Math.min(kbps,p.shareCapacity+Math.max(20,p.shareCapacity*.12));
  const before=p.level||0;
  const next=linkPressure(p,local,remote,kbps,rtt,videoLoss,s.at);
  if(next===2&&before!==2&&!p.failAt)fault("weak");
  limit(p);tuneVoice(p);
  const tile=tiles.get(id),label=tile?.label;
  if(tile?.audio?.paused&&!tile.audio.muted&&!tile.audioBlocked&&s.receiving)playAudio(tile);
  p.health=p.failAt?(s.at-p.failAt>18000?'جرّب شبكة أخرى • إعادة الاتصال':'↻ إعادة الاتصال'):next===2?'أولوية الصوت':next?'جودة مخفّضة':!known?'قياس…':'جيد';
  if(!p.failAt)p.health+=route;
  if(label){
   label.textContent=p.health+' • '+label.dataset.person;
   label.title=label.dataset.person+' • '+Math.round(rtt)+' ms'
  }
 }
 async function scanLinks(){
  if(scanning||!me)return;
  scanning=true;
  try{
   await Promise.allSettled([...peers].map(([id,p])=>sample(id,p)));
   if(!me)return;
   capture();
   qualityPanel();
   const all=[...peers.values()];
   const at=Date.now();
   if(typeof reportQuality==='function'&&all.length&&at-(scanLinks.lastQualityReport||0)>=30000){
    const sample={offline:all.some(p=>!!p.failAt)};
    const fresh=all.map(p=>p.reportSample).filter(v=>v&&at-v.at<7000);
    for(const k of ['rtt','audioLoss','jitter','videoLoss']){
     const values=fresh.map(v=>v[k]).filter(Number.isFinite);if(values.length)sample[k]=Math.round(Math.max(...values)*10)/10
    }
    if(Object.keys(sample).length>1||sample.offline){scanLinks.lastQualityReport=at;try{reportQuality(sample)}catch{}}
   }
   status.textContent=all.some(p=>p.level===2)?(display?'أولوية الصوت • مشاركة اقتصادية حسب الشبكة':'أولوية الصوت • الكاميرا متوقفة للاتصال الضعيف'):all.some(p=>p.level===1)?(display?'مشاركة خفيفة • أولوية الصوت':'جودة مخفّضة'):display?'مشاركة متكيفة • أولوية الصوت':saver.checked?'توفير البيانات':'جودة تلقائية'
  }finally{scanning=false}
 }
 function peer(uid){
  let pc;
  try{pc=new RTCPeerConnection({iceServers:servers})}
  catch(err){
   if(servers===iceServers)throw err;
   pc=new RTCPeerConnection({iceServers})
  }
  const stream=new MediaStream();
  const p={pc,stream,pending:[],queue:Promise.resolve(),created:Date.now()};
  peers.set(uid,p);paper.attach(uid,pc);listenForPressure(p);
  pc.ontrack=e=>{
   if(peers.get(uid)!==p)return;
   if(e.track.kind==='audio'){p.receiver=e.receiver;p.bufferTarget=null;protectReceiver(p,0)}
   stream.addTrack(e.track);const tile=tiles.get(uid);if(!tile)return;
   if(e.track.kind==='audio'){
    const audioStream=new MediaStream([e.track]);
    tile.audio.srcObject=audioStream;
    e.track.addEventListener('unmute',()=>{if(tiles.get(uid)===tile)playAudio(tile)});
    e.track.addEventListener('ended',()=>{if(tile.audio.srcObject===audioStream){removeAudio(tile);audioButton()}});
    playAudio(tile)
   }else{
    const refresh=()=>{if(tiles.get(uid)===tile)renderVisual(uid,tile.visual,true)};
    for(const event of ['mute','unmute','ended'])e.track.addEventListener(event,refresh);
    refresh()
   }
  };
  pc.onicecandidate=e=>{if(e.candidate&&peers.get(uid)===p)send('signal',{target:uid,data:e.candidate.toJSON()})};
  pc.oniceconnectionstatechange=pc.onconnectionstatechange=()=>{if(peers.get(uid)===p)repair(uid,p)};

  if(me.uid<uid)for(const kind of ['audio','video']){
   p[kind]=pc.addTransceiver(kind,{direction:'sendrecv'}).sender;
   p[kind].replaceTrack(kind==='audio'?outbound():display||track('video')).catch(()=>note('تعذر تشغيل الوسائط'))
  }
  if(me.uid<uid)p.queue=pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>{if(peers.get(uid)===p)send('signal',{target:uid,data:{...pc.localDescription.toJSON(),fresh:true}})}).catch(()=>note('تعذر بدء الاتصال'));
 }
 function rebuild(id,old){
  if(!me||peers.get(id)!==old)return;
  const tile=tiles.get(id);
  peer(id);
  const next=peers.get(id);
  next.lastReset=Date.now();
  old.pc.close();
  if(tile){
   removeAudio(tile);tile.video.srcObject=next.stream;
   renderVisual(id,tile.visual,true)
  }
  return next
 }
 function signal({from,data}){
  let p=peers.get(from);if(!p||!me)return;
  if(data.restartRequest===true){
   if(me.uid<from&&Date.now()-(p.lastRequest||0)>=6000){
    p.lastRequest=Date.now();repair(from,p,true)
   }
   return
  }
  if(data.type==='offer'&&data.fresh===true&&me.uid>from&&p.pc.remoteDescription){
   if(Date.now()-(p.lastReset||0)<5000)return;
   p=rebuild(from,p);if(!p)return
  }
  p.queue=p.queue.then(async()=>{
   const pc=p.pc;
   if(peers.get(from)!==p)return;
   if(data.type){
    if(data.type==='answer'&&pc.signalingState!=='have-local-offer')return;
    await pc.setRemoteDescription(data);
    if(data.type==='offer'){
     for(const tx of pc.getTransceivers()){
      const kind=tx.receiver.track.kind;
      tx.direction='sendrecv';p[kind]=tx.sender;
      await tx.sender.replaceTrack(kind==='audio'?outbound():display||track('video'))
     }
     await pc.setLocalDescription(await pc.createAnswer());
     if(peers.get(from)===p)send('signal',{target:from,data:pc.localDescription.toJSON()})
    }
    for(const x of p.pending.splice(0)){
     try{await pc.addIceCandidate(x)}catch{} // stale candidate from a previous ICE generation
    }
   }else if(pc.remoteDescription){
    try{await pc.addIceCandidate(data)}catch{
     if(data.usernameFragment&&p.pending.length<32)p.pending.push(data)
    }
   }else if(p.pending.length<64)p.pending.push(data)
  }).catch(()=>note('تعذر إكمال الاتصال بأحد المشاركين. أعد الدخول.'))
 }
 let servers=iceServers;
 function sync(members,self,relay){
  if(!me){
   servers=iceServers;
   if(relay?.username&&relay.credential&&Array.isArray(relay.urls)&&relay.urls.length){
    servers=[...iceServers,{urls:relay.urls,username:relay.username,credential:relay.credential}]
   }
  }
  if(!me)deviceMuted=self.role==='teacher'&&self.device===2;me=self;paper.sync(members,self);if(!watch)watch=setInterval(scanLinks,1000);clearInterval(levelTimer);$('local').srcObject=null;
  $('mic').disabled=self.muted;$('cam').disabled=self.videoOff||!+$('quality').value;
  $('screen').hidden=$('board').hidden=self.role==='student'&&!self.share;
  if($('board').hidden)$('shareOptions').hidden=true;
  if($('board').hidden&&display)unshare();
  $('systemSound').disabled=self.muted||!!display;$('systemSound').parentElement.hidden=$('screen').hidden;
  if(self.muted){stopSound();stopInput()}
  for(const t of local.getTracks())if(t.kind==='audio'?self.muted:self.videoOff){t.stop();local.removeTrack(t)}
  for(const [id,t] of tiles)if(!members.some(x=>x.uid===id)){
   peers.get(id)?.pc.close();peers.delete(id);removeAudio(t);t.el.remove();tiles.delete(id);audioButton()
  }
  for(const x of members){
   if(!tiles.has(x.uid)){
    if(x.uid!==me.uid)peer(x.uid);
    const el=document.createElement('figure'),video=document.createElement('video'),label=document.createElement('figcaption');
    video.muted=true;video.playsInline=true;video.autoplay=true;video.srcObject=streamFor(x.uid);
    const sameAccount=x.uid!==me.uid&&(x.accountUid||x.uid)===(self.accountUid||self.uid);
    const output=x.uid!==me.uid?document.createElement('audio'):null;
    if(output){
     output.autoplay=true;output.playsInline=true;output.hidden=true;output.muted=sameAccount||deviceMuted;
     const received=streamFor(x.uid).getAudioTracks();if(received.length)output.srcObject=new MediaStream(received);
     if(!nativeRoute&&selected.output&&sinkSupported)output.setSinkId(selected.output).catch(()=>note('تعذّر استخدام السماعة المختارة.'));
     el.append(output)
    }
    el.append(video,label);$('tiles').append(el);const tile={role:x.role,el,video,label,audio:output,sameAccount,audioBlocked:false};tiles.set(x.uid,tile);video.play().catch(()=>{});playAudio(tile);
    sizeControls(el,video,label,x.uid!==me.uid);addFace(tile,x);
    el.onclick=()=>{if(!el.classList.contains('theater')&&!el.classList.contains('portraitView'))el.classList.toggle('big');video.play().catch(()=>{});playAudio(tiles.get(x.uid))}
   }
   if(x.uid!==me.uid)renderVisual(x.uid,x.visual);
   const badge=tiles.get(x.uid).label;badge.dataset.person=x.name+(x.uid===self.uid?' • أنت':x.role==='teacher'&&members.filter(y=>(y.accountUid||y.uid)===(x.accountUid||x.uid)).length>1?' • جهاز '+x.device:'')+(x.hand?' ✋':'');badge.textContent=(peers.get(x.uid)?.health?peers.get(x.uid).health+' • ':'')+badge.dataset.person
  }
  deviceSound();update();qualityPanel();miniMode(true);refreshMini()
 }
 // Record a local composite. Streams and files never enter the signalling server.
 function startRecording(){
  if(recorder)return;
  const ac=ctx(),mix=ac.createMediaStreamDestination(),sources=new Map(),chunks=[];
  const cv=document.createElement('canvas');cv.width=1280;cv.height=720;
  const g=cv.getContext('2d'),out=cv.captureStream(15);
  out.addTrack(mix.stream.getAudioTracks()[0]);
  const meter=ac.createAnalyser(),buf=new Float32Array(2048),sum=ac.createDynamicsCompressor();
  sum.connect(meter);meter.connect(mix);
  let lastSound=0,heard=false,rec,timer;
  function audioFrame(){
   const live=new Set();
   for(const id of tiles.keys()){
    for(const tr of (id===me?.uid&&mixOut?(me.muted?[]:mixOut.stream.getAudioTracks()):streamFor(id)?.getAudioTracks()||[])){
     if(tr.readyState!=='live')continue;
     live.add(tr);
     if(!sources.has(tr)){
      const node=ac.createMediaStreamSource(new MediaStream([tr]));
      node.connect(sum);sources.set(tr,node)
     }
    }
   }
   for(const [tr,node] of sources)if(!live.has(tr)){node.disconnect();sources.delete(tr)}
   meter.getFloatTimeDomainData(buf);
   if(buf.some(x=>Math.abs(x)>.002)){lastSound=Date.now();heard=true}
   $('sound').textContent=Date.now()-lastSound<3000?'الصوت واصل للتسجيل':'لا يُرصد صوت حاليًا • راجع الميكروفون'
  }
  const name='Zad-Meet-'+new Date().toISOString().slice(0,19).replace(/:/g,'-');
  function draw(){
   g.fillStyle='#102b40';g.fillRect(0,0,1280,720);
   const views=[...tiles.entries()].sort((a,b)=>Number(b[1].el.classList.contains('big'))-Number(a[1].el.classList.contains('big')));
   const focus=paper.owner()||(display?me.uid:views.find(([,t])=>t.el.classList.contains('big'))?.[0]);
   let side=0;
   for(const [i,[id,t]] of views.entries()){

    const main=focus===id,solo=views.length===1;
    const w=solo?1280:focus?(main?980:300):640,h=solo?720:focus?(main?720:240):360;
    const x=focus?(main?0:980):(i%2)*640,y=focus?(main?0:side++*240):Math.floor(i/2)*360;
    const frame=paper.frame(id)||(id===me.uid&&mode==='screen'?sharedFrame:null);
    const v=frame||t.video,vw=frame?frame.width:v.videoWidth,vh=frame?frame.height:v.videoHeight;
    const hidden=!t.face.hidden&&!(frame&&id===me.uid&&mode==='screen');
    if(hidden){
     const radius=Math.min(w,h-34)*.23,cx=x+w/2,cy=y+(h-34)/2;
     g.save();g.beginPath();g.arc(cx,cy,radius,0,Math.PI*2);g.clip();g.fillStyle='#117c73';g.fill();
     if(!t.pic.hidden&&t.pic.naturalWidth)g.drawImage(t.pic,cx-radius,cy-radius,2*radius,2*radius);
     else{g.fillStyle='#fff';g.font='bold '+radius+'px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(t.initial.textContent,cx,cy)}
     g.restore()
    }else if(vw&&vh&&(frame||v.readyState>=2)){const scale=Math.min(w/vw,(h-34)/vh);g.drawImage(v,x+(w-vw*scale)/2,y,vw*scale,vh*scale)}
    g.font='20px sans-serif';g.fillStyle='white';g.fillText(t.label.textContent,x+14,y+h-10,w-28)
   }
   audioFrame()
  }
  draw();
  for(const mimeType of ['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm']){
   if(!MediaRecorder.isTypeSupported(mimeType))continue;
   try{
    rec=new MediaRecorder(out,{mimeType,videoBitsPerSecond:1300000,audioBitsPerSecond:128000});
    rec.start(4000);break
   }catch{rec=null}
  }
  function cleanup(){
   clearInterval(timer);sources.forEach(x=>x.disconnect());sum.disconnect();meter.disconnect();out.getTracks().forEach(x=>x.stop())
  }
  if(!rec){cleanup();throw Error('format')}
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  rec.onerror=()=>{note('توقف التسجيل. افحص مساحة الجهاز.');send('record',{on:false})};
  rec.onstop=()=>{
   cleanup();
   if(!chunks.length)return note('لم ينتج ملف تسجيل. راجع أذونات الجهاز.');
   const original=new Blob(chunks,{type:rec.mimeType});chunks.length=0;
   const link=document.createElement('a'),preview=document.createElement('video'),status=document.createElement('p'),retry=document.createElement('button');
   const ext=original.type.includes('mp4')?'mp4':'webm';
   function offer(blob,kind,label){
    if(link.href)URL.revokeObjectURL(link.href);
    link.href=URL.createObjectURL(blob);link.download=name+'.'+kind;
    link.textContent=label+' • '+(blob.size/1048576).toFixed(1)+' MB';
    preview.src=link.href;
    
   }
   preview.controls=true;preview.playsInline=true;preview.preload='metadata';preview.style.cssText='display:block;max-width:100%;width:380px';
   const sound=document.createElement('p');sound.textContent=heard?'راجع الصوت قبل المشاركة.':'لم يُرصد صوت واضح. راجع الميكروفونات والتسجيل قبل إرساله.';
   offer(original,ext,'حفظ الأصل '+ext);
   retry.textContent='تجهيز MP4 لواتساب';
   $('downloads').append(link,status,retry,sound,preview);
   async function prepare(){
    retry.hidden=true;status.textContent='جارٍ تجهيز MP4 على جهازك. اترك الصفحة مفتوحة…';
    try{
     const result=await portableMP4(original,n=>status.textContent='تجهيز MP4 • '+n+'%');
     offer(result,'mp4','حفظ MP4 لواتساب');status.textContent='تم تجهيز MP4 • H.264 + AAC';
     retry.onclick=null;link.click()
    }catch{
     retry.hidden=false;status.textContent='تعذّر التحويل. احفظ الأصل أو أعد المحاولة بعد التأكد من الإنترنت والمساحة.';
     link.click()
    }
   }
   retry.onclick=prepare;
   if(original.size>384*1048576){status.textContent='تسجيل كبير. احفظ الأصل أولًا، فالتحويل يحتاج ذاكرة إضافية.';link.click()}
   else prepare()
  };
  $('sound').hidden=false;timer=setInterval(()=>{if(recorder===rec)draw()},67);recorder=rec
 }
 function record(on){
  if(!on&&recorder){$('sound').hidden=true;if(recorder.state!=='inactive')recorder.stop();recorder=null}
  else if(on&&!recorder)try{startRecording()}catch{fault('record');note('التسجيل غير مدعوم في المتصفح الحالي');send('record',{on:false})}
 }
 // Local preview only: no peer, upload or persisted audio.
 // Optional preflight. No room join, SDP exchange, media stream or TURN credentials.
 let probe=null;
 const panelCheck=document.createElement('div');
 panelCheck.style.cssText='margin-top:12px;border-top:1px solid #829caa55;padding-top:12px;line-height:1.65';
 const addCheck=(parent,tag,id,text)=>{
  const e=document.createElement(tag);e.id=id;e.textContent=text;
  if(tag==='button')e.type='button';
  parent.append(e);return e
 };
 const testTools=addCheck(panelCheck,'div','preflightTools','');
 testTools.className='tools';
 const testNet=addCheck(testTools,'button','testNet','فحص الاتصال');
 const economyBtn=addCheck(testTools,'button','quickSaver','تفعيل توفير الباقة');
 const resultNet=addCheck(panelCheck,'div','resultNet','');
 resultNet.setAttribute('role','status');
 const netHint='اختبار اختياري لاستجابة السيرفر واتصال المكالمات من غير تشغيل الميكروفون أو الكاميرا.';
 const responseTools=addCheck($('checkInfo').parentElement,'div','heardTools','');
 responseTools.className='tools';responseTools.hidden=true;
 const yes=addCheck(responseTools,'button','heardYes','سمعت النغمتين');
 const no=addCheck(responseTools,'button','heardNo','مسمعتش');
 yes.onclick=()=>{responseTools.hidden=true;$('checkInfo').textContent='✓ السماعة شغّالة حسب تجربتك.'};
 no.onclick=()=>{responseTools.hidden=true;$('checkInfo').textContent='ارفع صوت الوسائط وراجع البلوتوث واختيار السماعة من إعدادات الأجهزة، وبعدين جرّب تاني.'};
 $('checkInfo').parentElement.append(panelCheck);
 function saverLabel(){
  economyBtn.textContent=saver.checked?'إيقاف توفير الباقة':'تفعيل توفير الباقة';
  economyBtn.setAttribute('aria-pressed',String(saver.checked))
 }
 economyBtn.onclick=()=>{saver.checked=!saver.checked;saver.onchange();saverLabel()};
 function endProbe(message=netHint){
  const p=probe;probe=null;
  if(p){
   clearTimeout(p.deadline);clearTimeout(p.next);
   if(p.pc){p.pc.onicecandidate=null;p.pc.close()}
  }
  testNet.textContent='فحص الاتصال';resultNet.textContent=message
 }
 function reviewProbe(p){
  if(probe!==p||p.samples.length<3||!p.path)return;
  const sorted=[...p.samples].sort((a,b)=>a-b);
  const shaky=sorted[1]>250||sorted[2]-sorted[0]>140;
  const guide=shaky?'الاستجابة بطيئة أو متذبذبة. جرّب توفير الباقة أو الدخول بصوت فقط.':'استجابة السيرفر جيدة.';
  endProbe(guide+' زمن الاستجابة التقريبي '+sorted[1]+' مللي ثانية. '+p.path)
 }
 function pingProbe(p){
  if(probe!==p)return;
  p.sent=performance.now();
  if(!send('ping'))endProbe('الاتصال بالسيرفر غير متاح. راجع الشبكة وأعد الفحص.')
 }
 function preflightPong(){
  const p=probe;if(!p||p.sent==null)return;
  p.samples.push(Math.round(performance.now()-p.sent));p.sent=null;
  if(p.samples.length<3)p.next=setTimeout(()=>pingProbe(p),300);
  else reviewProbe(p)
 }
 testNet.onclick=async()=>{
  if(probe)return endProbe('تم إيقاف الفحص.');
  if(me||$('preview').hidden)return;
  if(navigator.onLine===false)return endProbe('الجهاز غير متصل. شغّل الإنترنت وأعد الفحص.');
  const p=probe={samples:[],sent:null,path:''};
  testNet.textContent='إيقاف الفحص';resultNet.textContent='جارٍ فحص استجابة السيرفر ومسار المكالمات…';
  const unknown='تعذّر تأكيد المسار المباشر. ممكن تدخل وتجرب الاتصال عبر TURN لو متاح.';
  const finishPath=msg=>{
   if(probe!==p||p.path)return;
   p.path=msg;if(p.pc){p.pc.onicecandidate=null;p.pc.close();p.pc=null}reviewProbe(p)
  };
  p.deadline=setTimeout(()=>{
   if(probe!==p)return;
   if(p.samples.length<3)return endProbe('رد السيرفر اتأخر. جرّب تغيير الشبكة أو أعد الفحص.');
   finishPath(unknown)
  },6500);
  pingProbe(p);if(probe!==p)return;
  try{
   const pc=p.pc=new RTCPeerConnection({iceServers});
   pc.createDataChannel('check');
   pc.onicecandidate=e=>{
    if(!e.candidate)finishPath(unknown);
    else if(e.candidate.type==='srflx'||/ typ srflx /.test(e.candidate.candidate))finishPath('خادم فحص الشبكة استجاب. جودة الصوت بتعتمد كمان على اتصال الطرف التاني.')
   };
   const offer=await pc.createOffer();if(probe===p)await pc.setLocalDescription(offer)
  }catch{finishPath(unknown)}
 };
 function micReading(c){
  if(!c.measured)return 'اسمع العينة وتأكد إن صوتك واضح.';
  if(c.peak<0.002)return 'مفيش صوت واضح. راجع الكتم واختيار الميكروفون وجرّب تاني.';
  if(c.peak<0.016)return 'الصوت ضعيف. قرّب الميكروفون واتكلم تاني.';
  if(c.clipped>3)return 'الصوت عالي جدًا. ابعد الميكروفون شوية.';
  return '✓ الميكروفون التقط صوت بمستوى مناسب. اسمع العينة للتأكد من الوضوح.'
 }
 function watchSample(c,stream){
  try{
   const ac=ctx(),source=c.source=ac.createMediaStreamSource(stream),an=c.an=ac.createAnalyser();
   an.fftSize=1024;source.connect(an);const buf=new Float32Array(an.fftSize);
   c.peak=0;c.clipped=0;
   c.meter=setInterval(()=>{
    if(check!==c||ac.state!=='running')return;
    an.getFloatTimeDomainData(buf);let sum=0,high=0;
    for(const sample of buf){sum+=sample*sample;if(Math.abs(sample)>=.99)high++}
    c.measured=true;c.peak=Math.max(c.peak,Math.sqrt(sum/buf.length));if(high>8)c.clipped++
   },65)
  }catch{}
 }
 function stopMeter(c){clearInterval(c.meter);c.source?.disconnect();c.an?.disconnect();c.source=c.an=null}
 let check=null;
 function finishCheck(message=''){
  const c=check;check=null;
  if(c){
   stopMeter(c);clearTimeout(c.timer);clearInterval(c.tick);
   if(c.rec?.state==='recording'){c.rec.onstop=null;c.rec.stop()}
   c.input?.getTracks().forEach(t=>t.stop());
   c.player.pause();c.player.removeAttribute('src');c.player.load();
   if(c.url)URL.revokeObjectURL(c.url)
  }
  $('voiceCheck').disabled=$('toneCheck').disabled=false;
  responseTools.hidden=true;$('stopCheck').hidden=true;$('checkInfo').textContent=message
 }
 function toneBlob(){
  const rate=16000,n=rate,buf=new ArrayBuffer(44+n*2),v=new DataView(buf);
  const str=(i,s)=>Array.from(s).forEach((ch,j)=>v.setUint8(i+j,ch.charCodeAt(0)));
  str(0,'RIFF');v.setUint32(4,36+n*2,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);
  v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);
  v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*2,true);
  for(let i=0;i<n;i++){
   const t=i/rate;
   v.setInt16(44+i*2,5800*Math.sin(2*Math.PI*(t<.5?440:660)*t)*Math.sin(2*Math.PI*t)**2,true)
  }
  return new Blob([buf],{type:'audio/wav'})
 }
 async function soundCheck(voice){
  if(check||me||$('preview').hidden)return;
  responseTools.hidden=true;
  const c=check={player:new Audio()},info=$('checkInfo');
  $('voiceCheck').disabled=$('toneCheck').disabled=true;$('stopCheck').hidden=false;
  const fail=()=>{if(check===c)finishCheck('تعذّر تشغيل الصوت. راجع إعدادات السماعة وجرّب تاني.')};
  async function play(blob){
   if(check!==c)return;
   stopMeter(c);clearInterval(c.tick);clearTimeout(c.timer);
   c.input?.getTracks().forEach(t=>t.stop());
   info.textContent=voice?'اسمع صوتك دلوقتي…':'هتسمع نغمتين…';
   c.player.src=c.url=URL.createObjectURL(blob);
   c.player.onended=()=>{
    if(check!==c)return;
    finishCheck(voice?micReading(c):'سمعت النغمتين؟');responseTools.hidden=voice
   };
   c.player.onerror=fail;c.timer=setTimeout(fail,10000);
   try{
    if(!nativeRoute&&selected.output&&sinkSupported)await c.player.setSinkId(selected.output);
    if(check===c)await c.player.play()
   }catch{fail()}
  }
  if(!voice)return play(toneBlob());
  if(!window.MediaRecorder)return finishCheck('المتصفح مش بيدعم تسجيل العينة. شغّل الميكروفون وراقب مؤشر الصوت.');
  info.textContent='اسمح باستخدام الميكروفون للاختبار';
  try{
   const live=track('audio');
   const stream=live?new MediaStream([live.clone()]):await navigator.mediaDevices.getUserMedia({audio:{...deviceOptions('audio'),...voiceOptions()},video:false});
   if(check!==c){stream.getTracks().forEach(t=>t.stop());return}
   c.input=stream;watchSample(c,stream);
   const chunks=[],rec=c.rec=new MediaRecorder(stream);
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   rec.onerror=()=>{if(check===c)finishCheck('تعذّر تسجيل العينة. جرّب ميكروفون تاني.')};
   rec.onstop=()=>{if(check===c){
    if(!chunks.length)return finishCheck('لم يصل صوت من الميكروفون. جرّب مرة تانية.');
    play(new Blob(chunks,{type:rec.mimeType||chunks[0].type}))
   }};
   rec.start();
   let left=3;const count=()=>{info.textContent='اتكلم دلوقتي • '+left+' ثوانٍ متبقية'};
   count();c.tick=setInterval(()=>{if(--left>0)count()},1000);
   c.timer=setTimeout(()=>{if(check===c&&rec.state==='recording'){rec.stop();c.timer=setTimeout(fail,4000)}},3000)
  }catch(e){if(check===c)finishCheck(e.name==='NotAllowedError'?'اسمح بالميكروفون من إعدادات الجهاز ثم جرّب تاني.':'راجع توصيل الميكروفون أو اختار جهاز تاني.')}
 }
 $('toneCheck').onclick=()=>soundCheck(false);
 $('voiceCheck').onclick=()=>soundCheck(true);
 $('stopCheck').onclick=()=>finishCheck('تم إيقاف الاختبار');
 document.addEventListener('visibilitychange',()=>{if(document.hidden){if(check)finishCheck();if(probe)endProbe()}});
 window.addEventListener('pagehide',()=>finishCheck());
 function close(){
  scanLinks.lastQualityReport=0;
  miniMode(false);
  endProbe();saverLabel();finishCheck();
  $('qualityPanel').open=false;$('qualityRows').replaceChildren();
  clearInterval(watch);watch=null;camera=null;captureKey="";
  if(nativeRoute&&selected.output){Zad.chooseRoute('');selected.output='';if(selected.audio.startsWith('pair:'))selected.audio=''}
 
  announced="";generation++;record(false);clearInterval(levelTimer);me=null;deviceMuted=false;$('deviceSound').hidden=true;peers.forEach(x=>x.pc.close());peers.clear();servers=iceServers;tiles.forEach(removeAudio);tiles.clear();audioButton();$('tiles').replaceChildren();
  $('shareOptions').hidden=true;stopInput();unshare();paper.close();$('systemSound').checked=false;local.getTracks().forEach(t=>t.stop());local=new MediaStream();$('local').srcObject=null;
  audio?.close();audio=null;loader=null;$('level').value=0
 }
 return {preflightPong,signal,sync,visual,record,close,prepare(){close();$('local').srcObject=local;labels()},resume(){endProbe();finishCheck();ctx();tiles.forEach(x=>{x.video.play().catch(()=>{});playAudio(x)})}}
}


// Download only the pinned converter. No media is sent to a server.
async function portableMP4(original,progress){
 const base='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.';
 const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),90000);
 async function asset(ext,hash){
  const res=await fetch(base+ext,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,cache:'force-cache',integrity:'sha256-'+hash});
  if(!res.ok)throw Error('converter');
  const bytes=await res.arrayBuffer();
  if(btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))))!==hash)throw Error('integrity');
  return bytes
 }
 let js,wasm;
 try{[js,wasm]=await Promise.all([asset('js','smarW5UlVYgd1jEGY5hplKGCrLK3/yXPEKJfejesKyE='),asset('wasm','n1eUelvVMNjwDFs/LLKjSS+qfl2CMxU0LWqGVtCmt7c=')])}finally{clearTimeout(deadline)}
 async function convert({data:{original,wasm}}){
  try{
   const ff=await createFFmpegCore({wasmBinary:wasm,locateFile:p=>p});
   ff.setProgress(({progress})=>postMessage({progress}));
   ff.FS.mkdir('/files');
   ff.FS.mount(ff.FS.filesystems.WORKERFS,{blobs:[{name:'input',data:original}]},'/files');
   const native=/^video\/mp4.*avc1.*mp4a/i.test(original.type);
   const args=native?['-c','copy']:['-c:v','libx264','-preset','ultrafast','-profile:v','baseline','-pix_fmt','yuv420p','-crf','24','-maxrate','1500k','-bufsize','3000k','-c:a','aac','-ar','48000','-ac','2','-b:a','128k'];
   if(ff.exec('-i','/files/input','-map','0:v:0','-map','0:a:0',...args,'-movflags','+faststart','out.mp4')!==0)throw Error();
   const bytes=ff.FS.readFile('out.mp4');
   postMessage({bytes},[bytes.buffer])
  }catch{postMessage({failed:true})}
 }
 const url=URL.createObjectURL(new Blob([js,'\n;self.onmessage=',convert.toString()],{type:'text/javascript'}));
 let worker,timeout;
 try{
  worker=new Worker(url);
  return await new Promise((resolve,reject)=>{
   const reset=()=>{clearTimeout(timeout);timeout=setTimeout(reject,180000)};
   reset();worker.onerror=reject;
   worker.onmessage=({data:d})=>{
    reset();
    if(d.failed)return reject();
    if(d.bytes)return resolve(new Blob([d.bytes],{type:'video/mp4'}));
    if(Number.isFinite(d.progress))progress(Math.min(99,Math.max(0,Math.round(d.progress*100))))
   };
   worker.postMessage({original,wasm},[wasm])
  })
 }finally{clearTimeout(timeout);worker?.terminate();URL.revokeObjectURL(url)}
}
