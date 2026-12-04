// Run at repository root: node apply_zad_favicon.mjs
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
const html='index.html';
if(!existsSync(html)) throw Error('index.html not found. Put script at project root.');
for(const name of ['favicon-48.png','favicon-192.png','favicon-180.png','favicon.ico']){
  if(!existsSync(join('images',name)))throw Error('Missing images/'+name+' (copy images folder from this ZIP first)');
}
const old=readFileSync(html,'utf8');
const marker='<!-- Zad favicon pack v1 -->';
if(old.includes(marker)){console.log('Favicon links already present. No changes.');process.exit(0);}
const tag = /\s*<!-- Favicon -->\s*<link\s+rel="icon"\s+type="image\/png"\s+href="images\/logo\.png"\s*\/?>/m;
if(!tag.test(old))throw Error('Expected old favicon markup not found; no changes made.');
const replacement=`\n  ${marker}\n  <link rel="icon" href="images/favicon.ico" sizes="any">\n  <link rel="icon" type="image/png" sizes="48x48" href="images/favicon-48.png">\n  <link rel="icon" type="image/png" sizes="192x192" href="images/favicon-192.png">\n  <link rel="apple-touch-icon" sizes="180x180" href="images/favicon-180.png">`;
const result=old.replace(tag,replacement);
if(!result.includes(marker)||result===old)throw Error('Patch failed; no changes made.');
writeFileSync('index.html',result,'utf8');
console.log('OK: index.html updated; upload index.html and images/favicon-* and images/favicon.ico to GitHub.');
