import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.cwd();
const source = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.join(root,'index.html');
if (!fs.existsSync(htmlPath)) throw new Error('افتح التيرمنال داخل مجلد zad-almaarefa الذي يحتوي index.html');
let html = fs.readFileSync(htmlPath,'utf8');
const manifestTag = '<link rel="manifest" href="/zad-almaarefa/manifest.webmanifest?v=1">';
const scriptTag = '<script src="/zad-almaarefa/assets/pwa-install.js?v=1" defer></script>';
if (!html.includes(manifestTag)) {
  if (!html.includes('</head>')) throw new Error('لم أجد </head> داخل index.html');
  html=html.replace('</head>',`  ${manifestTag}\n</head>`);
}
if (!html.includes(scriptTag)) {
  if (!html.includes('</body>')) throw new Error('لم أجد </body> داخل index.html');
  html=html.replace('</body>',`  ${scriptTag}\n</body>`);
}
const copies=['manifest.webmanifest','sw.js','assets/pwa-install.js','images/pwa-icon-512.png'];
for (const rel of copies) {
  const from=path.join(source,rel),to=path.join(root,rel);
  if (!fs.existsSync(from)) throw new Error('الملف ناقص داخل حزمة التثبيت: '+rel);
  fs.mkdirSync(path.dirname(to),{recursive:true});
  if (path.resolve(from) !== path.resolve(to)) fs.copyFileSync(from,to);
}
if (!fs.existsSync(path.join(root,'images','favicon-192.png'))) throw new Error('الصورة images/favicon-192.png غير موجودة: ارفعها من حزمة favicon السابقة قبل النشر');
fs.writeFileSync(htmlPath,html,'utf8');
console.log('✅ تمت إضافة زر تثبيت زاد المعرفة وملفات PWA بنجاح.');
console.log('ارفع إلى GitHub: index.html, manifest.webmanifest, sw.js, assets/pwa-install.js, images/pwa-icon-512.png');
console.log('ملف images/favicon-192.png موجود مسبقًا في مشروعك.');
