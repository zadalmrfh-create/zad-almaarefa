const TOTAL=604, IMG='https://equran.me/assets/images/pages/';
const names=['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الانفطار','المطففين','الانشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];
const starts=[1,2,50,77,106,128,151,177,187,208,221,235,249,255,262,267,282,293,305,312,322,332,342,350,359,367,377,385,396,404,411,415,418,428,434,440,446,453,458,467,477,483,489,496,499,502,507,511,515,518,520,523,526,528,531,534,537,542,545,549,551,553,554,556,558,560,562,564,566,568,570,572,574,575,577,578,580,582,583,585,586,587,587,589,590,591,591,592,593,594,595,595,596,596,597,597,598,598,599,599,600,600,601,601,601,602,602,602,603,603,603,604,604,604];
let page=Math.max(1,Math.min(TOTAL,Number(localStorage.getItem('zad_quran_last_page')||1))), reciters=[], pageAyahs=[], chosen=0;
const $=id=>document.getElementById(id);
function surahFor(p){let s=1;for(let i=0;i<starts.length;i++)if(starts[i]<=p)s=i+1;return Math.min(s,114)}
function favs(){try{return JSON.parse(localStorage.getItem('zad_quran_favorite_pages')||'[]')}catch{return[]}}
function render(){page=Math.max(1,Math.min(TOTAL,Number(page)||1));localStorage.setItem('zad_quran_last_page',page);$('pageInput').value=page;$('pageInfo').textContent=`الصفحة ${page} من 604`;$('pageCounter').textContent=`${page} / 604`;const s=starts[chosen-1]===page?chosen:surahFor(page);chosen=s;['tafsirPanel','translationPanel'].forEach(i=>$(i).classList.add('panel-hidden'));pageAyahs=[];$('ayahList').innerHTML='';$('surahInfo').textContent=`سورة ${names[s-1]}`;$('mushafImage').src=`${IMG}${String(page).padStart(4,'0')}.jpg`;$('mushafImage').alt=`صفحة ${page} من مصحف المدينة`;$('pageFav').textContent=favs().includes(page)?'♥':'♡';$('favBtn').textContent=favs().includes(page)?'♥ الصفحة محفوظة':'♡ حفظ الصفحة';$('surahSelect').value=s;loadPageAyahs()}
function toggleFav(){let a=favs(),i=a.indexOf(page);i>=0?a.splice(i,1):a.push(page);localStorage.setItem('zad_quran_favorite_pages',JSON.stringify(a));render()}
function gotoSurah(s){s=Number(s);if(s>0&&starts[s-1]){chosen=s;page=starts[s-1];render()}}
function normalize(x){return String(x||'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/[\u064B-\u065F]/g,'').trim()}
async function loadReciters(){try{let r=await fetch('https://www.mp3quran.net/api/v3/reciters?language=ar');let d=await r.json();let wanted=['ياسر الدوسري','الحصري','المنشاوي','عبدالباسط','الطبلاوي','نعينع','العجمي','محمد جبريل','ماهر المعيقلي','السديس','مشاري','محمد أيوب'];reciters=(d.reciters||[]).filter(x=>wanted.some(w=>normalize(x.name).includes(normalize(w))));$('reciterSelect').innerHTML='<option value="">اختر القارئ والرواية</option>';reciters.forEach(r=>(r.moshaf||[]).forEach(m=>{let o=document.createElement('option');o.value=JSON.stringify({server:m.server,name:r.name,moshaf:m.name,list:m.surah_list||''});o.textContent=`${r.name} — ${m.name}`;$('reciterSelect').appendChild(o)}))}catch{$('reciterSelect').innerHTML='<option value="">تعذر تحميل القراء — تحقق من الإنترنت</option>'}}
function selected(){try{return JSON.parse($('reciterSelect').value)}catch{return null}}
function play(){let r=selected();if(!r){$('audioStatus').textContent='اختر القارئ أولًا.';return}let s=Number($('surahSelect').value)||surahFor(page),list=String(r.list||'').split(',').map(Number);if(list.length&&!list.includes(s)){$('audioStatus').textContent='السورة غير متاحة في هذه الرواية.';return}$('audio').src=`${r.server}${String(s).padStart(3,'0')}.mp3`;$('audio').play().catch(()=>{});$('audioStatus').textContent=`${r.name} — ${r.moshaf} — سورة ${names[s-1]}`}
async function loadPageAyahs(){const p=page;try{const r=await fetch(`https://api.alquran.cloud/v1/page/${page}/quran-uthmani`);const d=await r.json();if(p!==page)return;pageAyahs=d?.data?.ayahs||[];renderAyahChoices()}catch{pageAyahs=[];$('ayahList').innerHTML='<div>تعذر تحميل بيانات الآيات الآن.</div>'}}
function renderAyahChoices(){const box=$('ayahList');box.innerHTML='';pageAyahs.forEach(a=>{const b=document.createElement('button');b.className='ayah-option';b.dataset.key=a.surah?.number+':'+a.numberInSurah;b.textContent=`سورة ${a.surah?.name||''} — آية ${a.numberInSurah}`;b.onclick=()=>loadSelectedTafsir(b.dataset.key);box.appendChild(b)})}
async function loadSelectedTafsir(key){const edition=$('tafsirSelect').value;const map={muyassar:'ar.muyassar',jalalayn:'ar.jalalayn',waseet:'ar.waseet'};const id=map[edition]||'ar.muyassar';$('tafsirPanel').classList.remove('panel-hidden');$('tafsirPanel').innerHTML='<strong>جاري تحميل التفسير...</strong>';document.querySelectorAll('.ayah-option').forEach(b=>b.classList.toggle('active',b.dataset.key===key));try{const r=await fetch(`https://api.alquran.cloud/v1/ayah/${key}/${id}`);const d=await r.json();const text=d?.data?.text||'';const a=pageAyahs.find(x=>`${x.surah?.number}:${x.numberInSurah}`===key);$('tafsirPanel').innerHTML=`<h3>${a?.surah?.name||''} — الآية ${a?.numberInSurah||''}</h3><div style="font-size:23px;line-height:2.2;margin-bottom:12px">${a?.text||''}</div><div>${text||'لا يوجد نص تفسير متاح لهذا المورد.'}</div>`}catch{$('tafsirPanel').innerHTML='تعذر تحميل التفسير الآن. حاول مرة أخرى.'}}
async function showTafsirPage(){if(!pageAyahs.length)await loadPageAyahs();if(pageAyahs[0])loadSelectedTafsir(`${pageAyahs[0].surah.number}:${pageAyahs[0].numberInSurah}`)}
async function showTranslation(){const p=$('translationPanel');p.classList.remove('panel-hidden');p.innerHTML='<strong>جاري تحميل الترجمة...</strong>';try{const [ar,en]=await Promise.all([fetch(`https://api.alquran.cloud/v1/page/${page}/quran-uthmani`).then(r=>r.json()),fetch(`https://api.alquran.cloud/v1/page/${page}/en.sahih`).then(r=>r.json())]);const aa=ar?.data?.ayahs||[],ee=en?.data?.ayahs||[];p.innerHTML=aa.map((a,i)=>`<div style="margin-bottom:18px"><strong>آية ${a.numberInSurah}</strong><div style="font-size:22px;line-height:2.1">${a.text}</div><div class="translation-row en">${ee[i]?.text||''}</div></div>`).join('')||'لا توجد بيانات.'}catch{p.innerHTML='تعذر تحميل الترجمة الآن.'}}
async function search(){const q=$('searchInput').value.trim(),box=$('searchResults');if(!q)return;box.classList.remove('panel-hidden');box.innerHTML='<div>جاري البحث...</div>';try{const r=await fetch(`https://api.alquran.cloud/v1/search/${encodeURIComponent(q)}/all/ar`);const d=await r.json(),m=d?.data?.matches||[];box.innerHTML=m.slice(0,20).map(x=>`<div class="search-result" data-page="${x.page}"><strong>${x.surah?.name||'سورة'} — آية ${x.numberInSurah}</strong><span>${x.text}</span></div>`).join('')||'<div>لا توجد نتائج.</div>';box.querySelectorAll('[data-page]').forEach(x=>x.onclick=()=>{page=Number(x.dataset.page);render();box.classList.add('panel-hidden')})}catch{box.innerHTML='<div>تعذر تنفيذ البحث الآن.</div>'}}
$('prevBtn').onclick=()=>{page--;render()};$('nextBtn').onclick=()=>{page++;render()};$('pageInput').onchange=e=>{page=Number(e.target.value);render()};$('lastBtn').onclick=()=>{page=Number(localStorage.getItem('zad_quran_last_page')||1);render()};$('favBtn').onclick=toggleFav;$('pageFav').onclick=toggleFav;$('surahSelect').onchange=e=>gotoSurah(e.target.value);$('playSurah').onclick=play;$('stopAudio').onclick=()=>{$('audio').pause();$('audio').currentTime=0};$('searchBtn').onclick=search;$('searchInput').onkeydown=e=>{if(e.key==='Enter')search()};$('loadTafsir').onclick=showTafsirPage;$('translationBtn').onclick=showTranslation;$('themeBtn').onclick=()=>{document.body.classList.toggle('dark');localStorage.setItem('zad_quran_dark',document.body.classList.contains('dark'))};$('backBtn').onclick=()=>{window.close();setTimeout(()=>location.href='quran.html',150)};if(localStorage.getItem('zad_quran_dark')==='true')document.body.classList.add('dark');$('mushafImage').onerror=()=>{$('imageFallback').classList.remove('panel-hidden')};$('mushafImage').onload=()=>{$('imageFallback').classList.add('panel-hidden')};names.forEach((n,i)=>{let o=document.createElement('option');o.value=i+1;o.textContent=`${String(i+1).padStart(3,'0')} — سورة ${n}`;$('surahSelect').appendChild(o)});render();loadReciters();

const go=d=>{const n=page+d;if(n>=1&&n<=TOTAL){page=n;render()}};
$('sideNext').onclick=()=>go(1);$('sidePrev').onclick=()=>go(-1);
document.addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA|AUDIO/.test(e.target.tagName))return;if(e.key==='ArrowLeft')go(1);if(e.key==='ArrowRight')go(-1)});
let tx=null;const stage=document.querySelector('.mushaf-wrap');
stage.addEventListener('touchstart',e=>tx=e.touches[0].clientX,{passive:true});
stage.addEventListener('touchend',e=>{if(tx===null)return;const d=e.changedTouches[0].clientX-tx;tx=null;if(Math.abs(d)>60)go(d>0?1:-1)});
$('focusBtn').onclick=()=>document.fullscreenElement?document.exitFullscreen():stage.requestFullscreen?.();

