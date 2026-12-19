import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';import {tmpdir} from 'node:os';import {spawn} from 'node:child_process';
const binary=['/usr/bin/google-chrome','/usr/lib/chromium/chromium','/tmp/chrome-headless-shell-linux64/chrome-headless-shell'].find(existsSync);
for(const dir of ['dashboard/meet','plus8/assets','plus10/assets'])test('shared platform chat client: '+dir,{skip:!binary||!existsSync(dir+"/meet-chat.js"),timeout:30000},async()=>{
 const source=readFileSync(dir+'/meet-chat.js','utf8');
 assert.match(source,/chatRequest\(CHAT_API,path,body/);assert.match(readFileSync(dir+'/chat-config.js','utf8'),/https:\/\/zad-chat\.maleksameh121\.workers\.dev/);
 const root=mkdtempSync(join(tmpdir(),'zad-chat-smoke-'));let sent=false,ok,fail,errors=0;const result=new Promise((r,j)=>{ok=r;fail=j});
 const thread={id:'assigned-thread',name:'Teacher',role:'teacher',count:1};
 const historic={id:1,sender:'teacher',body:'Previous platform message',created:Date.now()};
 const server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost');const path=u.pathname;
  const js=x=>{res.setHeader('Content-Type','text/javascript');res.end(x)};
  if(path==='/meet-chat.js')return js(source.replace(/import \{auth\} from '[^']+'/,"import {auth} from './mock-auth.js'").replace(/import \{onAuthStateChanged\} from '[^']+'/,"import {onAuthStateChanged} from './mock-auth.js'"));
  if(path==='/mock-auth.js')return js("export const auth={currentUser:{uid:'student',getIdToken:async()=> 'fixture-token'}};export const onAuthStateChanged=(a,f)=>queueMicrotask(()=>f(a.currentUser));");
  if(path==='/chat-transport.mjs')return js(readFileSync(dir+'/chat-transport.mjs','utf8'));
  if(path==='/meet.css'){res.setHeader('Content-Type','text/css');return res.end(readFileSync(dir+'/meet.css'))}
  if(path==='/chat-config.js')return js("export const CHAT_API=location.origin+'/api';");
  if(path.startsWith('/api/')){
   assert.equal(req.headers.authorization,'Bearer fixture-token');
   let raw='';for await(const s of req)raw+=s;const body=JSON.parse(raw);
   if(path==='/api/sync'&&errors++<2){res.statusCode=503;res.setHeader('Content-Type','application/json');return res.end('{"error":"CHAT_UNAVAILABLE"}')}
   if(path==='/api/send'){assert.equal(body.id,thread.id);assert.equal(body.text,'From Meet');sent=true;}
   if(path==='/api/messages')assert.equal(body.id,thread.id);
   const messages=[historic,...(sent?[{id:2,sender:'student',body:'From Meet',created:Date.now()}]:[])];
   res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({ok:true,id:2,threads:[thread],messages,peerRead:1,peerDelivered:1,more:false}))
  }
  if(path==='/done'){u.searchParams.has('error')?fail(Error(u.searchParams.get('error')+' requests='+errors)):ok();return res.end()}
  res.setHeader('Content-Type','text/html; charset=utf-8');
  const native=dir!=='dashboard/meet'?'<script>window.Zad={chatRequest(id,path,token,body){fetch("/api"+path,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body}).then(async r=>zadChatResponse(id,r.status,0,1,await r.text()),()=>zadChatResponse(id,0,0,1,JSON.stringify({error:"CHAT_NETWORK"})));return true}}</script>':'';
  res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/meet.css"><body class="night"><main style="width:320px;max-width:100%"><div class="meetNav"><button>الحصص والفصول</button><button>تقويم الحصص</button><button>الواجبات</button><span id="platformChat"></span></div></main>'+native+'<script type="module" src="/meet-chat.js"></script><script>window.onload=async()=>{let step="launch";const wait=async f=>{for(let i=0;i<100;i++){if(f())return;await new Promise(r=>setTimeout(r,100))}throw Error("chat wait timeout "+step+" "+document.visibilityState+" "+document.querySelector(".zc-threads")?.textContent+" "+document.querySelector(".zc-status")?.textContent+" "+document.querySelector(".zc-messages")?.textContent)};try{await wait(()=>document.querySelector(".zc-launch:not([hidden])"));const launch=document.querySelector(".zc-launch"),rect=launch.getBoundingClientRect(),nav=document.querySelector(".meetNav").getBoundingClientRect();if(getComputedStyle(launch).position!=="static"||rect.left<nav.left-1||rect.right>nav.right+1||rect.width<80)throw Error("chat button clipped");step="initial failure";await wait(()=>document.querySelector(".zc-threads").textContent.includes("تعذّر تحميل"));launch.click();step="open failure";await wait(()=>document.querySelector(".zc-dialog").open&&document.querySelector(".zc-threads").textContent.includes("تعذّر تحميل"));[...document.querySelectorAll(".zc-dialog button")].find(b=>b.textContent==="إعادة المحاولة").click();step="manual recovery";await wait(()=>document.querySelector(".zc-thread"));document.querySelector(".zc-thread").click();step="load history";await wait(()=>document.querySelector(".zc-messages").textContent.includes("Previous platform message"));document.querySelector(".zc-composer textarea").value="From Meet";document.querySelector(".zc-send").click();step="send";await wait(()=>document.querySelector(".zc-messages").textContent.includes("From Meet"));fetch("/done")}catch(e){fetch("/done?error="+encodeURIComponent(e.message))}}</script>')

 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const child=spawn(binary,[...(binary.startsWith('/tmp/')?['--no-sandbox']:[]),'--headless','--window-size=360,800','--disable-dev-shm-usage','--user-data-dir='+root,'http://127.0.0.1:'+server.address().port],{stdio:'ignore'});
 const timer=setTimeout(()=>fail(Error('browser timed out')),20000);
 try{await result;assert(sent)}finally{clearTimeout(timer);child.kill();server.closeAllConnections();server.close();rmSync(root,{recursive:true,force:true,maxRetries:3})}
})
