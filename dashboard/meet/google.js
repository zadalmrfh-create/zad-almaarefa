import {firebaseConfig} from './identity.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,setPersistence,inMemoryPersistence,signOut} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
const args=new URLSearchParams(location.hash.slice(1)),pkg=args.get('app'),key=args.get('key');
history.replaceState(null,'',location.pathname);
const hint=document.getElementById('hint'),btn=document.getElementById('google'),back=document.getElementById('back');
const safe=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
async function setup(){
 if(window.top!==window.self||!['com.zadalmarefa.meet.compat','com.zadalmarefa.meet.ten','com.zadalmarefa.meet.plus7','com.zadalmarefa.meet.plus8','com.zadalmarefa.meet.plus10'].includes(pkg)||!/^[-_a-zA-Z0-9]{43}$/.test(key||''))throw Error();
 const raw=Uint8Array.from(atob(key.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0));
 const secret=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']);
 const auth=getAuth(initializeApp(firebaseConfig,'androidLogin'));
 await setPersistence(auth,inMemoryPersistence);
 hint.textContent='كمّل فقط إذا بدأت تسجيل الدخول بنفسك من تطبيق زاد ميت على هذا الهاتف.';
 btn.disabled=false;
 btn.onclick=async()=>{
  btn.disabled=true;
  try{
   const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
   const result=await signInWithPopup(auth,provider);
   const token=GoogleAuthProvider.credentialFromResult(result)?.idToken;
   if(!token)throw Error();
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},secret,new TextEncoder().encode(token));
   const payload=safe(new Uint8Array([...iv,...new Uint8Array(data)]));
   back.href='intent://google/'+payload+'#Intent;scheme=zadmeetlogin;package='+pkg+';end';
   btn.hidden=true;back.hidden=false;hint.textContent='تم اختيار الحساب. اضغط للعودة إلى زاد ميت وإكمال الدخول.';
   setTimeout(()=>{back.removeAttribute('href');back.hidden=true;hint.textContent='ابدأ تسجيل الدخول من التطبيق مرة أخرى.'},120000)
  }catch{hint.textContent='تعذّر إكمال الدخول. اسمح بالنوافذ المنبثقة وحاول مجددًا.';btn.disabled=false}
  finally{await signOut(auth).catch(()=>{})}
 }
}
setup().catch(()=>hint.textContent='افتح تسجيل الدخول من زر Google في تطبيق زاد ميت.')