/* الوضع الداكن / الفاتح */
const themeLabel=()=>$('themeBtn').textContent=document.body.classList.contains('dark')?'☀️ الوضع الفاتح':'🌙 الوضع الداكن';
$('themeBtn').addEventListener('click',themeLabel);themeLabel();

/* جودة الصورة: عالية مع رجوع تلقائي للصورة المزخرفة */
const img=$('mushafImage'),box=$('zoomBox');
let hq=localStorage.getItem('zad_quran_hq')!=='false',zoom=1;
img.removeAttribute('loading');
function setImage(){const n=String(page).padStart(3,'0'),old=`${IMG}${String(page).padStart(4,'0')}.jpg`;
 img.onerror=()=>{if(img.src.includes('android.quran.com'))img.src=old;else $('imageFallback').classList.remove('panel-hidden')};
 img.src=hq?`https://android.quran.com/data/width_1260/page${n}.png`:old;
 $('hqBtn').textContent=hq?'مزخرف':'HD';box.scrollTo(0,0)}
const baseRender=render;render=function(){baseRender();setImage()};
$('hqBtn').onclick=()=>{hq=!hq;localStorage.setItem('zad_quran_hq',hq);setImage()};

/* الزوم */
function fit(){if(!img.naturalWidth)return;const base=Math.min(box.clientWidth-16,(box.clientHeight-16)*img.naturalWidth/img.naturalHeight);img.style.width=base*zoom+'px';$('zoomReset').textContent=Math.round(zoom*100)+'%'}
function setZoom(z){zoom=Math.max(1,Math.min(4,z));fit()}
img.addEventListener('load',fit);addEventListener('resize',fit);document.addEventListener('fullscreenchange',()=>setTimeout(fit,100));
$('zoomIn').onclick=()=>setZoom(zoom+.25);$('zoomOut').onclick=()=>setZoom(zoom-.25);$('zoomReset').onclick=()=>setZoom(1);
img.ondblclick=()=>setZoom(zoom>1?1:2);
box.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();setZoom(zoom-Math.sign(e.deltaY)*.2)},{passive:false});
let pinch=0,start=1;const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
box.addEventListener('touchstart',e=>{if(e.touches.length===2){pinch=dist(e.touches);start=zoom}if(e.touches.length===2||zoom>1){tx=null;e.stopPropagation()}});
box.addEventListener('touchmove',e=>{if(e.touches.length===2&&pinch){e.preventDefault();setZoom(start*dist(e.touches)/pinch)}},{passive:false});
box.addEventListener('touchend',()=>pinch=0);

