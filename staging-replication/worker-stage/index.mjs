import {Source} from './source.mjs';
import {FirestoreStageMirror,StageRouter,LIVE_STAGING_PROJECTS} from './runtime.mjs';
const ids=Object.keys(LIVE_STAGING_PROJECTS);
const steps=['initial','failover','during-outage','deletion','recovery'];
const reply=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const validRun=x=>typeof x==='string'&&/^test-[a-z0-9-]{1,90}$/.test(x);
const active=e=>e.STAGE_ONLY==='yes'&&validRun(e.RUN)&&typeof e.KEY==='string'&&e.KEY.length===64&&Date.now()<Number(e.EXPIRES);
const auth=(req,e)=>active(e)&&req.method==='POST'&&req.headers.get('Authorization')==='Bearer '+e.KEY;
const message={thread:'test-thread',sender:'test-sender',peer:'test-peer',nonce:'test-nonce',body:'test-message',created:100};
const room={id:'test-room',title:'test-initial',start:100,end:200,ended:null};
const check=(x,label)=>{if(!x)throw Error('CHECK_'+label)};
export class ZadStage{
 constructor(ctx,env){this.env=env;this.source=new Source(ctx.storage);}
 async fetch(req){
  const e=this.env,s=this.source;
  if(!auth(req,e))return reply({ok:false,error:'DENIED'},403);
  const step=new URL(req.url).pathname.slice(1);
  if(step==='probe')return reply({ok:true,step:'probe',storage:'ready',progress:s.progress()});
  const pos=steps.indexOf(step)+1;
  if(pos===0)return reply({ok:false,error:'UNKNOWN_STEP'},404);
  if(this.busy)return reply({ok:false,error:'BUSY'},409);
  if(pos<=s.progress())return reply({ok:true,step,alreadyComplete:true,...s.summary()});
  if(pos!==s.progress()+1)return reply({ok:false,error:'BAD_STEP'},409);
  const unavailable=new Set(step==='failover'||step==='during-outage'||step==='deletion'?['meet1','chat1']:[]);
  const targets=Object.fromEntries(ids.map(id=>[id,new FirestoreStageMirror({
   target:id,run:e.RUN,token:async()=>e[id.toUpperCase()],
   fetcher:async(...args)=>{if(unavailable.has(id))throw Error('SIMULATED_PRIMARY_UNAVAILABLE');return fetch(...args)}
  })]));
  const r=new StageRouter(s,targets);
  const sync=async ts=>{for(const t of ts)await r.flush(t);};
  this.busy=true;
  try{
   if(step==='initial'){
    s.room(room);const m=await s.message(message),again=await s.message(message);
    check(m.id===again.id&&again.duplicate,'CHAT_RETRY');
    await sync(ids);
    check((await r.read('meet',room.id)).source==='meet1','MEET_PRIMARY');
    check((await r.read('chat',m.id)).source==='chat1','CHAT_PRIMARY');
   }else if(step==='failover'){
    check((await r.read('meet',room.id)).source==='meet2','MEET_BACKUP');
    const chat=await s.message(message);check((await r.read('chat',chat.id)).source==='chat2','CHAT_BACKUP');
   }else if(step==='during-outage'){
    s.room({...room,title:'test-updated'});
    const second=await s.message({...message,nonce:'test-nonce-two',body:'test-second',created:101});
    await sync(['meet2','chat2']);
    const m=await r.read('meet',room.id),c=await r.read('chat',second.id);
    check(m.source==='meet2'&&m.data.title==='test-updated','MEET_LATEST');
    check(c.source==='chat2'&&c.data.body==='test-second','CHAT_LATEST');
   }else if(step==='deletion'){
    const old=await s.message(message);s.deleteMessage(old.id);s.removeRoom(room.id);
    // Before copying the tombstone, authoritative state must win.
    check((await r.read('meet',room.id)).deleted===true,'MEET_DELETE');
    check((await r.read('chat',old.id)).deleted===true,'CHAT_DELETE');
    await sync(['meet2','chat2']);
    check((await r.read('meet',room.id)).source==='meet2','MEET_DELETE_BACKUP');
    check((await r.read('chat',old.id)).source==='chat2','CHAT_DELETE_BACKUP');
   }else if(step==='recovery'){
    await sync(ids);
    const old=await s.message(message);
    check(old.duplicate,'NO_RESURRECTION');
    check((await r.read('chat',old.id)).deleted===true,'CHAT_STILL_DELETED');
    check((await r.read('meet',room.id)).deleted===true,'MEET_STILL_DELETED');
    const q=s.summary();
    check(q.rooms===0&&q.messages===2&&q.approvals===0&&q.heads.meet===3&&q.heads.chat===3,'EXACT_COUNTS');
    for(const t of ids)check(q.checkpoints[t]===3,'SYNC_'+t);
   }else return reply({ok:false,error:'UNKNOWN_STEP'},404);
   s.finish(pos);
   return reply({ok:true,step,simulatedPrimaryOutage:unavailable.size>0,...s.summary()});
  }catch(err){
   const message=String(err?.message||'FAIL');
   const safe=/^(CHECK_[A-Z0-9_]+|MIRROR_(UNAVAILABLE|CONFLICT|REDIRECT|INVALID_JSON)|CREATE_\d+|READ_\d+|AUTH_UNAVAILABLE|SYNTHETIC_ONLY|IDEMPOTENCY_CONFLICT|BAD_CHECKPOINT|THREAD_CONFLICT)$/.test(message)?message:'STAGE_FAILED';
   const d=err?.stageDiagnostic;
   const diagnostic=d&&ids.includes(d.target)&&['GET','POST'].includes(d.phase)&&/^(HTTP_[1-5][0-9][0-9]|TIMEOUT|TYPE_ERROR|NETWORK_ERROR|TOKEN_NOT_READY)$/.test(d.kind)?{target:d.target,phase:d.phase,kind:d.kind}:undefined;
   return reply({ok:false,step,error:safe,...diagnostic&&{diagnostic}},502);
  }finally{this.busy=false}
 }
}
export default {
 async fetch(req,e){
  if(new URL(req.url).pathname==='/health')return new Response(active(e)?'ZAD_STAGE_READY':'ZAD_STAGE_DISABLED',{headers:{'Cache-Control':'no-store'}});
  if(!auth(req,e))return reply({ok:false,error:'DENIED'},403);
  const path=new URL(req.url).pathname;
  if(!['/probe',...steps.map(s=>'/'+s)].includes(path))return reply({ok:false,error:'UNKNOWN_STEP'},404);
  try{
   // Use an internal request and the explicit DO binding, never public same-zone fetch.
   const stub=e.STAGE.get(e.STAGE.idFromName(e.RUN));
   const internal=new Request('https://stage.internal'+path,{method:'POST',headers:{Authorization:req.headers.get('Authorization')}});
   return await stub.fetch(internal);
  }catch(err){
   const kind=['Error','TypeError','RangeError','DOMException'].includes(err?.name)?err.name:'Unknown';
   return reply({ok:false,error:'DO_BINDING_FAILED',kind},502);
  }
 }
};
