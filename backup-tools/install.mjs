import fs from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const html=new URL('dashboard/admin/index.html',root),workspace=new URL('dashboard/admin/admin-workspace.js',root);
let h=await fs.readFile(html,'utf8'),w=await fs.readFile(workspace,'utf8');
if(!h.includes('id="zadBackupManagement"')){
 const anchor='<main>';if(!h.includes(anchor))throw Error('Admin main not found');
 h=h.replace(anchor,anchor+`\n<section id="zadBackupManagement" class="card" dir="rtl">\n<h2>🛡️ النسخ الاحتياطي والاستعادة</h2>\n<p>النسخ مشفرة ومحفوظة على كمبيوتر الإدارة، وليست على الموقع. تشغيل النسخ والاستعادة من أداة Windows المحلية.</p>\n<p>تُنشئ الأداة نسخة يومية عند الساعة الثامنة مساءً إذا كان حساب Windows مفتوحًا. الاستعادة تسبقها معاينة ولا تستبدل مستندًا موجودًا.</p>\n<h3>آخر حالة محلية</h3><label>اختَر ملف last-status.json من مجلد النسخ المحلي: <input type="file" accept=".json" id="zadBackupStatusFile"></label><p id="zadBackupStatus" aria-live="polite">لم يتم تحميل تقرير حالة بعد.</p>\n<p>لا ترفع ملف مفتاح الخدمة أو النسخة المشفرة إلى الموقع. هذا الخيار يقرأ تقرير الحالة فقط داخل المتصفح.</p>\n</section>\n`);
 h=h.replace('</body>','<script src="backup-status.js?v=1" defer></script>\n</body>');
}
if(!w.includes("id:'backup'")){const anchor="{id:'other',label:";if(!w.includes(anchor))throw Error('Workspace anchor not found');w=w.replace(anchor,"{id:'backup',label:'النسخ الاحتياطي',icon:'🛡️',sections:['zadBackupManagement']},\n    "+anchor);}
if(!h.includes('admin-workspace.js?v='))throw Error('Workspace script not found');h=h.replace(/admin-workspace\.js\?v=[^"']+/, 'admin-workspace.js?v=backup1');
await fs.writeFile(html,h);await fs.writeFile(workspace,w);console.log('Backup admin panel installed.');