/* التفسير في نافذة واضحة */
const TAFSIRS={muyassar:'التفسير الميسر',saddi:'تفسير السعدي','ibn-kathir':'تفسير ابن كثير',tabari:'تفسير الطبري',qurtubi:'تفسير القرطبي',baghawi:'تفسير البغوي',jalalayn:'تفسير الجلالين',wasit:'التفسير الوسيط',miqbas:'تنوير المقباس'};
const SLUG={saddi:'ar-tafseer-al-saddi','ibn-kathir':'ar-tafsir-ibn-kathir',tabari:'ar-tafsir-al-tabari',qurtubi:'ar-tafseer-al-qurtubi',baghawi:'ar-tafsir-al-baghawi'};
const options=Object.entries(TAFSIRS).map(([v,t])=>`<option value="${v}">${t}</option>`).join('');
$('tafsirSelect').innerHTML=options;
document.body.insertAdjacentHTML('beforeend',`<div id="tModal"><div class="t-box" role="dialog" aria-modal="true"><div class="t-head"><select id="tSelect" aria-label="التفسير">${options}</select><strong id="tTitle"></strong><button id="tClose">✕ إغلاق</button></div><div class="t-body"><p id="tAyah"></p><div id="tText"></div></div><div class="t-foot"><button id="tPrev">→ الآية السابقة</button><button id="tNext">الآية التالية ←</button></div></div></div>`);
let tKey='';
loadSelectedTafsir=async function(key){tKey=key;const ed=$('tafsirSelect').value,[s,n]=key.split(':');
 const a=pageAyahs.find(x=>`${x.surah?.number}:${x.numberInSurah}`===key);
 $('tSelect').value=ed;$('tModal').classList.add('open');$('tTitle').textContent=`${a?.surah?.name||''} — آية ${n}`;$('tAyah').textContent=a?.text||'';$('tText').textContent='جاري تحميل التفسير...';
 document.querySelector('.t-body').scrollTop=0;
 const i=pageAyahs.indexOf(a);$('tPrev').disabled=i<=0;$('tNext').disabled=i<0||i>=pageAyahs.length-1;
 try{const r=await fetch(SLUG[ed]?`https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${SLUG[ed]}/${s}/${n}.json`:`https://api.alquran.cloud/v1/ayah/${key}/ar.${ed==='wasit'?'waseet':ed}`);
  if(!r.ok)throw 0;const d=await r.json();if(tKey!==key||$('tafsirSelect').value!==ed)return;
  $('tText').textContent=(SLUG[ed]?d.text:d.data?.text)||'لا يوجد تفسير مستقل لهذه الآية في هذا الكتاب.'}
 catch{if(tKey===key&&$('tafsirSelect').value===ed)$('tText').textContent='تعذر تحميل هذا التفسير الآن. جرّب تفسيرًا آخر أو أعد المحاولة.'}};
