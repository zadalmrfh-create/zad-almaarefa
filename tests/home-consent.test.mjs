import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {needsChoice,canSubscribe,getChoice,setChoice,showPushConsent} from '../assets/push-consent.js';
import {isPublicFile} from '../scripts/site-files.mjs';
test('explicit decision is required once; browser permission alone cannot subscribe',()=>{
 for(const choice of ['',null,'unexpected'])assert.equal(needsChoice(choice),true);
 for(const choice of ['allow','deny'])assert.equal(needsChoice(choice),false);
 for(const p of ['default','denied','unsupported',undefined])assert.equal(canSubscribe('allow',p),false);
 assert.equal(canSubscribe('deny','granted'),false);assert.equal(canSubscribe('','granted'),false);assert.equal(canSubscribe('allow','granted'),true);
});
test('dialog blocks escape, rejects without permission prompt, and allow invokes native permission only on click',async()=>{
 const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
 let requests=0,active=null,decision;
 globalThis.window={Notification:{permission:'default'}};globalThis.Notification=window.Notification;Notification.requestPermission=async()=>{requests++;return 'granted';};
 const make=tag=>{const handlers={};return {tag,handlers,addEventListener:(name,fn)=>handlers[name]=fn,setAttribute(){},remove(){if(active===this)active=null;},showModal(){active=this;},close(){},querySelectorAll(){return this.buttons||=[];},querySelector(sel){return (this.map||={})[sel]||=((this.buttons||=[]).push(make('button')),this.buttons.at(-1));}};};
 globalThis.document={getElementById:()=>active,createElement:make,head:{append(){}},body:{append(){}}};
 setChoice('');showPushConsent((...v)=>{decision=v;});assert.ok(active);assert.equal(requests,0);let blocked=false;active.handlers.cancel({preventDefault(){blocked=true;}});assert.equal(blocked,true);
 active.querySelector('[data-deny]').handlers.click();await new Promise(r=>setImmediate(r));assert.equal(requests,0);assert.deepEqual(decision,['deny','unsupported']);assert.equal(getChoice(),'deny');assert.equal(active,null);showPushConsent(()=>{});assert.equal(active,null);
 setChoice('');showPushConsent((...v)=>{decision=v;});assert.equal(requests,0);active.querySelector('[data-allow]').handlers.click();await new Promise(r=>setImmediate(r));assert.equal(requests,1);assert.deepEqual(decision,['allow','granted']);assert.equal(getChoice(),'allow');assert.equal(active,null);
});
test('home and all dashboards load the same chat and consent; old assistant is excluded',async()=>{
 const versions=new Map();
 for(const p of ['index.html','dashboard/admin/index.html','dashboard/student/index.html','dashboard/teacher/index.html']){
  const s=await fs.readFile(new URL('../'+p,import.meta.url),'utf8');
  const page=new URL(p,'https://academy.example/zad-almaarefa/');
  const scripts=[...s.matchAll(/<script\b[^>]*>/gi)].map(([tag])=>({
   tag,src:tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1]
  })).filter(x=>x.src);
  for(const name of ['chat-panel.js','push-settings.js']){
   const found=scripts.filter(x=>new URL(x.src,page).pathname.endsWith('/'+name));
   assert.equal(found.length,1,p+' must load '+name+' exactly once');
   const {tag,src}=found[0],url=new URL(src,page);
   assert.match(tag,/\btype\s*=\s*["']module["']/i,p+' must use a module');
   assert.equal(url.origin,page.origin,p+' must use the local script');
   assert.equal(url.pathname,'/zad-almaarefa/assets/'+name,p+' must load the shared script');
   assert.match(url.search,/^\?v=[A-Za-z0-9._-]+$/,p+' must specify one cache version');
   if(versions.has(name))assert.equal(url.search,versions.get(name),p+' must load the same '+name+' version');
   else versions.set(name,url.search);
  }
  assert.doesNotMatch(s,/zad-help-launch|zad-reception|chatbot\.js/);
 }
 const push=await fs.readFile(new URL('../assets/push-settings.js',import.meta.url),'utf8');
 assert.match(push,/from ['"]\.\/push-consent\.js(?:\?v=[^'"]+)?['"]/);
 assert.match(push,/showPushConsent\s*\(/);
 assert.equal(isPublicFile('chatbot.js'),false);assert.equal(isPublicFile('chatbot-enhanced.css'),false);assert.equal(isPublicFile('assets/push-consent.js'),true);
 const s=await fs.readFile(new URL('../server.js',import.meta.url),'utf8');assert.doesNotMatch(s,/GoogleGenAI|\/api\/chat/);assert.match(s,/\/api\/library-search/);
});
