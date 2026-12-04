import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const indexFile = path.join(root, 'index.html');
const manifestFile = path.join(root, 'manifest.webmanifest');
const assetFile = path.join(root, 'assets', 'pwa-install.js');
if (!fs.existsSync(indexFile) || !fs.existsSync(manifestFile) || !fs.existsSync(assetFile)) {
  console.error('خطأ: شغّل السكربت من جذر مشروع zad-almaarefa بعد نسخ ملفات الحزمة.');
  process.exit(1);
}
const current = fs.readFileSync(indexFile, 'utf8');
const pattern = /<link\s+rel=["']manifest["'][^>]*>\s*/gi;
const matches = [...current.matchAll(pattern)];
if (matches.length === 0) {
  console.error('لم أجد رابط manifest في index.html. لم يتم تعديل الملف.');
  process.exit(1);
}
if (!current.includes('assets/pwa-install.js')) {
  console.error('لم أجد سكربت التثبيت في index.html. لم يتم تعديل الملف.');
  process.exit(1);
}
const duplicateMarkers = /^(<<<<<<<|=======|>>>>>>>)/m;
if (duplicateMarkers.test(current)) {
  console.error('ملف index.html يحتوي على علامات تعارض Git. أصلحها قبل تشغيل السكربت.');
  process.exit(1);
}
if (matches.length > 1) {
  const lines = current.split(/\r?\n/);
  let kept = false;
  const out = lines.filter(line => {
    if (!/<link\s+rel=["']manifest["'][^>]*>/i.test(line)) return true;
    if (kept) return false;
    kept = true;
    return true;
  }).join(current.includes('\r\n') ? '\r\n' : '\n');
  fs.copyFileSync(indexFile, indexFile + '.before-store-prep.bak');
  fs.writeFileSync(indexFile, out, 'utf8');
  console.log(`تم الاحتفاظ برابط Manifest واحد وحذف ${matches.length - 1} رابط مكرر.`);
} else {
  console.log('رابط Manifest واحد بالفعل، لم أعدّل index.html.');
}
for (const file of ['sw.js', 'offline.html']) {
  if (!fs.existsSync(path.join(root, file))) {
    console.error(`ملف ناقص: ${file}. انسخه من الحزمة إلى جذر المشروع.`);
    process.exit(1);
  }
}
console.log('جاهز: ارفع index.html (إن تغير)، sw.js، offline.html إلى GitHub.');
console.log('لا ترفع الملف الاحتياطي *.bak إلى GitHub.');
