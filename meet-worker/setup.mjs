import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
import {spawnSync} from 'node:child_process';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
if(Number(process.versions.node.split('.')[0])<22)throw Error('Use Node.js 24 LTS.');
const cfg=readFileSync('../firebase-config.js','utf8');
const FIREBASE_WEB_KEY=cfg.match(/apiKey:\s*["']([^"']+)["']/)?.[1];
const ADMIN_EMAIL=cfg.match(/ADMIN_EMAIL\s*=\s*["']([^"']+)["']/)?.[1];
if(!FIREBASE_WEB_KEY||!ADMIN_EMAIL||!cfg.includes('zad-elmarefa'))throw Error('Expected the Zad platform configuration in the parent directory.');
if(process.argv.includes('--check')){console.log('Configuration found. No network requests made.');process.exit(0)}
function wrangler(...args){
 const r=spawnSync('npx',['--yes','wrangler@4',...args],{stdio:'inherit',shell:process.platform==='win32',env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
 if(r.error||r.status!==0)throw Error('Wrangler did not complete. Check the preceding message.')
}
if(process.argv.includes('--workers-build')){
 if(process.platform!=='linux'||!process.env.CLOUDFLARE_API_TOKEN)throw Error('Expected Cloudflare Workers Builds');
 const dir=mkdtempSync(join(tmpdir(),'zad-meet-'));
 try{
  const file=join(dir,'settings.json');
  writeFileSync(file,JSON.stringify({FIREBASE_WEB_KEY,ADMIN_EMAIL}),{mode:0o600});
  wrangler('deploy','--secrets-file',file);
 }finally{rmSync(dir,{recursive:true,force:true})}
 process.exit(0);
}
const prompt=createInterface({input:process.stdin,output:process.stdout});
let tmp;
try{
 console.log('زاد ميت | تشغيل الخادم فقط. لا يتم تعديل موقع الطلاب أو Firebase.');
 console.log('Use the academy Workers Free account only. Do not enable paid upgrades.');
 if((await prompt.question('Run Cloudflare Wrangler login? [y/N] ')).trim().toLowerCase()!=='y')process.exit(0);
 wrangler('login');wrangler('whoami');
 console.log('Check the account shown above. This will deploy a Worker named zad-meet and a SQLite Durable Object.');
 if((await prompt.question('Type FREE to deploy on the intended free account, or Enter to cancel: ')).trim()!=='FREE')process.exit(0);
 tmp=mkdtempSync(join(tmpdir(),'zad-meet-'));
 const file=join(tmp,'settings.json');
 writeFileSync(file,JSON.stringify({FIREBASE_WEB_KEY,ADMIN_EMAIL}),{mode:0o600});
 const path=process.platform==='win32'?'"'+file+'"':file;
 wrangler('deploy','--secrets-file',path);
 console.log('انسخ عنوان https://zad-meet.…workers.dev فقط. لا ترسل أي مفاتيح أو أكواد دخول.')
}finally{prompt.close();if(tmp)rmSync(tmp,{recursive:true,force:true})}
