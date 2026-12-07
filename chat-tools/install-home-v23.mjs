import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const get=p=>fs.readFile(path.join(root,p),'utf8');const changes=new Map();
const put=(p,t)=>changes.set(p,t);const once=(s,a,b)=>{if(s.includes(b))return s;if(s.split(a).length!==2)throw Error('Unexpected source: '+a.slice(0,90));return s.replace(a,b);};
const scriptTag=(file,version,prefix='assets/')=>`<script type="module" src="${prefix}${file}?v=${version}"></script>`;
function integrate(html,file,version,prefix='assets/'){const rx=new RegExp(`<script\\b[^>]*src=["'][^"']*assets/${file.replace('.','\\.')}(?:\\?[^"']*)?["'][^>]*>\\s*</script>`,'gi');if(html.includes(scriptTag(file,version,prefix))&&[...html.matchAll(rx)].length===1)return html;html=html.replace(rx,'');if(!/<\/body>/i.test(html))throw Error('Missing body');return html.replace(/<\/body>/i,scriptTag(file,version,prefix)+'\n</body>');}
let home=await get('index.html');
// Remove precisely the self-contained legacy reception script, not other inline scripts.
let n=0;home=home.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,block=>{if(block.includes("root.id='zad-reception'")&&block.includes('function reply(q)')){n++;return '';}return block;});
if(n>1||home.includes('zad-help-launch')||home.includes('zad-reception'))throw Error('Unexpected legacy help markup; inspect index.html');
home=integrate(integrate(home,'push-settings.js','3-home'),'chat-panel.js','2.3-home');
home=home.replace(/(?<!await window\.zadPushBeforeLogout\?\.\(\);)await signOut\(auth\);location.href='\.\/index\.html'/g,"await window.zadPushBeforeLogout?.();await signOut(auth);location.href='./index.html'");put('index.html',home);
for(const role of ['student','teacher','admin']){const p=`dashboard/${role}/index.html`;let h=await get(p);if(!h.includes('assets/chat-panel.js')||!h.includes('assets/push-settings.js'))throw Error('Chat/push update required: '+role);h=integrate(integrate(h,'push-settings.js','3-home','../../assets/'),'chat-panel.js','2.3-home','../../assets/');put(p,h);}
let chat=await get('assets/chat-panel.js');
if(!chat.includes('5 ميجابايت'))throw Error('Chat V2.2 required');
if(!chat.includes('const onHomePage=')){
 chat=once(chat,"const launch=button('💬 المحادثات',()=>openChat(),'zc-launch zc-btn');launch.hidden=true;",`const projectRoot=new URL('../',import.meta.url);const onHomePage=[projectRoot.pathname,projectRoot.pathname+'index.html'].includes(location.pathname);let authReady=false;const launch=button('💬 المحادثات',()=>{if(!authReady)return;if(!user&&onHomePage){try{sessionStorage.setItem('zad-chat-after-login','1');}catch{}location.href=new URL('login/index.html',projectRoot).href;return;}openChat();},'zc-launch zc-btn');launch.hidden=true;`);
 chat=once(chat,'launch.hidden=!u||preview;clearTimeout(timer);','authReady=true;launch.hidden=preview||(!u&&!onHomePage);clearTimeout(timer);');
 chat=once(chat,"if(!autoOpen&&new URL(location.href).searchParams.get('chat')==='1'){autoOpen=true;openChat();}",`let requested=false;try{requested=sessionStorage.getItem('zad-chat-after-login')==='1';if(requested)sessionStorage.removeItem('zad-chat-after-login');}catch{}if(!autoOpen&&(requested||new URL(location.href).searchParams.get('chat')==='1')){autoOpen=true;openChat();if(requested)loadContacts(true);}`);
}put('assets/chat-panel.js',chat);
let push=await get('assets/push-settings.js');
if(!push.includes('showPushConsent')){
 push="import {getChoice,setChoice,canSubscribe,showPushConsent} from './push-consent.js?v=1';\n"+push;
 push=once(push,"const key='zad-push-device-v1';const root=new URL('../',import.meta.url);","const key='zad-push-device-v1';const root=new URL('../',import.meta.url);const onHomePage=[root.pathname,root.pathname+'index.html'].includes(location.pathname);let consentRunning=false;");
 push=once(push,'ui.hidden=!user;','ui.hidden=!user||onHomePage;');
 push=once(push,"if(Notification.permission!=='granted')throw new Error('PERMISSION_DENIED');await init();","if(Notification.permission!=='granted')throw new Error('PERMISSION_DENIED');setChoice('allow');await init();");
 push=once(push,"await revoke();info('تم إيقاف الإشعارات على هذا الجهاز.');","setChoice('deny');await revoke();info('تم إيقاف الإشعارات على هذا الجهاز.');");
 // Current account/device data remains private. Existing subscribed devices may choose deny and revoke.
 push=once(push,"mount();const pushTab=",`async function applyConsent(){if(consentRunning||working||!user)return;const choice=getChoice(),d=load();consentRunning=true;try{if(choice==='deny'&&d?.uid===user.uid){await act(()=>revoke());return;}if(canSubscribe(choice,window.Notification?.permission)&&(!d?.enabled||d.uid!==user.uid)){await act(()=>enable(false));}}finally{consentRunning=false;}}\nfunction offerConsent(){showPushConsent(async(choice,permission)=>{if(choice==='deny'){if(load())await act(()=>revoke());}else if(permission==='granted'){await applyConsent();}else if(user){info('لم يتم منح إذن المتصفح. يمكنك تغييره لاحقًا من إعدادات الجهاز.');}});}\nmount();if(onHomePage)offerConsent();const pushTab=`);
 push=once(push,"else if(u&&d?.enabled&&Date.now()-(d.updated||0)>86400000)","else if(u&&d?.enabled&&getChoice()==='allow'&&window.Notification?.permission==='granted'&&Date.now()-(d.updated||0)>86400000)");
 const end="render();});";if(!push.endsWith(end+'\n')&&!push.endsWith(end))throw Error('Unexpected push auth callback');
 push=push.trimEnd().slice(0,-end.length)+"render();if(onHomePage||u)offerConsent();if(u){await applyConsent();}});\n";
}put('assets/push-settings.js',push);
// Remove the Gemini endpoint while retaining the independent library metadata endpoint.
let server=await get('server.js');if(server.includes('GoogleGenAI')){const a=server.indexOf('// Real catalogue extracted'),b=server.indexOf('const SERVICE_INFO');if(a<0||b<a||!server.slice(a,b).includes('/api/library-search'))throw Error('Unknown server structure');server=`import express from "express";\nimport fs from "node:fs";\nimport path from "node:path";\nimport {fileURLToPath} from "node:url";\nimport {createPublicLibrarySearch} from "./server/library-search.js";\nconst app=express();\napp.disable("x-powered-by");\n`+server.slice(a,b)+'\nexport default app;\n';}if(server.includes('/api/chat'))throw Error('Legacy AI endpoint remains');put('server.js',server);
let local=await get('local-server.js');local=local.replace(/^\s*if \(!process\.env\.GEMINI_API_KEY\).*$/m,'');put('local-server.js',local);
let site=await get('scripts/site-files.mjs');site=site.replace("'chatbot.js',",'');if(!site.includes("normalized === 'chatbot.js'"))site=once(site,"  if (normalized === '.nojekyll') return true;","  if (normalized === 'chatbot.js' || normalized === 'chatbot-enhanced.css') return false;\n  if (normalized === '.nojekyll') return true;");put('scripts/site-files.mjs',site);
let pkg=JSON.parse(await get('package.json'));if(pkg.main==='chatbot.js')pkg.main='local-server.js';if(pkg.dependencies)delete pkg.dependencies['@google/genai'];put('package.json',JSON.stringify(pkg,null,2)+'\n');
let lock=JSON.parse(await get('package-lock.json'));if(lock.packages?.['']?.dependencies)delete lock.packages[''].dependencies['@google/genai'];if(lock.packages)delete lock.packages['node_modules/@google/genai'];put('package-lock.json',JSON.stringify(lock,null,2)+'\n');
// Obsolete UI tests are replaced by tests of the retired endpoint; metadata security tests stay intact.
let test=await get('tests/server-library-search.test.mjs');if(test.includes("const browserSource=")){const a=test.indexOf('const browserSource='),b=test.indexOf("test('Actual server-only",a);if(b<a)throw Error('Unexpected legacy test');test=test.slice(0,a)+`test('Legacy AI endpoint and client are retired',async()=>{const source=await readFile(new URL('../server.js',import.meta.url),'utf8');assert.doesNotMatch(source,/GoogleGenAI|GEMINI_API_KEY|\\/api\\/chat/);});\n`+test.slice(b);test=test.replace('assert.ok(sourceURL(row.url))','assert.match(row.url,/^(?:sections|store)\\/[A-Za-z0-9_/-]+\\.html(?:[?#].*)?$/)');test=test.replace("import vm from 'node:vm';\n",'');}put('tests/server-library-search.test.mjs',test);
let ignore=await get('.gitignore');if(!ignore.split(/\r?\n/).includes('.zad-home-v23-backup/'))ignore=ignore.trimEnd()+'\n\n.zad-home-v23-backup/\n';put('.gitignore',ignore);
// Write only after validating all source anchors. Preserve local originals outside published directories.
const backup=path.join(root,'.zad-home-v23-backup');await fs.mkdir(backup,{recursive:true});let count=0;
for(const [p,next] of changes){const before=await get(p);if(before===next)continue;const dest=path.join(backup,p);await fs.mkdir(path.dirname(dest),{recursive:true});try{await fs.writeFile(dest,before,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}await fs.writeFile(path.join(root,p),next);count++;}
for(const p of ['chatbot.js','chatbot-enhanced.css']){try{const before=await fs.readFile(path.join(root,p));try{await fs.writeFile(path.join(backup,p),before,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}await fs.unlink(path.join(root,p));count++;}catch(e){if(e.code!=='ENOENT')throw e;}}
console.log('Home V2.3 installed. Changed '+count+' files. Chat and push services unchanged.');
