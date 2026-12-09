import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),here=fileURLToPath(new URL('./',import.meta.url));
const norm=s=>s.replace(/\r\n/g,'\n');const hash=s=>createHash('sha256').update(norm(s)).digest('hex');
const known=JSON.parse(await fs.readFile(path.join(here,'known.json'),'utf8'));
const changes=new Map();
async function read(p){return norm(await fs.readFile(path.join(root,p),'utf8'));}
function patch(s,b,a,p){if(s.includes(a))return s;if(s.split(b).length!==2)throw Error('Unexpected source, no edits made: '+p+' '+b.slice(0,90));return s.replace(b,a);}
for(const [dest,source] of [['assets/library-payment.js','payment.js'],['dashboard/admin/library-subscriptions-admin.js','admin.js']]){const old=await read(dest),next=await fs.readFile(path.join(here,source),'utf8');if(old!==next&&!known[dest].includes(hash(old)))throw Error('Unexpected file, no edits made: '+dest);changes.set(dest,next);}
const core='assets/membership-core.mjs',newCore=await fs.readFile(path.join(here,'core.mjs'),'utf8');try{if(await read(core)!==newCore)throw Error('Existing membership core differs.');}catch(e){if(e.code!=='ENOENT')throw e;}changes.set(core,newCore);
let p='sections/library-payment.html',s=await read(p);
s=patch(s,'اشتراك المكتبتين — زاد المعرفة','عضويات المكتبة — زاد المعرفة',p);
s=patch(s,'📚 اشتراك المكتبتين','📚 عضويات زاد المعرفة',p);
s=patch(s,'اشتراك واحد للمكتبة العامة ومكتبة التعليم الأزهري','باقات المكتبة العامة ومكتبة التعليم الأزهري',p);
s=patch(s,'قيمة اشتراك المكتبتين: 200 جنيه مصري','جارٍ تحميل الباقات والأسعار — لا تحوّل قبل ظهور السعر',p);
s=patch(s,'<label>المبلغ المحوّل (جنيه مصري)','<label>اختر الباقة<select name="plan" required style="font:inherit;padding:12px;color:#fff;background:#0a1529;border:1px solid #587391;border-radius:8px"></select></label>\n<label>المبلغ المحوّل (جنيه مصري)',p);
s=s.replace('value="200.00" readonly','readonly');
s=patch(s,'src="../assets/library-payment.js"','src="../assets/library-payment.js?v=membership1"',p);changes.set(p,s);
p='dashboard/admin/index.html';s=await read(p);s=patch(s,'src="library-subscriptions-admin.js"','src="library-subscriptions-admin.js?v=membership1"',p);changes.set(p,s);
p='dashboard/student/index.html';s=await read(p);s=patch(s,'<a class="btn gold" href="../../sections/library.html">📚 افتح المكتبة</a>','<a class="btn gold" href="../../sections/library.html">📚 افتح المكتبة</a><a class="btn" href="../../sections/library-payment.html">💳 عضويتي وتجديد الاشتراك</a>',p);changes.set(p,s);
p='firestore.rules';s=await read(p);
const fields="'reference','note','status','createdAt'";
// Target only the existing library rule, not similarly named fields elsewhere.
const start=s.indexOf('    match /libraryPaymentRequests/{id} {'),end=s.indexOf('    // Library-file management',start);
if(start<0||end<0)throw Error('Library rule boundary missing');let sub=s.slice(start,end);
sub=patch(sub,fields,"'reference','note','status','createdAt','planId','planDays'",p);
const amount='        && request.resource.data.amountPiastres <= 100000000';
sub=patch(sub,amount,amount+'\n        && validLibraryMembershipQuote(request.resource.data)',p);
if(!sub.includes('validLibraryMembershipQuote(request.resource.data)'))throw Error('Quote guard missing');
s=s.slice(0,start)+sub+s.slice(end);
const rule=`    // Zad Membership PRO V1: immutable quote checked at request creation.
    function validLibraryMembershipQuote(d) {
      let settings = /databases/$(database)/documents/librarySettings/main;
      return (!d.keys().hasAny(['planId','planDays'])
          && (!exists(settings) || get(settings).data.get('membershipEnabled', false) != true))
        || (exists(settings)
          && get(settings).data.get('membershipEnabled', false) == true
          && d.keys().hasAll(['planId','planDays'])
          && d.planId in ['monthly','quarterly','annual']
          && d.planDays is int
          && ((d.planId == 'monthly' && d.planDays == 30)
            || (d.planId == 'quarterly' && d.planDays == 90)
            || (d.planId == 'annual' && d.planDays == 365))
          && get(settings).data.membershipPlans[d.planId].enabled == true
          && get(settings).data.membershipPlans[d.planId].pricePiastres == d.amountPiastres);
    }
    match /libraryMembershipPaymentRefs/{id} {
      allow read, create: if isAdmin();
      allow update, delete: if false;
    }

`;
if(!s.includes('    // Zad Membership PRO V1:'))s=patch(s,'    match /libraryPaymentRequests/{id} {',rule+'    match /libraryPaymentRequests/{id} {',p);
changes.set(p,s);
p='.gitignore';s=await read(p);if(!s.includes('.zad-membership-pro-backup/'))s=s.trimEnd()+'\n.zad-membership-pro-backup/\n';changes.set(p,s);
// Validate all targets before any writes; back up current text without overwriting previous backups.
let count=0;for(const [rel,next] of changes){const full=path.join(root,rel);let old;try{old=await fs.readFile(full,'utf8');}catch(e){if(e.code!=='ENOENT')throw e;}if(old!==undefined&&norm(old)===norm(next))continue;if(old!==undefined){const b=path.join(root,'.zad-membership-pro-backup',rel);await fs.mkdir(path.dirname(b),{recursive:true});try{await fs.writeFile(b,old,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}}await fs.mkdir(path.dirname(full),{recursive:true});await fs.writeFile(full,next);count++;}
console.log('Membership PRO installed; changed '+count+' files. Deploy Firestore rules before hosting.');
