import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const get=p=>fs.readFile(path.join(root,p),'utf8');
const changes=new Map();
function replace(s,a,b){if(s.includes(b))return s;if(s.split(a).length!==2)throw Error('Unexpected source: '+a.slice(0,90));return s.replace(a,b);}
let c=await get('assets/push-consent.js');
c=replace(c,"export function needsChoice(choice)","export function deviceDetails(device,uid){return !(uid&&device?.uid===uid&&device.details===false);}\nexport function needsChoice(choice)");
c=replace(c,'تفاصيل الرسائل مخفية افتراضيًا.','عند السماح، يظهر عنوان الإشعار ومحتواه افتراضيًا على هذا الجهاز وقد يراه من يستخدمه. يمكنك إخفاء التفاصيل من إعدادات إشعارات الجهاز.');
changes.set('assets/push-consent.js',c);
let s=await get('assets/push-settings.js');
s=replace(s,"import {getChoice,setChoice,canSubscribe,showPushConsent} from './push-consent.js?v=1';","import {getChoice,setChoice,canSubscribe,showPushConsent,deviceDetails} from './push-consent.js?v=2.4';");
s=replace(s,"ui.querySelector('[data-details]').checked=!!d?.details&&d?.uid===user?.uid;","ui.querySelector('[data-details]').checked=deviceDetails(d,user?.uid);");
s=replace(s,"const d=load()||{id:crypto.randomUUID(),secret:secret(),details:false};","const existing=load();const d={...(existing||{id:crypto.randomUUID(),secret:secret()}),details:deviceDetails(existing,u.uid)};");
s=replace(s,'يمكنك اختيار عرض التفاصيل أو إخفائها على شاشة القفل.','تظهر التفاصيل افتراضيًا عند تسجيل جهاز جديد. يمكنك إخفاؤها على شاشة القفل بإلغاء تحديد الخيار أدناه.');
changes.set('assets/push-settings.js',s);
for(const p of ['index.html','dashboard/admin/index.html','dashboard/student/index.html','dashboard/teacher/index.html'])changes.set(p,replace(await get(p),'assets/push-settings.js?v=3-home','assets/push-settings.js?v=2.4-preview'));
let t=await get('tests/home-consent.test.mjs');t=replace(t,'assets\\/push-settings\\.js\\?v=3-home','assets\\/push-settings\\.js\\?v=2\\.4-preview');changes.set('tests/home-consent.test.mjs',t);
let ignore=await get('.gitignore');if(!ignore.split(/\r?\n/).includes('.zad-push-preview-v24-backup/'))changes.set('.gitignore',ignore.trimEnd()+'\n.zad-push-preview-v24-backup/\n');
let count=0;for(const [p,next] of changes){const before=await get(p);if(before===next)continue;const backup=path.join(root,'.zad-push-preview-v24-backup',p);await fs.mkdir(path.dirname(backup),{recursive:true});try{await fs.writeFile(backup,before,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}await fs.writeFile(path.join(root,p),next);count++;}
console.log('Push preview V2.4 installed. Changed '+count+' files. Existing explicit hidden preferences and server unchanged.');
