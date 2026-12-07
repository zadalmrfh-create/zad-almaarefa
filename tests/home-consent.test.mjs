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
 for(const p of ['index.html','dashboard/admin/index.html','dashboard/student/index.html','dashboard/teacher/index.html']){const s=await fs.readFile(new URL('../'+p,import.meta.url),'utf8');assert.equal((s.match(/assets\/chat-panel\.js\?v=2\.3-home/g)||[]).length,1);assert.equal((s.match(/assets\/push-settings\.js\?v=2\.4-preview/g)||[]).length,1);assert.doesNotMatch(s,/zad-help-launch|zad-reception|chatbot\.js/);}
 assert.equal(isPublicFile('chatbot.js'),false);assert.equal(isPublicFile('chatbot-enhanced.css'),false);assert.equal(isPublicFile('assets/push-consent.js'),true);
 const s=await fs.readFile(new URL('../server.js',import.meta.url),'utf8');assert.doesNotMatch(s,/GoogleGenAI|\/api\/chat/);assert.match(s,/\/api\/library-search/);
});
