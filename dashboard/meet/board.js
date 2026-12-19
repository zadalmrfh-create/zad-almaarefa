export function initBoard($,note){
 const canvas=$('paper'),ctx=canvas.getContext('2d'),bg=document.createElement('canvas');
 bg.width=canvas.width;bg.height=canvas.height;
 const b=bg.getContext('2d');let last=null,pdf,page=1,seq=0;
 function clear(){ctx.drawImage(bg,0,0)}
 function blank(){b.fillStyle='white';b.fillRect(0,0,bg.width,bg.height);clear()}
 blank();$('clear').onclick=clear;
 function point(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height]}
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);last=point(e)};
 canvas.onpointermove=e=>{if(!last)return;ctx.strokeStyle=$('ink').value;ctx.lineCap='round';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(...last);last=point(e);ctx.lineTo(...last);ctx.stroke()};
 canvas.onpointercancel=canvas.onpointerup=()=>last=null;
 $('photo').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  const id=++seq;
  try{
   if(file.size>20*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error();
   const img=await createImageBitmap(file);
   if(id!==seq){img.close();return}
   pdf?.destroy();pdf=null;$('pg').textContent='';$('pdf').value='';
   const s=Math.min(bg.width/img.width,bg.height/img.height),w=img.width*s,h=img.height*s;
   blank();b.drawImage(img,(bg.width-w)/2,(bg.height-h)/2,w,h);img.close();clear()
  }catch{note('تعذّر عرض الصورة. اختر صورة PNG أو JPG أو WebP أقل من ٢٠ ميجا.')}
 };
 async function render(n){
  if(!pdf||n<1||n>pdf.numPages)return;
  const id=++seq,p=await pdf.getPage(n),v=p.getViewport({scale:1}),viewport=p.getViewport({scale:Math.min(bg.width/v.width,bg.height/v.height)});
  const tmp=document.createElement('canvas');tmp.width=viewport.width;tmp.height=viewport.height;
  await p.render({canvasContext:tmp.getContext('2d'),viewport}).promise;
  if(id!==seq)return;page=n;blank();b.drawImage(tmp,(bg.width-tmp.width)/2,0);clear();$('pg').textContent=n+' / '+pdf.numPages
 }
 $('pdf').onchange=async e=>{
  try{
   const file=e.target.files[0];e.target.value='';if(!file)return;const id=++seq;if(file.size>20*1024*1024)throw Error();
   const lib=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@5.6.205/build/pdf.min.mjs');
   lib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@5.6.205/build/pdf.worker.min.mjs';
   const loaded=await lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;if(id!==seq){loaded.destroy();return}pdf?.destroy();pdf=loaded;await render(1)
  }catch{note('تعذر فتح الملف. استخدم PDF أقل من ٢٠ ميجا أو شارك نافذة الملف.')}
 };
 $('prevP').onclick=()=>render(page-1);$('nextP').onclick=()=>render(page+1);
 return ()=>{seq++;pdf?.destroy();pdf=null;blank();$('pg').textContent='';$('pdf').value=''}
}