const tStep=d=>{const i=pageAyahs.findIndex(x=>`${x.surah?.number}:${x.numberInSurah}`===tKey),a=pageAyahs[i+d];if(a)loadSelectedTafsir(`${a.surah.number}:${a.numberInSurah}`)};
const tShut=()=>$('tModal').classList.remove('open');
$('tPrev').onclick=()=>tStep(-1);$('tNext').onclick=()=>tStep(1);$('tClose').onclick=tShut;$('tModal').onclick=e=>{if(e.target.id==='tModal')tShut()};
$('tSelect').onchange=e=>{$('tafsirSelect').value=e.target.value;loadSelectedTafsir(tKey)};
addEventListener('keydown',e=>{if(e.key==='Escape')tShut()});
setImage();
addEventListener('keydown',e=>{if($('tModal').classList.contains('open')&&e.key.startsWith('Arrow'))e.stopPropagation()},true);

/* وضع الحفظ الذكي: تكرار آية آية مع اختبار الحفظ */
document.body.insertAdjacentHTML('beforeend',`<button id="hzOpen">🧠 وضع الحفظ</button><section id="hz" aria-label="وضع الحفظ">
<div class="hz-row"><strong>🧠 وضع الحفظ</strong><select id="hzReader"><option value="ar.alafasy">العفاسي</option><option value="ar.husary">الحصري</option><option value="ar.minshawi">المنشاوي</option><option value="ar.abdulbasitmurattal">عبد الباسط</option></select><button id="hzClose">✕</button></div>
<div id="hzText" tabindex="0">اختر الآيات واضغط ابدأ</div>
<div class="hz-row"><label>من <select id="hzFrom"></select></label><label>إلى <select id="hzTo"></select></label><label>كرر الآية <select id="hzEach"><option>1</option><option selected>3</option><option>5</option><option>10</option></select></label><label>كرر المقطع <select id="hzAll"><option>1</option><option>3</option><option>5</option></select></label></div>
<div class="hz-row"><button id="hzPlay">▶ ابدأ</button><button id="hzStop">⏹ إيقاف</button><label><input type="checkbox" id="hzHide"> اختبرني (أخفِ الآية)</label></div></section>`);
document.head.insertAdjacentHTML('beforeend',`<style>#hzOpen{position:fixed;bottom:18px;left:18px;z-index:40;padding:12px 20px;border-radius:99px;border:2px solid #c6a256;background:#10423c;color:#f1dfae;font:700 15px Cairo;box-shadow:0 8px 24px #0007;cursor:pointer}
#hz{position:fixed;bottom:0;left:0;right:0;margin:auto;max-width:760px;z-index:50;display:none;background:#10423c;color:#fff;border:3px double #c6a256;border-radius:18px 18px 0 0;padding:12px;max-height:75vh;overflow:auto;font-family:Cairo}#hz.open{display:block}
.hz-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:center;margin:6px 0}#hz select,#hz button{font-family:Cairo;padding:6px 12px;border-radius:8px;border:1px solid #c6a256;background:#fff;color:#14231f}
#hzText{background:#fffdf6;color:#0b332d;border-radius:12px;padding:12px;text-align:center;font:26px/2.2 "Amiri Quran",Amiri,serif;max-height:30vh;overflow:auto;transition:filter .2s;cursor:pointer}#hzText.hide{filter:blur(9px)}#hzText.hide.peek{filter:none}</style>`);
const hzAudio=new Audio();let hzList=[],hzI=0,hzN=1,hzR=1,hzRun=0;
function hzStop(){hzRun++;hzAudio.pause();hzList=[];$('hzPlay').textContent='▶ ابدأ'}
function hzFill(){const o=pageAyahs.map((a,i)=>`<option value="${i}">${a.surah.name.replace('سُورَةُ ','')} ${a.numberInSurah}</option>`).join('');$('hzFrom').innerHTML=$('hzTo').innerHTML=o;$('hzTo').value=pageAyahs.length-1}
function hzCur(){const a=hzList[hzI];$('hzText').textContent=a.text;$('hzText').classList.remove('peek');hzAudio.src=a.audio;hzAudio.play().catch(()=>{$('hzPlay').textContent='▶ كمّل'})}
hzAudio.onended=()=>{if(!hzList.length)return;if(++hzN>+$('hzEach').value){hzN=1;if(++hzI>=hzList.length){hzI=0;if(++hzR>+$('hzAll').value){hzStop();$('hzText').textContent='أحسنت، خلصت المقطع 🌟';$('hzText').classList.remove('hide');return}}}$('hzText').classList.toggle('hide',$('hzHide').checked);hzCur()};
$('hzOpen').onclick=async()=>{$('hz').classList.add('open');if(!pageAyahs.length)await loadPageAyahs();hzFill()};
$('hzClose').onclick=()=>{hzStop();$('hz').classList.remove('open')};$('hzStop').onclick=hzStop;
$('hzHide').onchange=e=>$('hzText').classList.toggle('hide',e.target.checked);$('hzText').onclick=()=>$('hzText').classList.toggle('peek');
$('hzReader').onchange=hzStop;
$('hzPlay').onclick=async()=>{if(hzList.length){if(hzAudio.paused){hzAudio.play();$('hzPlay').textContent='⏸ وقفة'}else{hzAudio.pause();$('hzPlay').textContent='▶ كمّل'}return}
 const run=++hzRun,from=+$('hzFrom').value,to=+$('hzTo').value;$('hzText').textContent='جاري التحميل...';
 try{const d=await(await fetch(`https://api.alquran.cloud/v1/page/${page}/${$('hzReader').value}`)).json();if(run!==hzRun)return;
  hzList=d.data.ayahs.slice(Math.min(from,to),Math.max(from,to)+1);hzI=0;hzN=hzR=1;$('hzPlay').textContent='⏸ وقفة';$('hzText').classList.toggle('hide',$('hzHide').checked);hzCur()}
 catch{$('hzText').textContent='تعذر تحميل التلاوة، تأكد من الإنترنت.'}};
