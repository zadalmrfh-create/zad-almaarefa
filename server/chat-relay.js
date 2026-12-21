// Keep the original Pages origin and Firebase identity. Only the existing Worker
// authorizes contacts, reads and writes. No redirect, cookies or arbitrary URL.
const pages='https://zadalmrfh-create.github.io';
const upstream='https://zad-chat.maleksameh121.workers.dev';
const operations=new Set(['inbox','contacts','open','messages','send','read','sync','typing','delete','file','delivered']);
const limit=4200000;
export function allowChat(req,res,next){
 res.set('Cache-Control','private, no-store');
 res.set('Vary','Origin');
 if(req.headers.origin!==pages||!operations.has(req.params.op))return res.status(403).json({error:'ORIGIN_DENIED'});
 res.set('Access-Control-Allow-Origin',pages);
 res.set('Access-Control-Allow-Methods','POST, OPTIONS');
 res.set('Access-Control-Allow-Headers','Authorization, Content-Type');
 res.set('Access-Control-Max-Age','600');
 if(req.method==='OPTIONS')return res.status(204).end();
 if(req.method!=='POST')return res.status(405).end();
 if(!/^Bearer [A-Za-z0-9_.-]{1,8192}$/.test(req.headers.authorization||''))return res.status(401).json({error:'LOGIN_REQUIRED'});
 if(!req.is('application/json'))return res.status(415).json({error:'INVALID_BODY'});
 next();
}
export async function relayChat(req,res,fetcher=fetch){
 try{
  if(!req.body||typeof req.body!=='object'||Array.isArray(req.body))return res.status(400).json({error:'INVALID_BODY'});
  const body=JSON.stringify(req.body);
  if(Buffer.byteLength(body)>limit)return res.status(413).json({error:'RELAY_SIZE'});
  const response=await fetcher(upstream+'/'+req.params.op,{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(23000),
   headers:{'Content-Type':'application/json',Origin:req.headers.origin,Authorization:req.headers.authorization},body
  });
  if(!response.headers.get('content-type')?.includes('application/json'))return res.status(502).json({error:'CHAT_UNAVAILABLE'});
  const raw=await response.text();
  if(Buffer.byteLength(raw)>limit)return res.status(413).json({error:'RELAY_SIZE'});
  return res.status(response.status).type('application/json').send(raw);
 }catch{return res.status(502).json({error:'CHAT_UNAVAILABLE'})}
}
// Only probes the public preflight response. Never queries a mailbox.
export async function chatStatus(_req,res){
 res.set('Cache-Control','public, max-age=30, s-maxage=60');
 try{
  const r=await fetch(upstream+'/sync',{method:'OPTIONS',redirect:'error',signal:AbortSignal.timeout(6000),
   headers:{Origin:pages,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type'}});
  const ok=r.ok&&r.headers.get('access-control-allow-origin')===pages;
  return res.status(ok?200:503).json({ok,status:r.status})
 }catch{return res.status(503).json({ok:false})}
}
