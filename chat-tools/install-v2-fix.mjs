import fs from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const changes=[];
for(const role of ['admin','student','teacher']){
 const path=new URL(`dashboard/${role}/index.html`,root);
 const old=await fs.readFile(path,'utf8');
 const version='assets/chat-panel.js?v=2.1';
 if(old.includes(version))continue;
 if(!/assets\/chat-panel\.js\?v=2(?=["'])/.test(old))throw Error('Chat V2 not installed in '+role);
 changes.push({path,old,next:old.replace(/assets\/chat-panel\.js\?v=2(?=["'])/g,version)});
}
for(const {path,old,next} of changes){try{await fs.writeFile(new URL(path.href+'.chat-v21.bak'),old,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}await fs.writeFile(path,next);}
console.log('Chat V2.1 cache version updated in '+changes.length+' dashboards.');