/* عند تغيير الصفحة */
const beforeHz=render;render=function(){const open=$('hz').classList.contains('open');if(open)hzStop();beforeHz();if(open)loadPageAyahs().then(hzFill)};

/* التفسير المسموع: تلاوة الآية ثم تفسيرها */
document.querySelector('.audio-box').insertAdjacentHTML('afterend',`<section class="reader-panel audio-box" id="ta"><h3>🔊 التفسير المسموع</h3>
<label>السورة<select class="reader-select" id="taSurah">${names.map((n,i)=>`<option value="${i+1}">${i+1}. ${n}</option>`).join('')}</select></label>
<label>كتاب التفسير<select class="reader-select" id="taBook"><option value="rec">الخلاصة من تفسير الطبري (تسجيل بشري)</option>${Object.entries(TAFSIRS).map(([v,t])=>`<option value="${v}">${t} (صوت آلي)</option>`).join('')}</select></label>
<div id="taTts" hidden><label>قارئ الآيات<select class="reader-select" id="taReader"></select></label><label>ابدأ من الآية<input class="reader-input" id="taFrom" type="number" min="1" value="1"></label></div>
<div class="audio-buttons"><button class="reader-btn" id="taLoad">▶ تشغيل</button><button class="reader-btn" id="taStop">⏹ إيقاف</button></div>
<div class="audio-status" id="taStatus" aria-live="polite"></div><select class="reader-select" id="taList" hidden></select><audio id="taAudio" controls preload="none" hidden></audio></section>`);
document.head.insertAdjacentHTML('beforeend','<style>#ta label{display:block;font-weight:700;font-size:13px;margin-bottom:8px}#ta .reader-select,#ta #taFrom{display:block;width:100%;box-sizing:border-box;margin-top:4px}#ta [hidden]{display:none}#taList{margin:8px 0}</style>');

