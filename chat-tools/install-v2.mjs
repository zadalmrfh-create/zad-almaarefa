import fs from 'node:fs/promises';
const root=new URL('../',import.meta.url),changes=[];
const get=async path=>fs.readFile(new URL(path,root),'utf8');
const set=(path,old,next)=>{if(old!==next)changes.push({path,old,next});};
function replaceOnce(s,from,to){if(s.includes(to))return s;if(s.split(from).length!==2)throw Error('Unsupported file version: '+from.slice(0,80));return s.replace(from,to);}
for(const role of ['admin','student','teacher']){const path=`dashboard/${role}/index.html`,old=await get(path);const next=replaceOnce(old,'assets/chat-panel.js?v=1','assets/chat-panel.js?v=2');set(path,old,next);}
{
const path='chat-worker/wrangler.toml',old=await get(path);if(!old.includes('name = "zad-chat"')||old.includes('REPLACE_WITH_CHAT_DATABASE_ID'))throw Error('Existing chat config not ready');const block='[[services]]\nbinding = "CHAT_PUSH"\nservice = "zad-push"\nentrypoint = "ChatNotifications"';if(/binding\s*=\s*"CHAT_PUSH"/.test(old)&&!old.includes(block))throw Error('Unexpected CHAT_PUSH config');set(path,old,old.includes(block)?old:old.trimEnd()+'\n\n'+block+'\n');}
{
const path='push-worker/worker.js',old=await get(path);if(!old.includes('async function send(')||!old.includes('async function rate(')||!old.includes('async function account('))throw Error('Push V2 required');const snippet=await get('chat-tools/push-rpc.txt');const next=old.includes('export class ChatNotifications')?old:"import {WorkerEntrypoint} from 'cloudflare:workers';\n"+old.trimEnd()+'\n'+snippet;set(path,old,next);}
{
const path='push-worker/core.js',old=await get(path);const next=replaceOnce(old,"'library','users'];","'library','users','chat'];");set(path,old,next);}
{
const path='sw.js',old=await get(path);let next=old;for(const [from,to] of [["users:'notifications'},teacher:","users:'notifications',chat:'chat'},teacher:"],["users:'students'},admin:","users:'students',chat:'chat'},admin:"],["users:'users'}};","users:'users',chat:'chat'}};"],["if(role==='admin')url.hash='panel-'+tab;","if(section==='chat')url.searchParams.set('chat','1');else if(role==='admin')url.hash='panel-'+tab;"]])next=replaceOnce(next,from,to);set(path,old,next);}
for(const {path,old,next} of changes){const target=new URL(path,root),bak=new URL(path+'.chat-v2.bak',root);try{await fs.writeFile(bak,old,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}await fs.writeFile(target,next);}
console.log('Chat V2 installed; existing database IDs, keys and dashboards preserved. Changed '+changes.length+' files.');
