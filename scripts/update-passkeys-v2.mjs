import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const pages=['dashboard/student/index.html','dashboard/teacher/index.html','dashboard/admin/index.html'];
const pending=[];
for(const file of pages){const p=path.join(root,file);let html=fs.readFileSync(p,'utf8');const pattern=/<script\b[^>]*\bsrc=["']\.\.\/\.\.\/assets\/passkeys-settings\.js(?:\?[^"']*)?["'][^>]*>\s*<\/script>/gi;const tag='<script type="module" src="../../assets/passkeys-settings.js?v=2"></script>';const matches=html.match(pattern)||[];if(matches.length){let first=true;html=html.replace(pattern,()=>{if(!first)return '';first=false;return tag;});}else{if(!/<\/body>/i.test(html))throw Error('Missing body: '+file);html=html.replace(/<\/body>/i,tag+'\n</body>');}pending.push([p,html]);}
for(const [p,html] of pending){if(!fs.existsSync(p+'.before-passkeys-v2.bak'))fs.copyFileSync(p,p+'.before-passkeys-v2.bak');fs.writeFileSync(p,html);console.log('Updated '+path.relative(root,p));}
console.log('Done. Run npm run build and npm run verify:build.');
