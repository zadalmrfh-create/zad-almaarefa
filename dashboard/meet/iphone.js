(()=>{
 const box=document.getElementById('installApple');
 const standalone=matchMedia('(display-mode: standalone)');
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 if(ios){
  document.querySelector('#meetPushSettings summary').textContent='إشعارات الحصص على الآيفون';
  document.querySelector('#meetPushSettings .muted').textContent='فعّل الإشعارات مرة واحدة من أيقونة زاد ميت على الشاشة الرئيسية.';
 }
 const show=()=>{
  box.hidden=!!navigator.standalone||standalone.matches||(!ios&&!new URLSearchParams(location.search).has('iphone'))||box.dataset.closed==='1';
 };
 document.getElementById('hideApple').onclick=()=>{box.dataset.closed='1';show()};
 show();
 standalone.addEventListener?.('change',show);
})();
