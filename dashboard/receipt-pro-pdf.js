import {receiptModel,egp,amountWords,pagesFor,receiptLink} from './receipt-pro-core.js?v=1';
import {qrMatrix} from '../assets/receipt-qr.js?v=1';
const navy='#142d52',gold='#b89139',muted='#52637c',W=1200,H=1697;
const ascii=s=>new TextEncoder().encode(s);
export function jpegPdf(images){
 const pieces=[ascii('%PDF-1.4\n')],offsets=[0];let len=pieces[0].length;
 const add=x=>{pieces.push(x);len+=x.length;};
 const obj=(id,parts)=>{offsets[id]=len;add(ascii(`${id} 0 obj\n`));for(const p of parts)add(typeof p==='string'?ascii(p):p);add(ascii('\nendobj\n'));};
 obj(1,['<< /Type /Catalog /Pages 2 0 R >>']);obj(2,[`<< /Type /Pages /Count ${images.length} /Kids [${images.map((_,i)=>`${3+3*i} 0 R`).join(' ')}] >>`]);
 images.forEach((im,i)=>{const p=3+3*i,img=p+1,content=p+2;obj(p,[`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${content} 0 R >>`]);obj(img,[`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.length} >>\nstream\n`,im,'\nendstream']);const stream='q 595.28 0 0 841.89 0 0 cm /Im0 Do Q\n';obj(content,[`<< /Length ${ascii(stream).length} >>\nstream\n${stream}endstream`]);});
 const xref=len;add(ascii(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));return new Blob(pieces,{type:'application/pdf'});
}
function date(v){try{const d=v?.toDate?v.toDate():v?.seconds?new Date(v.seconds*1000):new Date(v);return v&&Number.isFinite(d.getTime())?new Intl.DateTimeFormat('ar-EG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Cairo'}).format(d):'غير مسجل';}catch{return 'غير مسجل';}}
const image=src=>new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('RECEIPT_IMAGE_FAILED'));i.src=src;});
function paint(c,m,rows,index,count,stamp,logo,qr){
 const fill=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};const line=(x1,y1,x2,y2,color='#dbe2eb',width=2)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
 const txt=(v,x,y,size=25,color=navy,align='right',max=1000,bold=false,dir='rtl')=>{c.direction=dir;c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.font=`${bold?'bold ':''}${size}px Tahoma, Arial, sans-serif`;c.fillText(String(v??''),x,y,max);};
 fill(0,0,W,H,'#fff');c.strokeStyle=navy;c.lineWidth=5;c.strokeRect(22,22,W-44,H-44);fill(24,24,W-48,16,gold);c.globalAlpha=.045;c.drawImage(stamp,260,490,680,680);c.globalAlpha=1;
 c.drawImage(logo,542,57,116,116);txt('أكاديمية زاد المعرفة التعليمية',600,208,43,navy,'center',1020,true);txt('ZAD AL MAAREFA ACADEMY',600,251,21,muted,'center',1000,false,'ltr');fill(75,284,1050,62,navy);txt('إيصال استلام دفعة',600,315,35,'#fff','center',900,true);
 txt('تم اعتماد الدفعة من الإدارة',1110,377,24,'#176348','right',520,true);txt(m.number,90,377,22,navy,'left',480,true,'ltr');line(75,404,1125,404,gold,3);
 const field=(label,value,x,y,dir='rtl')=>{txt(label,x,y,18,muted,'right',500);txt(value,x,y+30,25,navy,'right',500,true,dir);};field('اسم الطالب',m.student,1110,435);field('طريقة الدفع',m.method,550,435);field('تاريخ اعتماد الإدارة',date(m.reviewed),1110,505);field('نوع السداد',m.kind,550,505);field('تاريخ طلب التحويل',date(m.created),1110,575);field('مرجع التحويل',m.reference,550,575);
 fill(75,640,1050,100,navy);txt('المبلغ المستلم والمعتمد',1100,669,24,'#fff','right',490);txt(egp(m.amount),100,691,44,'#f8d578','left',500,true,'ltr');txt(amountWords(m.amount),1100,767,24,navy,'right',1000,true);
 txt('تفاصيل توزيع الدفعة',1100,823,28,navy,'right',800,true);fill(75,850,1050,42,navy);txt('الحصة / التاريخ',1100,871,23,'#fff','right',760,true);txt('المبلغ',100,871,23,'#fff','left',220,true);
 let y=892;if(!rows.length){txt('لا توجد حصص موزعة عليها هذه الدفعة عند الاعتماد.',1100,y+28,23,muted,'right',1000);y+=52;}for(const [i,r] of rows.entries()){if(i%2===0)fill(75,y,1050,38,'#f2f5fa');txt(`${r.name} — ${r.date}`,1100,y+19,23,navy,'right',775);txt(egp(r.amount),100,y+19,22,navy,'left',220,false,'ltr');y+=38;}line(75,y,1125,y,gold,2);
 if(index===count-1){const sy=y+30;txt('إجمالي المخصص للحصص: '+egp(m.allocated),1100,sy,24,navy,'right',1020,true);txt('مقدم أضيف عند الاعتماد: '+egp(m.credit),1100,sy+34,24,navy,'right',1020,true);if(m.mismatch)txt('تنبيه: اختلاف في توزيع المبلغ؛ يرجى مراجعة الإدارة.',1100,sy+63,20,'#a13e2b','right',950,true);}else txt('يتبع في الصفحة التالية',1100,1400,23,muted,'right',1000);
 c.drawImage(stamp,863,1459,183,183);txt('ختم الأكاديمية',955,1640,17,muted,'center',250);const step=Math.floor(180/(qr.length+8)),actual=step*(qr.length+8),qx=90,qy=1475;fill(qx,qy,actual,actual,'#fff');for(let r=0;r<qr.length;r++)for(let j=0;j<qr.length;j++)if(qr[r][j])fill(qx+(j+4)*step,qy+(r+4)*step,step,step,'#000');txt('تحقق بعد تسجيل الدخول',90+actual/2,1653,17,muted,'center',260);
 txt('إيصال إلكتروني معتمد — ليس فاتورة ضريبية',600,1520,23,navy,'center',610,true);txt('المقدم المذكور وقت الاعتماد وليس الرصيد الحالي.',600,1560,19,muted,'center',610);txt(`${index+1} / ${count}`,600,1640,18,muted,'center',200,false,'ltr');
}
export async function receiptPdf(payment,lessonMap=new Map(),student={}){
 const m=receiptModel(payment,lessonMap,student),qr=qrMatrix(receiptLink(m.id,import.meta.url));const [stamp,logo]=await Promise.all([image(new URL('../images/zad-receipt-stamp.png',import.meta.url)),image(new URL('../images/logo.png',import.meta.url))]);const pages=pagesFor(m.rows),images=[];
 for(let i=0;i<pages.length;i++){const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;paint(canvas.getContext('2d'),m,pages[i],i,pages.length,stamp,logo,qr);const b=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PDF_IMAGE_FAILED')),'image/jpeg',.82));images.push(new Uint8Array(await b.arrayBuffer()));}return jpegPdf(images);
}
export function downloadReceipt(blob,id){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`ZAD-${id}.pdf`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
