import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const changes=[];
for(const [role,file] of [['admin','vodafone-payments-admin.js'],['student','vodafone-payment-student.js']]){
 const p=path.join(root,'dashboard',role,'index.html'),s=await fs.readFile(p,'utf8');
 const regex=new RegExp(`(src=["']${file.replace('.','\\.')})(?:\\?[^"']*)?(["'])`,'g');
 if([...s.matchAll(regex)].length!==1)throw Error('Payment script not uniquely found: '+role);
 const next=s.replace(regex,'$1?v=receipt-pro1$2');changes.push([p,s,next]);
}
const worker=await fs.readFile(path.join(root,'chat-worker/worker.js'),'utf8');if(!worker.includes('zad-receipt-v1:')||!worker.includes('CHAT_PUSH'))throw Error('Receipt chat worker missing');
for(const [p,s,next] of changes){if(s!==next){await fs.writeFile(p+'.receipt-pro.bak',s,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});await fs.writeFile(p,next);}}
console.log('Receipt PRO installed. Deploy chat-worker before publishing the website. No database migration.');
