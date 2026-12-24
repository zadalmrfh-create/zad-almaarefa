import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=f=>readFileSync('dashboard/meet/'+f,'utf8');
test('Android Google handoff is a locally bundled classic script with an early recovery path',()=>{
 const html=read('google.html'),boot=read('google-boot.js'),source=read('google.js');
 assert.match(html,/<script src="google-boot\.js\?v=59"><\/script><script defer src="google-compat\.js\?v=59">/);
 assert.doesNotMatch(html,/type="module"/);
 assert.match(boot,/history\.replaceState/);
 assert.match(boot,/takeRequest:function\(\)/);
 assert.match(source,/persistence:inMemoryPersistence/);
 assert.match(source,/crypto\.subtle\.encrypt\(\{name:'AES-GCM',iv\}/);
 assert.match(source,/intent:\/\/google\//);
 assert.doesNotMatch(source,/localStorage|sessionStorage/);
});
test('boot scrubs the one-time request and visibly recovers if the bundle never loads',()=>{
 const nodes={hint:{textContent:'جارٍ تجهيز تسجيل الدخول…'},help:{hidden:true},retry:{hidden:true}};
 const timers=[],historyCalls=[];
 const window={Promise,addEventListener(){}};
 runInNewContext(read('google-boot.js'),{window,Promise,Object,document:{getElementById:id=>nodes[id]},
  location:{hash:'#app=com.zadalmarefa.meet.plus8&key=fixture',pathname:'/google.html',search:''},
  history:{replaceState:(...args)=>historyCalls.push(args)},setTimeout:fn=>timers.push(fn)});
 assert.deepEqual(historyCalls[0],[null,'','/google.html']);
 assert.match(window.zadGoogleBoot.takeRequest(),/plus8/);
 assert.equal(window.zadGoogleBoot.takeRequest(),'');
 timers[0]();
 assert.match(nodes.hint.textContent,/تعذّر/);
 assert.equal(nodes.help.hidden,false);
 assert.equal(nodes.retry.hidden,true);
});
