import fs from 'node:fs/promises';
const root=new URL('../',import.meta.url),changes=[];
const get=path=>fs.readFile(new URL(path,root),'utf8');
function change(path,old,next){if(old!==next)changes.push({path,old,next});}
for(const role of ['admin','student','teacher']){const path=`dashboard/${role}/index.html`,old=await get(path);if(old.includes('assets/chat-panel.js?v=2.2'))continue;if(!/assets\/chat-panel\.js\?v=2\.1(?=["'])/.test(old))throw Error('Chat V2.1 required: '+role);change(path,old,old.replace(/assets\/chat-panel\.js\?v=2\.1(?=["'])/g,'assets/chat-panel.js?v=2.2'));}
{
 const path='chat-worker/wrangler.toml',old=await get(path);if(!old.includes('name = "zad-chat"')||!old.includes('binding = "CHAT_PUSH"')||!old.includes('entrypoint = "ChatNotifications"'))throw Error('Chat V2 service binding required');
 if(!/crons\s*=\s*\["(?:0|\*\/2) \* \* \* \*"\]/.test(old))throw Error('Unexpected cron configuration');
 change(path,old,old.replace(/crons\s*=\s*\["0 \* \* \* \*"\]/,'crons = ["*/2 * * * *"]'));
}
{
 const path='push-worker/worker.js',old=await get(path),before=(await get('chat-tools/push-rpc-v2-original.txt')).trim().replace(/\r\n/g,'\n'),after=(await get('chat-tools/push-rpc-v22.txt')).trim().replace(/\r\n/g,'\n');
 const norm=old.replace(/\r\n/g,'\n');if(!norm.includes(after)&&!norm.includes(before))throw Error('Unexpected push RPC version; no changes applied');change(path,old,norm.includes(after)?old:norm.replace(before,after));
}
{
 const path='push-worker/core.js',old=await get(path);let next=old;if(!next.includes("'library','users','chat'];"))throw Error('Chat V2 push route required');if(!next.includes("Urgency:kind==='chat'?'high':'normal'")){if(!next.includes("Urgency:'normal'"))throw Error('Unexpected FCM settings');next=next.replace("Urgency:'normal'","Urgency:kind==='chat'?'high':'normal'");}change(path,old,next);
}
{
 const sw=await get('sw.js');if(!sw.includes("if(section==='chat')url.searchParams.set('chat','1')"))throw Error('Chat V2 service worker route required');
}
for(const {path,old,next} of changes){const target=new URL(path,root);try{await fs.writeFile(new URL(path+'.chat-v22.bak',root),old,{flag:'wx'});}catch(err){if(err.code!=='EEXIST')throw err;}await fs.writeFile(target,next);}
console.log('Chat V2.2 installed. Changed '+changes.length+' files. No secrets changed.');
