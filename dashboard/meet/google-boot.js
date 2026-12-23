// Classic script: show a recovery path even if the Firebase bundle cannot parse or load.
(function(){
 var hint=document.getElementById('hint'),retry=document.getElementById('retry'),help=document.getElementById('help');
 if(typeof window.globalThis==='undefined')window.globalThis=window;
 if(window.Promise&&!Promise.prototype.finally){
  Object.defineProperty(Promise.prototype,'finally',{configurable:true,writable:true,value:function(cb){
   var P=this.constructor||Promise;
   return this.then(function(v){return P.resolve(typeof cb==='function'?cb():undefined).then(function(){return v;});},
   function(e){return P.resolve(typeof cb==='function'?cb():undefined).then(function(){throw e;});});
  }});
 }
 function fail(message){
  hint.textContent=message;help.hidden=false;
  retry.hidden=typeof window.zadGoogleRetry!=='function';
 }
 var request=location.hash;
 try{if(request)history.replaceState(null,'',location.pathname+location.search);}catch(e){request='';}
 window.zadGoogleBoot={ready:false,fail:fail,takeRequest:function(){var value=request;request='';return value;}};
 retry.onclick=function(){if(typeof window.zadGoogleRetry==='function')window.zadGoogleRetry();};
 setTimeout(function(){if(!window.zadGoogleBoot.ready)fail('تعذّر تجهيز تسجيل الدخول. راجع الإنترنت أو حدّث متصفح التابلت.');},14000);
 window.addEventListener('error',function(e){
  if(!window.zadGoogleBoot.ready&&(e.target===window||e.target&&e.target.tagName==='SCRIPT')){
   fail('تعذّر تحميل نظام الدخول. حدّث Chrome أو Samsung Internet، أو ارجع للتطبيق.');
  }
 },true);
})();