/* كل قراء الآية آية المتاحين */
fetch('https://api.alquran.cloud/v1/edition?format=audio&language=ar&type=versebyverse').then(r=>r.json()).then(d=>{if(!d.data?.length)return;['hzReader','taReader'].forEach(id=>{$(id).innerHTML='';d.data.forEach(e=>$(id).add(new Option(e.name,e.identifier)));$(id).value='ar.alafasy'})}).catch(()=>{});
$('taReader').innerHTML=$('hzReader').innerHTML;

let taRun=0,taRec=false;
const taSay=t=>$('taStatus').textContent=t;
function taStop(){taRun++;$('taAudio').onended=null;$('taAudio').pause();window.speechSynthesis?.cancel()}
$('taStop').onclick=()=>{taStop();taSay('تم الإيقاف.')};
['taSurah','taBook','taReader','taFrom'].forEach(id=>$(id).onchange=()=>{taStop();taSay('');$('taList').hidden=$('taAudio').hidden=true;$('taTts').hidden=$('taBook').value==='rec'});

async function getTafsir(ed,s,n){const r=await fetch(SLUG[ed]?`https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${SLUG[ed]}/${s}/${n}.json`:`https://api.alquran.cloud/v1/ayah/${s}:${n}/ar.${ed==='wasit'?'waseet':ed}`);if(!r.ok)throw 0;const d=await r.json();return (SLUG[ed]?d.text:d.data?.text)||''}
function speak(text,voice,run){const parts=text.match(/[\s\S]{1,180}(?=\s|$)|[\s\S]{1,180}/g)||[];
 return parts.reduce((p,part)=>p.then(()=>new Promise((ok,no)=>{if(run!==taRun)return no();const u=new SpeechSynthesisUtterance(part);u.voice=voice;u.lang=voice.lang;u.rate=.9;u.onend=ok;u.onerror=no;speechSynthesis.speak(u)})),Promise.resolve())}

