// The platform identity is available even when the Meet ticket service is down.
import {auth} from './identity.js';
const box=document.getElementById('supportOpt'), status=document.getElementById('supportStatus');
const week=604800000;
function device(){
 const ua=navigator.userAgent;
 const os=/Android/.test(ua)?'Android':/iPhone|iPad|iPod/.test(ua)||(/Mac/.test(ua)&&navigator.maxTouchPoints>1)?'iOS/iPadOS':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'غير معروف';
 const version=ua.match(/(?:Android |OS |Mac OS X |Windows NT )([\d._]+)/)?.[1]?.replaceAll('_','.')||'';
 const type=/iPad/.test(ua)||(/Mac/.test(ua)&&navigator.maxTouchPoints>1)||os==='Android'&&!/Mobile/.test(ua)?'تابلت':/Mobile|iPhone/.test(ua)?'هاتف':'كمبيوتر';
 return [type,os,version,window.Zad?'تطبيق أندرويد':/Edg\//.test(ua)?'Edge':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'متصفح'].join(' ');
}
let owner='',key='',prefix='',busy=false,timer,delay=3000,controller,seen=[];
const current=()=>owner&&auth.currentUser?.uid===owner;
const pending=()=>Object.keys(localStorage).filter(k=>k.startsWith(prefix)).sort();
const say=t=>status.textContent=t;
function schedule(ms=1200){clearTimeout(timer);timer=setTimeout(()=>flush().catch(()=>say('تعذّر الوصول إلى التخزين المحلي.')),ms)}
function enqueue(e){
 const id=e.time+'-'+Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
 localStorage.setItem(prefix+id,JSON.stringify(e));
 const keys=pending();while(keys.length>30)localStorage.removeItem(keys.shift());
 say('التقرير محفوظ على الجهاز لحين الإرسال.');schedule();
}
function capture(e){
 if(!current()||!e||!/^([a-zA-Z_0-9-]{1,36})$/.test(e.code))return;
 if(!['attempt','connected'].includes(e.code)&&seen.some(x=>x.code===e.code&&e.time-x.time<12000))return;
 seen.push(e);seen=seen.slice(-30);
 if(box.checked)enqueue(e);
}
export function report(code,detail=0,duration){
 const e={code,time:Date.now(),duration,detail:Number.isInteger(detail)?detail:0,device:device()};
 ready.then(()=>capture(e)).catch(()=>say('تعذّر حفظ التقرير على هذا الجهاز.'));
}
async function flush(){
 if(busy||!current()||!box.checked)return;
 busy=true;
 try{
  for(const path of pending()){
   if(!current()||!box.checked)return;
   const e=JSON.parse(localStorage.getItem(path));
   if(!e||e.time<Date.now()-week){localStorage.removeItem(path);continue}
   if(!navigator.onLine)throw Error();
   const token=await auth.currentUser.getIdToken();
   if(!current()||!box.checked||!localStorage.getItem(path))return;
   const stamp=owner+':'+e.time;
   const fields={uid:{stringValue:owner},meetStamp:{stringValue:stamp},meetReport:{stringValue:JSON.stringify(e)}};
   if(e.code==='connected')fields.meetSuccess={stringValue:stamp};
   if(e.code==='attempt')fields.meetAttempt={stringValue:stamp};
   const url='https://firestore.googleapis.com/v1/projects/'+auth.app.options.projectId+'/databases/(default)/documents/loginLogs?documentId=zm-'+path.slice(prefix.length);
   controller=new AbortController();
   const deadline=setTimeout(()=>controller.abort(),10000);
   let res;
   try{
    res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({fields}),signal:controller.signal,redirect:'error',cache:'no-store',keepalive:true});
   }finally{clearTimeout(deadline)}
   if(!res.ok&&res.status!==409)throw Error();
   localStorage.removeItem(path);delay=3000;
  }
  if(box.checked)say(pending().length?'جارٍ إرسال التقارير…':'المشاركة مفعّلة • لا توجد تقارير معلّقة.');
 }catch{
  if(box.checked){say('التقرير محفوظ. هنحاول إرساله تلقائيًا عند عودة الاتصال بالمنصة.');schedule(delay);delay=Math.min(delay*2,120000)}
 }finally{busy=false;controller=null}
}
const ready=auth.authStateReady().then(()=>{
 owner=auth.currentUser?.uid;
 if(!owner)return;
 key='zad.support.v1.'+encodeURIComponent(owner);prefix=key+'/';
 box.checked=localStorage.getItem(key)==='yes';box.disabled=false;
 box.onchange=()=>{
  if(!current())return;
  try{
   if(box.checked){
    localStorage.setItem(key,'yes');seen.forEach(enqueue);schedule(0);
   }else{
    controller?.abort();localStorage.removeItem(key);pending().forEach(k=>localStorage.removeItem(k));seen=[];
    say('توقفت المشاركة وحُذفت التقارير المعلّقة.');
   }
  }catch{box.checked=false;say('تعذّر حفظ إعداد المشاركة.')}
 };
 window.addEventListener('online',()=>schedule(0));
 window.addEventListener('pageshow',()=>schedule(0));
 if(box.checked)schedule(0);else say('المشاركة اختيارية ومتوقفة حاليًا.');
}).catch(()=>say('تعذّر تجهيز التقارير. راجع تسجيل الدخول والسماح بالتخزين.'));
