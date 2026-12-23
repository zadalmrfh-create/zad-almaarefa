export function pinch(pane,read,change){
 let start;
 const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
 pane.addEventListener('touchstart',e=>{
  if(e.touches.length!==2)return;
  e.preventDefault();const [a,b]=e.touches,r=pane.getBoundingClientRect();
  const x=(a.clientX+b.clientX)/2-r.left,y=(a.clientY+b.clientY)/2-r.top;
  start={d:distance(e.touches)||1,z:read(),x,y,left:pane.scrollLeft+x,top:pane.scrollTop+y}
 },{passive:false});
 pane.addEventListener('touchmove',e=>{
  if(!start||e.touches.length!==2)return;
  e.preventDefault();const [a,b]=e.touches,r=pane.getBoundingClientRect();
  change(Math.max(1,Math.min(4,start.z*distance(e.touches)/start.d)));
  pane.scrollLeft=start.left*read()/start.z-((a.clientX+b.clientX)/2-r.left);
  pane.scrollTop=start.top*read()/start.z-((a.clientY+b.clientY)/2-r.top)
 },{passive:false});
 for(const k of ['touchend','touchcancel'])pane.addEventListener(k,()=>start=null)
}
export function initBoard($,note,save){
 const canvas=$('paper'),ctx=canvas.getContext('2d'),bg=document.createElement('canvas');
 bg.width=canvas.width;bg.height=canvas.height;
 const b=bg.getContext('2d'),remote=$('guestPaper'),rc=remote.getContext('2d');
 let me,members=[],writer='',source='',epoch=0,remoteEpoch=0,allowed=false,active=false,pdf,page=1,seq=0,dirty=false;
 const channels=new Map(),pages=new Map();
 const person=id=>members.find(x=>x.uid===id);
 const host=()=>me&&me.role!=='student';
 function send(id,msg){
  const c=channels.get(id);if(c?.readyState!=='open')return false;
  try{c.send(JSON.stringify(msg));return true}catch{return false}
 }
 function fan(msg){for(const id of channels.keys())send(id,msg)}
 function draw(g,[x,y,u,v,color,w]){
  g.strokeStyle=color;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
 }
 function valid(s){return Array.isArray(s)&&s.length===6&&s.slice(0,4).every((x,i)=>Number.isFinite(x)&&x>=0&&x<=(i%2?canvas.height:canvas.width))&&typeof s[4]==='string'&&/^#[a-f0-9]{6}$/i.test(s[4])&&[3,6,10].includes(s[5])}
 function line(s){
  if(!valid(s))return;
  if(!pages.has(page))pages.set(page,[]);
  const arr=pages.get(page);if(arr.length>=60000)return;
  arr.push(s);dirty=true;draw(ctx,s);
  if(active&&host())fan({k:'line',s,e:epoch})
 }
 function snapshot(id){
  if(!host()||!active||channels.get(id)?.readyState!=='open')return;
  if(channels.get(id).bufferedAmount>2000000){const v=epoch;setTimeout(()=>{if(v===epoch)snapshot(id)},500);return}
  const data=canvas.toDataURL('image/jpeg',.91);
  if(data.length>4000000){note('الصفحة كبيرة. قلّل دقة الصورة لتفعيل الكتابة المشتركة.');send(id,{k:'stop'});return}
  send(id,{k:'start',e:epoch,write:id===writer});
  for(let i=0;i<data.length;i+=12000)send(id,{k:'part',v:data.slice(i,i+12000)});
  send(id,{k:'end'})
 }
 function refresh(){
  epoch++;
  if(active&&host())for(const id of channels.keys())snapshot(id)
 }
 function repaint(){
  ctx.drawImage(bg,0,0);for(const s of pages.get(page)||[])draw(ctx,s);refresh()
 }
 function white(){b.fillStyle='#fff';b.fillRect(0,0,bg.width,bg.height)}
 white();repaint();
 function hide(){
  remoteEpoch=0;source='';allowed=false;$('guestBoard').hidden=true;rc.clearRect(0,0,remote.width,remote.height)
 }
 function guestUI(){
  $('guestBoard').hidden=!source;$('guestInk').hidden=!allowed;
  $('guestPaper').style.touchAction=allowed?'none':'auto';
  $('guestTitle').textContent=(person(source)?.name||'')+(allowed?' • مسموح لك بالكتابة':' • مشاهدة السبورة');
 }
 function controls(){
  const box=$('writer'),value=writer;box.replaceChildren(new Option('المعلّم فقط',''));
  for(const x of members)if(x.role==='student')box.add(new Option(x.name,x.uid));
  writer=person(value)?.role==='student'?value:'';box.value=writer;
  $('writerBox').hidden=!host();$('penStatus').textContent=writer?(channels.get(writer)?.readyState==='open'?'القلم مع '+person(writer).name:'بانتظار اتصال الطالب'):''
 }
 $('writer').onchange=()=>{
  if(!host()||!active)return;
  writer=$('writer').value;controls();refresh()
 };
 function attach(id,pc){
  let c;try{c=pc.createDataChannel('zad-paper-19',{negotiated:true,id:8,ordered:true})}catch{return}
  channels.set(id,c);let data='',loading=false,pending=[],stamp=0,count=0,second=0;
  c.onopen=()=>{if(channels.get(id)===c){controls();snapshot(id)}};
  c.onclose=()=>{if(channels.get(id)===c){channels.delete(id);if(source===id)hide();if(writer===id)writer='';controls()}};
  c.onmessage=ev=>{
   if(channels.get(id)!==c||!person(id)||typeof ev.data!=='string'||ev.data.length>13000)return;
   let m;try{m=JSON.parse(ev.data)}catch{return}
   if(!m||typeof m!=='object')return;
   if(person(id).role==='student'){
    if(!host()||!active||writer!==id||m.e!==epoch||m.k!=='pen')return;
    const sec=Math.floor(Date.now()/1000);if(second!==sec){second=sec;count=0}
    if(++count<=180)line(m.s);return
   }
   if(m.k==='stop'&&source===id){stamp++;hide();return}
   if(m.k==='start'&&Number.isSafeInteger(m.e)){
    const first=source!==id||(!allowed&&m.write===true);
    if(source&&source!==id&&person(source)?.role==='teacher')return;
    stamp++;source=id;remoteEpoch=m.e;allowed=me.role==='student'&&m.write===true;
    loading=true;pending=[];data='';rc.clearRect(0,0,remote.width,remote.height);guestUI();return
   }
   if(source!==id)return;
   if(m.k==='part'&&loading&&typeof m.v==='string'&&data.length+m.v.length<=4000000)data+=m.v;
   if(m.k==='end'&&loading&&data.startsWith('data:image/jpeg;base64,')){
    const token=++stamp,img=new Image();
    img.onload=()=>{
     if(token!==stamp||channels.get(id)!==c||source!==id)return;
     rc.drawImage(img,0,0,remote.width,remote.height);loading=false;
     for(const s of pending)draw(rc,s);pending=[]
    };img.src=data;data=''
   }
   if(m.k==='line'&&m.e===remoteEpoch&&valid(m.s)){
    if(!loading)draw(rc,m.s);else if(pending.length<5000)pending.push(m.s)
   }
  }
 }
 function bind(el,guest){
  let last,zoom=1,ptr=null,fill=true;
  const pane=el.parentElement;
  function scale(z){zoom=z;
   if(!pane.clientWidth||!pane.clientHeight)return;
   const ratio=el.width/el.height;
   const contain=Math.min(pane.clientWidth,pane.clientHeight*ratio);
   const cover=Math.max(pane.clientWidth,pane.clientHeight*ratio);
   el.style.width=Math.max(1,Math.floor((fill?cover:contain)*z))+'px';
  }
  pinch(pane,()=>zoom,scale);
  const fit=$(guest?'fitGuest':'fitBoard');
  fit.textContent='احتواء الصفحة';fit.onclick=()=>{fill=!fill;fit.textContent=fill?'احتواء الصفحة':'ملء المساحة';scale(1);pane.scrollLeft=0;pane.scrollTop=0};
  const resize=()=>scale(zoom);
  if(typeof ResizeObserver==='function')new ResizeObserver(resize).observe(pane);
  window.addEventListener('resize',resize);resize();
  function point(e){const r=el.getBoundingClientRect();return [Math.round((e.clientX-r.left)*el.width/r.width),Math.round((e.clientY-r.top)*el.height/r.height)]}
  el.onpointerdown=e=>{
   if(!e.isPrimary){ptr=last=null;return}
   if(guest?!allowed:!active)return;
   el.setPointerCapture(e.pointerId);ptr=e.pointerId;last=point(e)
  };
  el.onpointermove=e=>{
   if(ptr!==e.pointerId||!last||(guest?!allowed:!active))return;
   const next=point(e),s=[...last,...next,$(guest?'guestColor':'ink').value,+$(guest?'guestWidth':'penWidth').value];last=next;
   if(!valid(s))return;
   if(guest){if(send(source,{k:'pen',e:remoteEpoch,s}))draw(rc,s)}
   else line(s)
  };
  el.onpointercancel=el.onpointerup=el.onlostpointercapture=()=>ptr=last=null
 }
 bind(canvas,false);bind(remote,true);
 function download(sheet,label,auto){
  const name='Zad-Board-'+Date.now()+'.png';
  sheet.toBlob(blob=>{
   if(!blob)return note('تعذّر حفظ السبورة');
   const link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(blob);link.textContent='حفظ السبورة • '+label;link.className='link';
   if(save)link.onclick=e=>{e.preventDefault();save(blob,'png')};
   $('downloads').append(link);if(auto)link.click()
  },'image/png')
 }
 $('saveBoard').onclick=()=>download(canvas,'صفحة '+page,true);
 $('saveGuest').onclick=()=>download(remote,'الصفحة المعروضة',true);
 function archive(){if(dirty){download(canvas,'صفحة '+page,false);dirty=false}}
 $('clear').onclick=()=>{pages.delete(page);dirty=true;repaint()};
 function reset(){
  archive();seq++;pdf?.destroy();pdf=null;pages.clear();page=1;white();$('pg').textContent='';repaint()
 }
 $('blankBoard').onclick=reset;
 $('photo').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;const id=++seq;
  try{
   if(file.size>20*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error();
   const img=await createImageBitmap(file);if(id!==seq){img.close();return}
   reset();const s=Math.min(bg.width/img.width,bg.height/img.height),w=img.width*s,h=img.height*s;
   b.drawImage(img,(bg.width-w)/2,(bg.height-h)/2,w,h);img.close();dirty=true;repaint()
  }catch{note('تعذر فتح الصورة. الحد ٢٠ ميجابايت.')}
 };
 async function render(n){
  if(!pdf||n<1||n>pdf.numPages)return;
  const id=++seq,p=await pdf.getPage(n),v=p.getViewport({scale:1}),viewport=p.getViewport({scale:Math.min(bg.width/v.width,bg.height/v.height)});
  const tmp=document.createElement('canvas');tmp.width=viewport.width;tmp.height=viewport.height;
  await p.render({canvasContext:tmp.getContext('2d'),viewport}).promise;
  if(id!==seq)return;
  archive();page=n;white();b.drawImage(tmp,(bg.width-tmp.width)/2,0);repaint();$('pg').textContent=n+' / '+pdf.numPages
 }
 $('pdf').onchange=async e=>{
  try{
   const file=e.target.files[0];e.target.value='';if(!file)return;const id=++seq;if(file.size>20*1024*1024)throw Error();
   const lib=await import('./pdf.min.mjs');
   lib.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs';
   const loaded=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;if(id!==seq){loaded.destroy();return}reset();pdf=loaded;await render(1)
  }catch{note('تعذر فتح الملف. استخدم PDF أقل من ٢٠ ميجا أو شارك نافذة الملف.')}
 };
 for(const [key,delta] of [['prevP',-1],['nextP',1]])$(key).onclick=()=>render(page+delta).catch(()=>note('تعذر عرض الصفحة'));
 return {
  attach,
  sync(list,self){
   members=list;me=self;
   for(const id of channels.keys())if(!person(id))channels.delete(id);
   if(source&&!person(source))hide();controls()
  },
  toggle(on){
   if(active===on)return;
   active=on;writer='';controls();
   if(on){refresh();ctx.drawImage(canvas,0,0)}
   else{if(host())fan({k:'stop'});archive()}
  },
  frame(id){return active&&id===me?.uid?canvas:source===id?remote:null},
  owner(){return active?me?.uid:source},
  close(){channels.clear();active=false;writer='';members=[];me=null;hide();reset();controls()}
 }
}
