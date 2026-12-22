// Staging-only portable Cloudflare Worker module. Never accept real user records.
// Runtime secrets must be bound server-side; no private key or OAuth token in source.
const projects=Object.freeze({
  meet1:'zad-meet-1',meet2:'zad-meet-2',chat1:'zad-chat-1',chat2:'zad-chat-2'
});
export const LIVE_STAGING_PROJECTS=projects;
export const ROUTES=Object.freeze({meet:['meet1','meet2'],chat:['chat1','chat2']});
const keys=['service','seq','op','body','hash'];
const stageId=x=>typeof x==='string'&&/^test-[a-z0-9-]{1,90}$/.test(x);
const seqOK=x=>Number.isSafeInteger(x)&&x>0;
const sha=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),x=>x.toString(16).padStart(2,'0')).join('');
async function authentic(e){
 if(!e||!Object.hasOwn(ROUTES,e.service)||!seqOK(e.seq)||typeof e.op!=='string'||typeof e.body!=='string'||e.body.length>8192)return false;
 return e.hash===await sha(JSON.stringify([e.service,e.seq,e.op,e.body]));
}
export async function equalEvent(a,b){return !!a&&!!b&&keys.every(k=>a[k]===b[k])&&await authentic(a);}
function synthetic(e){
 let p;try{p=JSON.parse(e.body)}catch{return false}
 if(!p||typeof p!=='object'||Object.keys(p).length!==3||!['upsert','delete'].includes(p.operation)||typeof p.entity!=='string'||!p.payload||typeof p.payload!=='object'||Array.isArray(p.payload)||e.op!==JSON.stringify([p.entity,e.seq]))return false;
 if(e.service==='meet'){
  if(!stageId(p.entity))return false;
  return p.operation==='delete'?Object.keys(p.payload||{}).length===0:p.payload?.id===p.entity&&stageId(p.payload?.title)&&Object.keys(p.payload).every(k=>['id','title','start','end','ended'].includes(k))&&['start','end','ended'].every(k=>p.payload[k]===null||Number.isSafeInteger(p.payload[k]));
 }
 if(e.service==='chat'){
  if(!/^\d+$/.test(p.entity))return false;
  return p.operation==='delete'?Object.keys(p.payload||{}).length===0:String(p.payload?.id)===p.entity&&['thread','sender','nonce'].every(k=>stageId(p.payload?.[k]))&&(p.payload.body===''||stageId(p.payload.body))&&Number.isSafeInteger(p.payload.created)&&Object.keys(p.payload).every(k=>['id','thread','sender','nonce','body','created'].includes(k));
 }
 return false;
}
const pack=e=>({service:{stringValue:e.service},seq:{integerValue:String(e.seq)},op:{stringValue:e.op},body:{stringValue:e.body},hash:{stringValue:e.hash}});
function unpack(doc,name){
 if(!doc||doc.name!==name||!doc.fields||Object.keys(doc.fields).length!==keys.length)return null;
 return {service:doc.fields.service?.stringValue,seq:Number(doc.fields.seq?.integerValue),op:doc.fields.op?.stringValue,body:doc.fields.body?.stringValue,hash:doc.fields.hash?.stringValue};
}
function mirrorFailure(code,target,phase,kind){
 const error=new Error(code);error.stageDiagnostic={target,phase,kind};return error;
}
export class FirestoreStageMirror{
 constructor({target,run,token,fetcher=fetch,timeout=12000}){
  if(!Object.hasOwn(projects,target)||!stageId(run)||typeof token!=='function'||!Number.isSafeInteger(timeout)||timeout<100||timeout>30000)throw Error('invalid staging configuration');
  this.target=target;this.service=target.startsWith('meet')?'meet':'chat';this.token=token;this.fetcher=fetcher;this.timeout=timeout;
  this.name='projects/'+projects[target]+'/databases/(default)/documents/zad_staging_runs/'+run+'/events';
  this.root='https://firestore.googleapis.com/v1/'+this.name;
 }
 async request(suffix,method,body){
  const access=await this.token(this.target);
  if(typeof access!=='string'||!access||access.length>8192||/[\r\n]/.test(access))throw mirrorFailure('AUTH_UNAVAILABLE',this.target,method,'TOKEN_NOT_READY');
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),this.timeout);
  let response;
  try{
   // manual is supported on the original Worker compatibility date.
   // Never forward authorization to a redirect destination.
   response=await this.fetcher(this.root+suffix,{method,headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},redirect:'manual',signal:controller.signal,...body&&{body:JSON.stringify(body)}});
   if(response.status>=300&&response.status<400)throw mirrorFailure('MIRROR_REDIRECT',this.target,method,'HTTP_'+response.status);
   let doc=null;
   if(response.ok){
    try{doc=await response.json()}catch{throw mirrorFailure('MIRROR_INVALID_JSON',this.target,method,'HTTP_'+response.status)}
   }else {try{await response.body?.cancel()}catch{}}
   return {status:response.status,doc};
  }catch(err){
   if(err?.stageDiagnostic)throw err;
   const kind=controller.signal.aborted||err?.name==='AbortError'?'TIMEOUT':err?.name==='TypeError'?'TYPE_ERROR':'NETWORK_ERROR';
   throw mirrorFailure('MIRROR_UNAVAILABLE',this.target,method,kind);
  }finally{clearTimeout(timer)}
 }
 async createOrRead(e){
  if(e?.service!==this.service||!synthetic(e)||!await authentic(e))throw Error('SYNTHETIC_ONLY');
  const r=await this.request('?documentId='+e.seq,'POST',{fields:pack(e)});
  if(r.status===409)return this.read(e.seq);
  if(r.status!==200)throw mirrorFailure('CREATE_'+r.status,this.target,'POST','HTTP_'+r.status);
  const observed=unpack(r.doc,this.name+'/'+e.seq);
  if(!await equalEvent(e,observed))throw Error('MIRROR_CONFLICT');
  return observed;
 }
 async read(seq){
  if(!seqOK(seq))throw Error('invalid sequence');
  const r=await this.request('/'+seq,'GET');
  if(r.status===404)return null;
  if(r.status!==200)throw mirrorFailure('READ_'+r.status,this.target,'GET','HTTP_'+r.status);
  const e=unpack(r.doc,this.name+'/'+seq);
  if(!e||e.service!==this.service||e.seq!==seq||!synthetic(e)||!await authentic(e))throw Error('MIRROR_CONFLICT');
  return e;
 }
}
// Source owns the transactional outbox, sequence and durable checkpoint. Mirrors
// cannot execute business side effects. Fail closed on lack of canonical authority.
export class StageRouter{
 constructor(source,targets,checkpoint=id=>id){this.source=source;this.targets=targets;this.checkpoint=checkpoint;this.running=new Map()}
 async flush(id,limit=30){
  if(!Object.hasOwn(projects,id)||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('invalid flush');
  if(this.running.has(id))return this.running.get(id);
  const work=this._flush(id,limit);this.running.set(id,work);
  try{return await work}finally{this.running.delete(id)}
 }
 async _flush(id,limit){
  const service=id.startsWith('meet')?'meet':'chat',cursor=this.checkpoint(id);
  for(let i=0;i<limit;i++){
   const seq=(await this.source.cursor(cursor))+1;
   const e=await this.source.entry(service,seq);if(!e)break;
   if(!await equalEvent(e,await this.targets[id].createOrRead(e)))throw Error('MIRROR_CONFLICT');
   await this.source.ack(cursor,seq);
  }
  return this.source.cursor(cursor);
 }
 async read(service,entity){
  if(!Object.hasOwn(ROUTES,service))throw Error('invalid service');
  // Source errors intentionally propagate; do not allow a disconnected replica
  // to bypass authorization, current deletion state or authoritative ordering.
  for(let attempt=0;attempt<3;attempt++){
   const seq=await this.source.latest(service,entity);
   if(seq==null)return null;
   const e=await this.source.entry(service,seq);
   if(!await authentic(e)||!synthetic(e))throw Error('SYNTHETIC_ONLY');
   const head=await this.source.head(service);
   for(const id of ROUTES[service]){
    if(await this.source.cursor(this.checkpoint(id))!==head)continue;
    let observed;try{observed=await this.targets[id].read(seq)}catch{continue}
    if(await equalEvent(e,observed)&&await this.source.head(service)===head&&await this.source.latest(service,entity)===seq)return projection(e,id);
   }
   if(await this.source.latest(service,entity)===seq)return projection(e,'authoritative');
  }
  throw Error('SOURCE_CHANGED_RETRY');
 }
}
function projection(e,source){
 const p=JSON.parse(e.body);
 if(p.operation==='delete'||(e.service==='chat'&&p.payload.body===''))return {source,deleted:true,entity:p.entity};
 return {source,deleted:false,entity:p.entity,data:p.payload};
}
