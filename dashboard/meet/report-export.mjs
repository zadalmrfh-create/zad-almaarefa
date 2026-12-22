import {attendanceCSV} from './time.mjs?v=33';
const encoder=new TextEncoder(),bytes=x=>typeof x==='string'?encoder.encode(x):x;
const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const bin=(size,write)=>{const a=new Uint8Array(size);write(new DataView(a.buffer));return a};
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0});
const crc32=a=>{let n=0xffffffff;for(const b of a)n=(n>>>8)^crcTable[(n^b)&255];return(n^0xffffffff)>>>0};
// Store-only ZIP, UTF-8 filenames. Spreadsheet strings are inline strings, never formulas.
export function zipFiles(entries){
 let offset=0,total=0;const files=[],central=[];
 for(const [name,data] of entries){
  const n=bytes(name),d=bytes(data),crc=crc32(d);
  const local=bin(30,v=>{v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,d.length,true);v.setUint32(22,d.length,true);v.setUint16(26,n.length,true)});
  const dir=bin(46,v=>{v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint16(14,33,true);v.setUint32(16,crc,true);v.setUint32(20,d.length,true);v.setUint32(24,d.length,true);v.setUint16(28,n.length,true);v.setUint32(42,offset,true)});
  files.push(local,n,d);central.push(dir,n);offset+=local.length+n.length+d.length;total+=dir.length+n.length
 }
 const end=bin(22,v=>{v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,total,true);v.setUint32(16,offset,true)});
 return new Blob([...files,...central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
function column(n){let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s}
export function xlsx(rows){
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const sheet='<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+rows[0].length+'" width="23" customWidth="1"/></cols><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>{
  const ref=column(j)+(i+1);return typeof v==='number'&&Number.isFinite(v)?'<c r="'+ref+'"><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'
 }).join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:'+column(rows[0].length-1)+rows.length+'"/></worksheet>';
 return zipFiles([
 ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
 ['_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
 ['xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="تقارير الحصص" sheetId="1" r:id="rId1"/></sheets></workbook>'],
 ['xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
 ['xl/worksheets/sheet1.xml',sheet]])
}
export const csv=rows=>new Blob([attendanceCSV(rows)],{type:'text/csv;charset=utf-8'});
// Actual multi-page PDF, using browser shaping for Arabic instead of broken PDF font glyphs.
export function pdfImages(images){
 const parts=[],offsets=[0];let pos=0;
 function append(s){const b=bytes(s);parts.push(b);pos+=b.length}
 function object(n,...v){offsets[n]=pos;append(n+' 0 obj\n');v.forEach(append);append('\nendobj\n')}
 append('%PDF-1.4\n%ZadMeet\n');
 object(1,'<< /Type /Catalog /Pages 2 0 R >>');
 object(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 images.forEach(({data,width,height},i)=>{
  const page=3+i*3,img=page+1,content=page+2;
  object(page,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im '+img+' 0 R >> >> /Contents '+content+' 0 R >>');
  object(img,'<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+data.length+' >>\nstream\n',data,'\nendstream');
  const stream='q\n595 0 0 842 0 0 cm\n/Im Do\nQ\n';object(content,'<< /Length '+stream.length+' >>\nstream\n',stream,'endstream')
 });
 const start=pos;append('xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'})
}
export async function pdf(rows,subtitle,caption){
 const width=1190,height=1684,margin=65,canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d'),pages=[];let y=0,num=0;
 function header(){
  ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.fillStyle='#132c40';ctx.fillRect(0,0,width,150);ctx.direction='rtl';ctx.textAlign='right';
  ctx.fillStyle='#fff';ctx.font='bold 38px Arial, sans-serif';ctx.fillText('زاد ميت | تقرير الحصص',width-margin,62);
  ctx.font='25px Arial, sans-serif';ctx.fillText(subtitle,width-margin,110);y=190;num++
 }
 function lines(text,max){
  const result=[];let current='';
  for(const word of String(text).split(/\s+/)){const w=current?current+' '+word:word;if(ctx.measureText(w).width>max&&current){result.push(current);current=word}else current=w}
  if(current)result.push(current);return result
 }
 async function flush(){ctx.fillStyle='#546779';ctx.font='22px Arial, sans-serif';ctx.fillText('زاد المعرفة • تقرير '+num,width-margin,height-40);const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.87));if(!blob)throw Error('PDF');pages.push({data:new Uint8Array(await blob.arrayBuffer()),width,height});header()}
 header();ctx.font='24px Arial, sans-serif';
 for(const row of rows.slice(1)){
  // Each participant card carries every column; long fields wrap, never overlap.
  const groups=[];
  for(let i=0;i<row.length;i+=3)groups.push(row.slice(i,i+3).map((v,j)=>rows[0][i+j]+': '+(v===''?'—':v)).join('   |   '));
  const ls=groups.flatMap(v=>lines(v,width-margin*2-35)),h=ls.length*35+35;
  if(y+h>height-90&&y>190)await flush();
  ctx.fillStyle='#eef4f5';ctx.fillRect(margin,y,width-margin*2,h);ctx.fillStyle='#132c40';ctx.font='24px Arial, sans-serif';
  let lineY=y+35;for(const l of ls){ctx.fillText(l,width-margin-18,lineY,width-margin*2-35);lineY+=35}y+=h+14
 }
 if(caption){ctx.font='22px Arial, sans-serif';const ls=lines(caption,width-margin*2);if(y+ls.length*30>height-90)await flush();ctx.fillStyle='#546779';for(const l of ls){ctx.fillText(l,width-margin,y+26);y+=30}}
 await flush();canvas.width=canvas.height=1;return pdfImages(pages)
}
export async function saveReport(blob,kind,name){
 // Native save bridge already supports PDFs and UTF-8 Excel-compatible CSV.
 if(window.Zad?.save){
  const data=new Uint8Array(await blob.arrayBuffer());
  if(!Zad.save('start',kind))throw Error('save');
  try{for(let i=0;i<data.length;i+=8192)if(!Zad.save('write',btoa(String.fromCharCode(...data.slice(i,i+8192)))))throw Error('write');if(!Zad.save('done',''))throw Error('done')}catch(e){Zad.save('cancel','');throw e}
 }else{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name+'.'+kind;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}
}
