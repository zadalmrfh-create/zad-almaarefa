import path from 'node:path';
export const host='https://zadalmrfh-create.github.io/';
export const base=host+'zad-almaarefa/';
export const storeUrl='https://apps.microsoft.com/detail/9NHJ06BQ54P2';
export const pages={
'index.html':['زاد المعرفة | أكاديمية تعليمية للأزهر والبكالوريا','أكاديمية زاد المعرفة: حصص أونلاين للطلاب، ومكتبة للكتب والملخصات التعليمية، وامتحانات إلكترونية مجانية، وأقسام القرآن الكريم واللغة العربية والعلوم الشرعية.'],
'sections/Azhar/azhar.html': ['التعليم الأزهري للإعدادي والثانوي | زاد المعرفة','تصفح قسم التعليم الأزهري في زاد المعرفة: اختر المرحلة والصف، وراجع العلوم الشرعية والعربية والمواد الدراسية، وتعرف على طرق حجز الحصص.'],
'sections/Quran/quran.html':['تعليم القرآن الكريم والتجويد والتفسير | زاد المعرفة','تعرف على مسارات حفظ القرآن الكريم والتجويد والتلاوة والقراءات وعلوم القرآن والتفسير والتدبر في أكاديمية زاد المعرفة.'],
'sections/Quran/quran-hifz.html':['حفظ القرآن الكريم بالتجويد | زاد المعرفة','مسار حفظ القرآن الكريم وتعليمه بالتجويد، مع مراجعة المحفوظ وتنظيم الحفظ والتعرف على خدمات زاد المعرفة.'],
'sections/Quran/quran-qiraat.html':['القراءات العشر المتواترة | زاد المعرفة','تعرف على قسم القراءات العشر المتواترة في زاد المعرفة ومسارات دراسة القراءات.'],
'sections/Quran/quran-tafsir.html':['كتب التفسير وعلوم القرآن | زاد المعرفة','تصفح مسار التفسير وعلوم القرآن والكتب المقترحة للدراسة في قسم القرآن الكريم بزاد المعرفة.'],
'sections/Quran/quran-tadabbur.html':['محاضرات في تدبر القرآن الكريم | زاد المعرفة','تعرف على مسار تدبر القرآن الكريم والمحاضرات التعليمية المتاحة في أكاديمية زاد المعرفة.'],
'sections/Arabic/arabic.html':['تعلم اللغة العربية وعلومها | زاد المعرفة','تعرف على أقسام اللغة العربية والتدريبات ومسارات القراءة والكتابة والإملاء والخط العربي، واحجز حصة أونلاين.'],
'sections/Sharia/sharia.html':['تعلم العلوم الشرعية: الفقه والحديث والتوحيد | زاد المعرفة','تصفح أقسام العلوم الشرعية، ومنها الفقه والتفسير والحديث والتوحيد والسيرة، وتعرف على الدروس التعليمية.'],
'sections/Tazkea/tazkea.html':['التزكية والتربية والإرشاد النفسي | زاد المعرفة','تعرف على قسم التزكية والتربية والإرشاد النفسي والمسارات التعليمية في منصة زاد المعرفة.'],
'sections/library.html':['مكتبة زاد المعرفة | امتحانات إلكترونية مجانية','راجع دروسك من خلال مكتبة الامتحانات الإلكترونية المجانية في زاد المعرفة، واختر المرحلة والصف والمادة المناسبة.'],
'sections/tests/code-exams.html':['امتحانات إلكترونية مجانية للأزهر والثانوي | زاد المعرفة','اختر المرحلة الإعدادية أو الثانوية والنظام الدراسي والصف والمادة، وحل الامتحانات الإلكترونية مجانًا بعد تسجيل الدخول.'],
'store/index.html':['متجر زاد المعرفة | كتب وملخصات الأزهر والبكالوريا','تصفح الكتب والملخصات والتقييمات والامتحانات التعليمية حسب المرحلة والصف والمادة. توجد منتجات وخدمات مدفوعة اختيارية في متجر زاد المعرفة.'],
'sections/booking/index.html':['حجز حصة تعليمية أونلاين | زاد المعرفة','اطلب حصة تعليمية أونلاين في أكاديمية زاد المعرفة، واختر المادة والمواعيد المناسبة حسب نظام الحجز.'],
'teachers/index.html':['طاقم التدريس والمعلمون | زاد المعرفة','تعرف على المعلمين وتخصصاتهم في أكاديمية زاد المعرفة، واستكشف المواد المتاحة وطرق حجز الحصص.'],
'events/events.html':['أحداث وفعاليات زاد المعرفة','تابع صفحة الفعاليات والأحداث التعليمية في أكاديمية زاد المعرفة.'],
'reviews/index.html':['آراء الطلاب وتجاربهم | زاد المعرفة','تصفح صفحة آراء الطلاب وتجاربهم في أكاديمية زاد المعرفة.'],
'sections/services/services.html':['الخدمات الرقمية والتعليمية | زاد المعرفة','تعرف على الخدمات الرقمية والإبداعية والتعليمية التي تعرضها منصة زاد المعرفة.'],
'sections/payment-policy.html':['سياسة المدفوعات والحصص | زاد المعرفة','اطلع على سياسة المدفوعات الخاصة بالطلاب والمعلمين في أكاديمية زاد المعرفة.'],
'privacy-policy.html':['سياسة الخصوصية | زاد المعرفة','تعرف على سياسة الخصوصية واستخدام البيانات وحمايتها في منصة زاد المعرفة.'],
'download/index.html':['تحميل تطبيق زاد المعرفة للكمبيوتر والموبايل','حمّل تطبيق زاد المعرفة الرسمي لويندوز من Microsoft Store مجانًا، أو تعرف على طريقة تثبيت المنصة من المتصفح على الهاتف.']
};
export const privatePages=['dashboard/admin/index.html','dashboard/student/index.html','dashboard/student/lesson.html','dashboard/student-reports.html','dashboard/teacher/index.html','dashboard/receipt-verify.html','login/index.html','login/register.html','offline.html','reviews/weekly.html','sections/book-access.html','sections/book.html','sections/library-payment.html','sections/Arabic/lesson.html','sections/tests/code-exam.html','sections/tests/zad-special-exam.html','store/admin.html','store/teacher.html','store/digital-services/admin.html','store/digital-services/account.html','store/digital-services/checkout.html','store/digital-services/track.html'];
export const canonical=p=>p==='index.html'?base:base+p;
const escape=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const meta=(attr,key,value)=>`<meta ${attr}="${key}" content="${escape(value)}">`;
const tagValue=(tag,key)=>new RegExp(`\\b${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,'i').exec(tag)?.slice(1).find(v=>v!==undefined);
function stripMeta(head,attr,key){return head.replace(/<meta\b[^>]*>/gi,t=>tagValue(t,attr)?.toLowerCase()===key.toLowerCase()?'':t);}
function stripCanonical(head){return head.replace(/<link\b[^>]*>/gi,t=>tagValue(t,'rel')?.toLowerCase().split(/\s+/).includes('canonical')?'':t);}
function withHead(html,fn){let count=0;const output=html.replace(/(<head\b[^>]*>)([\s\S]*?)(<\/head\s*>)/gi,(_,a,h,b)=>{count++;return a+fn(h)+b;});if(count!==1)throw Error('Expected exactly one HTML head');return output;}
const ld=(id,data)=>`<script id="${id}" type="application/ld+json">${JSON.stringify(data,null,2).replaceAll('<','\\u003c')}</script>`;
export function optimizePage(html,file){
 const [title,desc]=pages[file];const url=canonical(file);const newline=html.includes('\r\n')?'\r\n':'\n';
 return withHead(html,h=>{
  // Do not modify application scripts, styles, verification or existing icon tags.
  h=h.replace(/\s*<!-- ZAD SEO PRO START -->[\s\S]*?<!-- ZAD SEO PRO END -->\s*/g,newline);
  h=h.replace(/<title\b[^>]*>[\s\S]*?<\/title\s*>/gi,'');h=stripCanonical(h);
  for(const k of ['description','robots','twitter:title','twitter:description','twitter:card','twitter:image'])h=stripMeta(h,'name',k);
  for(const k of ['og:title','og:description','og:url','og:type','og:site_name','og:locale','og:image','og:image:secure_url','og:image:type','og:image:alt'])h=stripMeta(h,'property',k);
  if(file==='index.html'){
   // Only replace the existing organization node, never unrelated structured data.
   h=h.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,(whole,attrs,body)=>{if(tagValue(attrs,'type')!=='application/ld+json')return whole;try{const obj=JSON.parse(body);if(obj['@type']==='EducationalOrganization'&&obj.name==='زاد المعرفة')return '';}catch{}return whole;});
  }
  const image=base+'images/share-preview-v2.png';
  const schema=file==='index.html'?{'@context':'https://schema.org','@graph':[{'@type':'EducationalOrganization','@id':host+'#organization',name:'زاد المعرفة',alternateName:['أكاديمية زاد المعرفة','Zad Al Maarefa Academy'],url:base,logo:base+'images/logo.png',description:desc},{'@type':'WebPage','@id':url+'#webpage',url,name:title,description:desc,inLanguage:'ar',isPartOf:{'@id':host+'#website'},about:{'@id':host+'#organization'}}]}:{'@context':'https://schema.org','@type':'WebPage','@id':url+'#webpage',url,name:title,description:desc,inLanguage:'ar',isPartOf:{'@id':host+'#website'}};
  const lines=['<!-- ZAD SEO PRO START -->',`<title>${escape(title)}</title>`,meta('name','description',desc),`<link rel="canonical" href="${url}">`,meta('name','robots','index,follow,max-image-preview:large'),meta('property','og:title',title),meta('property','og:description',desc),meta('property','og:url',url),meta('property','og:type','website'),meta('property','og:site_name','زاد المعرفة'),meta('property','og:locale','ar_EG'),meta('property','og:image',image),meta('property','og:image:alt','شعار زاد المعرفة'),meta('name','twitter:card','summary_large_image'),meta('name','twitter:title',title),meta('name','twitter:description',desc),meta('name','twitter:image',image),ld('zad-seo-schema',schema),'<!-- ZAD SEO PRO END -->'];
  return h.replace(/\s+$/,'')+newline+'  '+lines.join(newline+'  ')+newline;
 });
}
export function noIndex(html){return withHead(html,h=>stripMeta(h,'name','robots').replace(/\s+$/,'')+'\n  '+meta('name','robots','noindex,follow')+'\n');}
export function canonicalAlias(html,target){return withHead(html,h=>stripCanonical(h).replace(/\s+$/,'')+`\n  <link rel="canonical" href="${canonical(target)}">\n`);}
export function patchBuild(s){
 if(!s.includes("if (normalized === 'sitemap.xml') return true;")){
  const needle="  if (ext === '.json') return PUBLIC_JSON.has(normalized);";
  if(!s.includes(needle))throw Error('Unknown site-files.mjs structure: no changes written');
  s=s.replace(needle,"  if (normalized === 'sitemap.xml') return true;\n  if (parts[0] === 'download') return ['download/index.html','download/download.css','download/download.js'].includes(normalized);\n"+needle);
 }
 const dir=/export const CLIENT_DIRECTORIES = new Set\(\[([^\]]+)\]\);/;
 if(!dir.test(s))throw Error('Unknown CLIENT_DIRECTORIES structure');
 return s.replace(dir,(all,body)=>body.includes("'download'")||body.includes('"download"')?all:`export const CLIENT_DIRECTORIES = new Set([${body},'download']);`);
}
export function updateDownload(html){
 html=html.replace('نسخة Microsoft Store لويندوز في مرحلة المراجعة وقت إعداد الصفحة.','نسخة ويندوز الرسمية متاحة الآن على Microsoft Store.');
 html=html.replace('تطبيق ويندوز اتقدّم لمتجر Microsoft، لكن ما نقدرش نعرض رابط تحميل رسمي قبل الموافقة ونشر صفحة التطبيق. أما Google Play فلم يتم نشر نسخة عليه حتى الآن.','تطبيق زاد المعرفة الرسمي لويندوز متاح للتحميل مجانًا من Microsoft Store. أما Google Play فلم يتم نشر نسخة عليه حتى الآن؛ يمكنك تثبيت المنصة من المتصفح.');
 html=html.replace('بانتظار الاعتماد والنشر','متاح الآن للتحميل');
 if(!html.includes(storeUrl)){
  const anchor='<a class="outline" href="../index.html">افتح المنصة في المتصفح</a>';
  if(!html.includes(anchor))throw Error('Download page changed; review before adding store link');
  html=html.replace(anchor,`<a class="outline" href="${storeUrl}">تحميل التطبيق الرسمي من Microsoft Store</a>${anchor}`);
 }
 return html;
}
export function addHomeLinks(html){
 if(html.includes('id="zad-seo-quick-links"'))return html;
 const section=`<section id="zad-seo-quick-links" dir="rtl" aria-labelledby="zad-seo-links-title" style="max-width:1140px;margin:28px auto;padding:18px 24px;line-height:1.9">
  <h2 id="zad-seo-links-title" style="font-size:1.45rem;font-weight:800">ابدأ رحلتك مع أكاديمية زاد المعرفة</h2>
  <p>تصفح الدروس والكتب والملخصات التعليمية لطلاب الأزهر والبكالوريا، وراجع مستواك بالامتحانات الإلكترونية المجانية، أو تعرف على المعلمين واحجز حصة أونلاين.</p>
  <nav aria-label="روابط زاد المعرفة التعليمية" style="display:flex;flex-wrap:wrap;gap:10px 24px;margin-top:12px">
    <a style="text-decoration:underline" href="sections/Azhar/azhar.html">التعليم الأزهري</a>
    <a style="text-decoration:underline" href="store/index.html">الكتب والملخصات للأزهر والبكالوريا</a>
    <a style="text-decoration:underline" href="sections/tests/code-exams.html">الامتحانات الإلكترونية المجانية</a>
    <a style="text-decoration:underline" href="sections/booking/index.html">حجز حصة أونلاين</a>
    <a style="text-decoration:underline" href="download/index.html">تحميل تطبيق زاد المعرفة</a>
    <a style="text-decoration:underline" href="${storeUrl}">Microsoft Store — ويندوز</a>
  </nav>
</section>\n`;
 // Use a div rather than a nav: existing site-wide nav styles may affect nav tags.
 const footer=/<footer\b[^>]*\bid=["']footer["'][^>]*>/i;
 if(!footer.test(html))throw Error('Homepage footer changed; review before adding links');
 return html.replace(footer,m=>section.replace('<nav ','<div role="navigation" ').replace('</nav>','</div>')+m);
}
export function sitemap(files){return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+files.map(p=>'  <url><loc>'+canonical(p)+'</loc></url>').join('\n')+'\n</urlset>\n';}