async function taRecorded(s,run){const d=await(await fetch(`https://mp3quran.net/api/v3/tafsir?tafsir=1&sura=${s}&language=ar`)).json();if(run!==taRun)return;
 const clips=taFind(d).filter(x=>Number(x.sura_id)===s);if(!clips.length)return taSay('لا يوجد تسجيل لهذه السورة.');
 const l=$('taList'),a=$('taAudio');l.innerHTML='';clips.forEach((c,i)=>l.add(new Option(c.name||`مقطع ${i+1}`,c.url.replace(/^http:/,'https:'))));
 const go=()=>{a.src=l.value;a.play().catch(()=>{})};l.onchange=go;a.onended=()=>{if(l.selectedIndex<l.length-1){l.selectedIndex++;go()}};
 l.hidden=a.hidden=false;taSay(`${names[s-1]} — ${clips.length} مقطع`);go()}

async function taSpoken(s,run){
 const voice=window.speechSynthesis?.getVoices().find(v=>v.lang.startsWith('ar'));
 if(!voice)return taSay('المتصفح ده مفيهوش صوت عربي للقراءة الآلية. جرّب Microsoft Edge أو ثبّت صوتًا عربيًا من إعدادات الجهاز.');
 const d=await(await fetch(`https://api.alquran.cloud/v1/surah/${s}/${$('taReader').value}`)).json();if(run!==taRun)return;
 const list=d.data.ayahs,a=$('taAudio'),book=$('taBook').value;a.hidden=false;
 for(let i=Math.max(1,+$('taFrom').value||1)-1;i<list.length;i++){const y=list[i];
  taSay(`آية ${y.numberInSurah} — التلاوة`);a.src=y.audio;
  await new Promise((ok,no)=>{a.onended=ok;a.onerror=no;a.play().catch(no)});if(run!==taRun)return;
  taSay(`آية ${y.numberInSurah} — ${TAFSIRS[book]}`);const t=await getTafsir(book,s,y.numberInSurah);if(run!==taRun)return;
  await speak(t,voice,run);if(run!==taRun)return;$('taFrom').value=y.numberInSurah}
 taSay('انتهت السورة.')}

function taFind(o,out=[]){if(Array.isArray(o))o.forEach(x=>taFind(x,out));else if(o&&typeof o==='object'){if(typeof o.url==='string'&&/\.mp3/i.test(o.url))out.push(o);else Object.values(o).forEach(x=>taFind(x,out))}return out}
$('taLoad').onclick=async()=>{taStop();const run=taRun,s=+$('taSurah').value;taSay('جاري التحميل...');$('taList').hidden=true;
 try{await($('taBook').value==='rec'?taRecorded(s,run):taSpoken(s,run))}catch{if(run===taRun)taSay('تعذر التشغيل، تأكد من الإنترنت أو جرّب كتابًا أو قارئًا آخر.')}};
window.speechSynthesis?.getVoices();
/* صوت واحد في المرة */
const players=[$('audio'),$('taAudio'),hzAudio];players.forEach(p=>p.addEventListener('play',()=>{players.forEach(q=>q!==p&&q.pause());if(p!==$('taAudio'))taStop()}));
addEventListener('pagehide',()=>window.speechSynthesis?.cancel());
