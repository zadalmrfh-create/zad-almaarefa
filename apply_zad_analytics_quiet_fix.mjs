import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const htmlPath=path.join(root,'index.html');
const scriptPath=path.join(root,'assets','zad-ga4-consent.js');
if(!fs.existsSync(htmlPath)||!fs.existsSync(scriptPath)){
  console.error('ERROR: run this script in project root containing index.html and assets/zad-ga4-consent.js');process.exit(1);
}
const old=fs.readFileSync(scriptPath,'utf8');
if(!old.includes("G-B57NWNG36P")||!old.includes("zad.analytics.consent.v1")){
  console.error('ERROR: Existing analytics script does not match expected version. No changes made.');process.exit(1);
}
let html=fs.readFileSync(htmlPath,'utf8');
const tag=/<script\s+src="assets\/zad-ga4-consent\.js(?:\?v=[^"]+)?"\s+defer><\/script>/;
if(!tag.test(html)){console.error('ERROR: cannot find expected script tag in index.html. No changes made.');process.exit(1);}
const replacement=fs.readFileSync(new URL('./zad-ga4-consent.js', import.meta.url),'utf8');
fs.copyFileSync(scriptPath,scriptPath+'.bak');
fs.copyFileSync(htmlPath,htmlPath+'.bak');
fs.writeFileSync(scriptPath,replacement);
html=html.replace(tag,'<script src="assets/zad-ga4-consent.js?v=20261203-quiet1" defer></script>');
fs.writeFileSync(htmlPath,html);
console.log('DONE: Quiet privacy-first GA4 measurement installed. Files changed: index.html, assets/zad-ga4-consent.js. Backups saved as .bak');
