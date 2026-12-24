import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
const chrome=[process.env.MEET_CHROME,'/usr/bin/google-chrome','/usr/lib/chromium/chromium','/tmp/zad-chrome/chrome-headless-shell-linux64/chrome-headless-shell'].filter(Boolean).find(existsSync);
async function scenario(){
 const {createReportUI}=await import('./report-ui.js');
 const now=Date.now(),teacher={uid:'t',name:'المعلم',role:'teacher',present:3600000,first:now-3600000,last:now,returns:0,disconnects:0,late:0,status:'present',quality:{samples:10,weak:1,metrics:{rtt:{avg:80}}}},student={uid:'s',name:'طالب تجريبي',role:'student',present:3000000,shared:3000000,first:now-3000000,last:now,returns:1,disconnects:1,late:600000,status:'present',quality:{samples:9,weak:3,metrics:{rtt:{avg:210},audioLoss:{avg:5},videoLoss:{avg:12}}}},absent={uid:'x',name:'طالب غائب',role:'student',status:'absent',present:0,quality:null};
 const rows=[{id:'room',title:'القرآن الكريم',teacher:'المعلم',start:now-3600000,end:now,ended:now,started:now-3600000,smartReport:{version:1,held:true,people:[teacher,student,absent]}}];
 const context={uid:'admin',role:'admin',rows,now,authenticated:true};
 const root=document.getElementById('root');
 const privateCalls=[];const ui=createReportUI(root,()=>context,async uid=>{privateCalls.push(uid);return uid==='s'?{room:{state:'partial',due:7500,cash:0,advance:5000,remaining:2500}}:{}},()=>{});
 ui.open();const btn=t=>[...root.querySelectorAll('button')].find(b=>b.textContent===t);
 if(!root.innerText.includes('طالب غائب')||!root.innerText.includes('فقد الفيديو'))throw Error('render '+root.innerText.slice(0,1000));
 btn('تحديث حالة الدفع').click();for(let i=0;i<100&&!root.innerText.includes('مدفوعة جزئيًا');i++)await new Promise(r=>setTimeout(r,20));
 if(!root.innerText.includes('50.00')||privateCalls.length!==2)throw Error('finance');
 const search=root.querySelector('input[type=search]');search.value='تجريبي';search.dispatchEvent(new Event('input'));if(root.innerText.includes('طالب غائب'))throw Error('search');search.value='';search.dispatchEvent(new Event('input'));
 const {exportRows,selection}=await import('./report-model.mjs'),{xlsx,pdf}=await import('./report-export.mjs');
 const output=exportRows(selection(rows,'admin',now,7),new Map(),'admin');
 const x=await xlsx(output).arrayBuffer(),p=await (await pdf(output,'اختبار تقرير','اختبار البيانات')).arrayBuffer();
 await fetch('xlsx',{method:'POST',body:x});await fetch('pdf',{method:'POST',body:p});
 if(document.documentElement.scrollWidth>innerWidth+2)throw Error('mobile report width');
 // Android bridge supports actual PDF and Excel-compatible CSV, with all bytes.
 let nativeBytes=0,nativeKind;window.Zad={save(op,val){if(op==='start')nativeKind=val;if(op==='write')nativeBytes+=atob(val).length;return true}};
 const native=createReportUI(root,()=>context,async()=>{},()=>{});native.open();
 btn('Excel (CSV)').click();for(let i=0;i<100&&!nativeBytes;i++)await new Promise(r=>setTimeout(r,10));if(nativeKind!=='csv'||nativeBytes<100)throw Error('native CSV');
 context.role='student';context.uid='s';context.rows=[{...rows[0],smartReport:{version:1,held:true,people:[student]}}];native.open();
 if(root.innerText.includes('طالب غائب')||btn('تحديث حالة الدفع').hidden!==true)throw Error('student privacy');
 return {ok:true}
}
test('responsive reports UI, finance, PDF/XLSX and Android export',{skip:!chrome,timeout:30000},async()=>{
 const key=randomUUID(),dir=mkdtempSync(join(tmpdir(),'zad-report-'));let finish,fail;
 const result=new Promise((a,b)=>{finish=a;fail=b});const outputs={};
 const server=createServer(async(req,res)=>{
  const f=new URL(req.url,'http://localhost').pathname.split('/').pop();
  if(['xlsx','pdf','result'].includes(f)){const chunks=[];for await(const c of req)chunks.push(c);const data=Buffer.concat(chunks);if(f==='result'){const r=JSON.parse(data);r.error?fail(Error(r.error)):finish(r)}else outputs[f]=data;return res.end()}
  if(f==='index.html'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="meet.css"><main id="root"></main><script type="module">('+scenario.toString()+')().then(r=>fetch("result",{method:"POST",body:JSON.stringify(r)}),e=>fetch("result",{method:"POST",body:JSON.stringify({error:e.message})}))</script>')}
  if(['report-ui.js','report-model.mjs','report-export.mjs','time.mjs','meet.css'].includes(f)){res.setHeader('Content-Type',f.endsWith('.css')?'text/css':'text/javascript');return res.end(readFileSync('dashboard/meet/'+f))}
  res.writeHead(404);res.end()
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const child=spawn(chrome,['--no-sandbox','--headless','--disable-dev-shm-usage','--window-size=390,840','--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port+'/'+key+'/index.html'],{stdio:'ignore'});
 child.on('error',fail);child.on('exit',c=>fail(Error('browser exited '+c)));
 const timer=setTimeout(()=>fail(Error('browser report timed out')),25000);
 try{assert.deepEqual(await result,{ok:true});assert.ok(outputs.xlsx?.length>1000);assert.ok(outputs.pdf?.length>10000);if(process.env.MEET_REPORT_OUTPUT){const {writeFileSync}=await import('node:fs');for(const [f,data] of Object.entries(outputs))writeFileSync(process.env.MEET_REPORT_OUTPUT+'.'+f,data)}}finally{clearTimeout(timer);child.kill();server.closeAllConnections();server.close();await new Promise(r=>child.once('exit',r));rmSync(dir,{recursive:true,force:true})}
});
