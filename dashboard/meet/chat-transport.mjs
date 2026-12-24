const routes=new Set(['/inbox','/contacts','/open','/messages','/send','/read','/sync','/typing','/delete','/file','/delivered']);
const pending=new Map();
let sequence=0;
function fault(code,status=0){return Object.assign(Error(code),{status})}
function decode(status,body){
 let data;
 try{data=JSON.parse(body)}catch{throw fault(status===401?'LOGIN_REQUIRED':status===429?'RATE_LIMIT':status>=500?'CHAT_UNAVAILABLE':'CHAT_RESPONSE',status)}
 if(!data||typeof data!=='object'||Array.isArray(data))throw fault('CHAT_RESPONSE',status);
 if(status<200||status>=300||!data.ok){
  const code=typeof data.error==='string'&&/^[A-Z_]{3,64}$/.test(data.error)?data.error:status===401?'LOGIN_REQUIRED':status===429?'RATE_LIMIT':status>=500?'CHAT_UNAVAILABLE':'CHAT_RESPONSE';
  throw fault(code,status)
 }
 return data
}
globalThis.zadChatResponse=(id,status,part,count,chunk)=>{
 const wait=pending.get(id);if(!wait)return;
 if(!Number.isInteger(count)||count<1||count>400||part!==wait.parts.length||typeof chunk!=='string'||chunk.length>24000){
  pending.delete(id);clearTimeout(wait.timer);wait.reject(fault('CHAT_RESPONSE'));return
 }
 wait.parts.push(chunk);if(wait.parts.length<count)return;
 pending.delete(id);clearTimeout(wait.timer);
 try{wait.resolve(decode(status,wait.parts.join('')))}catch(e){wait.reject(e)}
};
function nativeRequest(path,token,body,bridge){
 const id='chat-'+Date.now()+'-'+(++sequence);
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{pending.delete(id);reject(fault('CHAT_TIMEOUT'))},120000);
  pending.set(id,{resolve,reject,timer,parts:[]});
  const deliver=async()=>{
   if(body.length<=24000){if(!bridge.chatRequest(id,path,token,body))throw fault('CHAT_BUSY');return}
   const chunks=[];
   for(let start=0;start<body.length;){
    let end=Math.min(body.length,start+24000);
    if(end<body.length&&/[\uD800-\uDBFF]/.test(body[end-1]))end--;
    chunks.push(body.slice(start,end));start=end
   }
   const count=chunks.length;
   if(typeof bridge.chatBegin!=='function'||!bridge.chatBegin(id,path,token,count))throw fault('CHAT_BUSY');
   for(let i=0;i<count;i++){
    if(!pending.has(id)||!bridge.chatPart(id,i,chunks[i]))throw fault('CHAT_BUSY');
    if(i%6===5)await new Promise(r=>setTimeout(r,0))
   }
  };
  deliver().catch(e=>{try{bridge.chatCancel?.(id)}catch{}pending.delete(id);clearTimeout(timer);reject(e.status!==undefined?e:fault('CHAT_NETWORK'))})
 })
}
const relay='https://zad-almaarefa.vercel.app/api/meet-messages';
const safeReads=new Set(['/sync','/inbox','/contacts','/messages','/file']);
let useRelayUntil=0;
async function routeRequest(base,path,token,body,fetcher,isCurrent){
 const eligible=globalThis.location?.origin==='https://zadalmrfh-create.github.io'&&base==='https://zad-chat.maleksameh121.workers.dev';
 if(!eligible||body.length>4100000)return webRequest(base,path,token,body,fetcher);
 const preferRelay=useRelayUntil>Date.now();
 const readable=safeReads.has(path);
 const initial=preferRelay?relay:base;
 try{
  return await webRequest(initial,path,token,body,fetcher,readable&&path!=='/file'?10000:60000)
 }catch(e){
  if(!isCurrent())throw fault('STALE_SESSION');
  if(!['CHAT_TIMEOUT','CHAT_NETWORK','RELAY_SIZE'].includes(e.message)&&!(preferRelay&&e.status===502))throw e;
  // Never replay a write whose acknowledgement may have been lost.
  useRelayUntil=preferRelay?0:Date.now()+300000;
  if(!readable||globalThis.navigator?.onLine===false)throw e;
  return webRequest(preferRelay?base:relay,path,token,body,fetcher,30000)
 }
}
async function webRequest(base,path,token,body,fetcher,timeout=60000){
 const control=new AbortController(),timer=setTimeout(()=>control.abort(),timeout);
 try{
  let r;
  try{r=await fetcher(base+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body,signal:control.signal,cache:'no-store',redirect:'error'})}
  catch{throw fault(control.signal.aborted?'CHAT_TIMEOUT':'CHAT_NETWORK')}
  let raw;try{raw=await r.text()}catch{throw fault(control.signal.aborted?'CHAT_TIMEOUT':'CHAT_NETWORK')}
  return decode(r.status,raw)
 }finally{clearTimeout(timer)}
}
export async function chatRequest(base,path,data,user,isCurrent,{bridge=globalThis.Zad,fetcher=globalThis.fetch}={}){
 if(!routes.has(path)||!user||!isCurrent())throw fault('STALE_SESSION');
 const body=JSON.stringify(data);let refreshed=false;
 while(true){
  let token;
  try{token=await user.getIdToken(refreshed)}catch{throw fault('CHAT_AUTH')}
  if(!isCurrent())throw fault('STALE_SESSION');
  try{
   const result=bridge&&typeof bridge.chatRequest==='function'?await nativeRequest(path,token,body,bridge):await routeRequest(base,path,token,body,fetcher,isCurrent);
   if(!isCurrent())throw fault('STALE_SESSION');
   return result
  }catch(e){
   if(!isCurrent())throw fault('STALE_SESSION');
   if(e.status===401&&!refreshed){refreshed=true;continue}
   throw e
  }
 }
}
