// Source for the classic, compatibility-targeted Google login bundle.
import {firebaseConfig} from './google-config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js';
import {initializeAuth,GoogleAuthProvider,signInWithPopup,inMemoryPersistence,browserPopupRedirectResolver,signOut} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
const hint=document.getElementById('hint'),btn=document.getElementById('google'),back=document.getElementById('back'),retry=document.getElementById('retry'),help=document.getElementById('help');
const allowed=['com.zadalmarefa.meet.compat','com.zadalmarefa.meet.ten','com.zadalmarefa.meet.plus7','com.zadalmarefa.meet.plus8','com.zadalmarefa.meet.plus10'];
const boot=window.zadGoogleBoot;
let auth,secret,pkg,raw,setupPromise,setupRun=0,busy=false,finished=false;
const safe=b=>btoa(String.fromCharCode.apply(null,b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function text(s){hint.textContent=s}
function failure(s,again){
 boot.ready=true;text(s);help.hidden=false;retry.hidden=!again;btn.disabled=true
}
function timeout(p,ms){
 let id;
 return Promise.race([p,new Promise((_,reject)=>{id=setTimeout(()=>reject(Error('timeout')),ms)})]).then(v=>{clearTimeout(id);return v},e=>{clearTimeout(id);throw e})
}
function parse(){
 if(window.top!==window.self||!window.crypto||!crypto.subtle||!crypto.getRandomValues)throw Error('environment');
 const args=new URLSearchParams(boot.takeRequest().slice(1)),app=args.get('app'),key=args.get('key');
 if(allowed.indexOf(app)<0||!/^[-_a-zA-Z0-9]{43}$/.test(key||''))throw Error('request');
 pkg=app;raw=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
 if(raw.length!==32)throw Error('request')
}
function prepare(){
 if(!setupPromise)setupPromise=(async()=>{
  if(!secret){secret=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']);raw.fill(0);raw=null}
  if(!auth)auth=initializeAuth(initializeApp(firebaseConfig,'androidLogin'),{persistence:inMemoryPersistence,popupRedirectResolver:browserPopupRedirectResolver});
  await auth.authStateReady();
 })().catch(e=>{setupPromise=null;throw e});
 return setupPromise
}
async function setup(){
 const run=++setupRun;btn.disabled=true;retry.hidden=true;help.hidden=true;text('جارٍ تجهيز تسجيل الدخول…');
 try{
  await timeout(prepare(),12000);
  if(run!==setupRun)return;
  boot.ready=true;text('كمّل فقط إذا بدأت تسجيل الدخول بنفسك من تطبيق زاد ميت على هذا الهاتف.');btn.disabled=false;retry.hidden=true
 }catch(e){
  if(run===setupRun)failure('تعذّر تجهيز تسجيل جوجل. راجع الاتصال أو استخدم البريد وكلمة السر داخل التطبيق.',!!raw||!!secret||!!auth)
 }
}
function message(e){
 const code=e&&e.code||'';
 if(code==='auth/popup-blocked')return 'اسمح بالنوافذ المنبثقة في المتصفح ثم اضغط اختيار الحساب مرة أخرى.';
 if(code==='auth/popup-closed-by-user'||code==='auth/cancelled-popup-request')return 'تم إغلاق اختيار الحساب قبل اكتمال الدخول. أعد المحاولة.';
 if(code==='auth/network-request-failed')return 'تعذّر الوصول لخدمة Google. راجع الإنترنت وأعد المحاولة.';
 if(code==='auth/operation-not-supported-in-this-environment'||code==='auth/web-storage-unsupported')return 'المتصفح الحالي لا يدعم تسجيل جوجل. حدّثه أو استخدم البريد وكلمة السر داخل زاد ميت.';
 return 'تعذّر إكمال الدخول. حاول مرة أخرى أو استخدم البريد وكلمة السر في التطبيق.'
}
btn.onclick=async()=>{
 if(!secret||!auth||busy||finished)return;
 busy=true;btn.disabled=true;retry.hidden=true;help.hidden=true;text('جارٍ فتح اختيار حساب Google…');
 try{
  const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
  const result=await signInWithPopup(auth,provider);
  const credential=GoogleAuthProvider.credentialFromResult(result),token=credential&&credential.idToken;
  if(!token||typeof token!=='string')throw Error('missing credential');
  const iv=crypto.getRandomValues(new Uint8Array(12));
  // JWTs are ASCII. Avoid relying on TextEncoder on an old WebView.
  const bytes=Uint8Array.from(token,c=>c.charCodeAt(0));
  const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},secret,bytes));bytes.fill(0);
  const all=new Uint8Array(iv.length+encrypted.length);all.set(iv);all.set(encrypted,iv.length);
  back.href='intent://google/'+safe(all)+'#Intent;scheme=zadmeetlogin;package='+pkg+';end';
  finished=true;btn.hidden=true;back.hidden=false;text('تم اختيار الحساب. اضغط للعودة إلى زاد ميت وإكمال الدخول.');
  setTimeout(()=>{back.removeAttribute('href');back.hidden=true;text('انتهت مهلة الدخول. ارجع للتطبيق واضغط Google من جديد.');help.hidden=false},120000)
 }catch(e){text(message(e));btn.disabled=false;help.hidden=false}
 finally{busy=false;await signOut(auth).catch(()=>{})}
};
try{parse();window.zadGoogleRetry=()=>{if(!finished&&!busy)setup()};setup()}catch(e){
 failure(e.message==='environment'?'المتصفح لا يدعم الاتصال الآمن اللازم لتسجيل الدخول. ارجع للتطبيق وحدّث المتصفح.':'ارجع إلى تطبيق زاد ميت وافتح تسجيل الدخول من زر Google من جديد.',false)
}
