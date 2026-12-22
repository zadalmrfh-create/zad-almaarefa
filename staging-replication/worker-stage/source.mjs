// Isolated staging source, using the same rooms and chat_messages layouts as Zad.
// No bindings to real platform storage. Only generated test fixture identifiers.
const testId=x=>typeof x==='string'&&/^test-[a-z0-9-]{1,90}$/.test(x);
const serviceOK=s=>s==='meet'||s==='chat';
const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),x=>x.toString(16).padStart(2,'0')).join('');
const ddl=[
 "CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,data TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS approvals(id TEXT PRIMARY KEY)",
 "CREATE TABLE IF NOT EXISTS chat_threads(id TEXT PRIMARY KEY,a TEXT NOT NULL,b TEXT NOT NULL,updated INTEGER NOT NULL,last_id INTEGER NOT NULL DEFAULT 0,read_a INTEGER NOT NULL DEFAULT 0,read_b INTEGER NOT NULL DEFAULT 0,UNIQUE(a,b),CHECK(a<b))",
 "CREATE TABLE IF NOT EXISTS chat_messages(id INTEGER PRIMARY KEY AUTOINCREMENT,thread TEXT NOT NULL REFERENCES chat_threads(id),sender TEXT NOT NULL,body TEXT NOT NULL,created INTEGER NOT NULL,nonce TEXT NOT NULL,UNIQUE(sender,nonce))",
 "CREATE TRIGGER IF NOT EXISTS chat_new_message AFTER INSERT ON chat_messages BEGIN UPDATE chat_threads SET updated=NEW.created,last_id=NEW.id,read_a=CASE WHEN a=NEW.sender THEN NEW.id ELSE read_a END,read_b=CASE WHEN b=NEW.sender THEN NEW.id ELSE read_b END WHERE id=NEW.thread; END",
 "CREATE TABLE IF NOT EXISTS stage_nonce(sender TEXT NOT NULL,nonce TEXT NOT NULL,fingerprint TEXT NOT NULL,PRIMARY KEY(sender,nonce))",
 "CREATE TABLE IF NOT EXISTS stage_events(service TEXT NOT NULL,seq INTEGER NOT NULL,entity TEXT NOT NULL,operation TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(service,seq))",
 "CREATE INDEX IF NOT EXISTS stage_event_entity ON stage_events(service,entity,seq DESC)",
 "CREATE TABLE IF NOT EXISTS stage_cursor(target TEXT PRIMARY KEY,seq INTEGER NOT NULL)",
 "CREATE TABLE IF NOT EXISTS stage_progress(id INTEGER PRIMARY KEY CHECK(id=1),step INTEGER NOT NULL)",
];
export class Source{
 constructor(storage){this.storage=storage;this.sql=storage.sql;for(const q of ddl)this.sql.exec(q)}
 rows(q,...args){return this.sql.exec(q,...args).toArray()}
 one(q,...args){return this.rows(q,...args)[0]||null}
 tx(f){return this.storage.transactionSync(f)}
 head(s){if(!serviceOK(s))throw Error('BAD_SERVICE');return Number(this.one("SELECT COALESCE(MAX(seq),0) n FROM stage_events WHERE service=?",s).n)}
 latest(s,id){return this.one("SELECT MAX(seq) seq FROM stage_events WHERE service=? AND entity=?",s,String(id)).seq}
 cursor(t){return Number(this.one("SELECT seq FROM stage_cursor WHERE target=?",t)?.seq||0)}
 add(s,id,op,payload){
  const seq=this.head(s)+1;if(seq>100)throw Error('STAGE_EVENT_LIMIT');
  this.sql.exec("INSERT INTO stage_events VALUES(?,?,?,?,?)",s,seq,String(id),op,JSON.stringify(payload));
 }
 async entry(s,seq){
  const e=this.one("SELECT * FROM stage_events WHERE service=? AND seq=?",s,seq);if(!e)return null;
  const op=JSON.stringify([e.entity,e.seq]),body=JSON.stringify({entity:e.entity,operation:e.operation,payload:JSON.parse(e.payload)});
  return {service:s,seq:e.seq,op,body,hash:await hash(JSON.stringify([s,e.seq,op,body]))};
 }
 ack(target,seq){
  if(!['meet1','meet2','chat1','chat2'].includes(target))throw Error('BAD_TARGET');
  this.tx(()=>{const prev=this.cursor(target);if(seq<=prev)return;if(seq!==prev+1||seq>this.head(target.startsWith('meet')?'meet':'chat'))throw Error('BAD_CHECKPOINT');
   this.sql.exec("INSERT INTO stage_cursor VALUES(?,?) ON CONFLICT(target) DO UPDATE SET seq=excluded.seq",target,seq);
  });
 }
 room(r,hook=()=>{}){
  if(!testId(r?.id)||!testId(r?.title)||!['start','end','ended'].every(k=>r[k]===null||Number.isSafeInteger(r[k])))throw Error('SYNTHETIC_ONLY');
  const data={id:r.id,title:r.title,start:r.start,end:r.end,ended:r.ended};
  return this.tx(()=>{const prev=this.one("SELECT data FROM rooms WHERE id=?",r.id);
   if(prev?.data===JSON.stringify(data))return false;
   this.sql.exec("INSERT INTO rooms VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",r.id,JSON.stringify(data));hook();
   this.add('meet',r.id,'upsert',data);return true;
  });
 }
 removeRoom(id){if(!testId(id))throw Error('SYNTHETIC_ONLY');return this.tx(()=>{
  if(!this.one("SELECT id FROM rooms WHERE id=?",id))return false;
  this.sql.exec("DELETE FROM rooms WHERE id=?",id);this.add('meet',id,'delete',{});return true;
 })}
 async message({thread,sender,peer,nonce,body,created},hook=()=>{}){
  if(![thread,sender,peer,nonce,body].every(testId)||sender===peer||!Number.isSafeInteger(created))throw Error('SYNTHETIC_ONLY');
  const fp=await hash(JSON.stringify([thread,sender,peer,nonce,body]));
  return this.tx(()=>{
   const old=this.one("SELECT id,thread FROM chat_messages WHERE sender=? AND nonce=?",sender,nonce);
   if(old){if(old.thread!==thread||this.one("SELECT fingerprint FROM stage_nonce WHERE sender=? AND nonce=?",sender,nonce)?.fingerprint!==fp)throw Error('IDEMPOTENCY_CONFLICT');return {id:old.id,duplicate:true}}
   const [a,b]=[sender,peer].sort();
   this.sql.exec("INSERT OR IGNORE INTO chat_threads(id,a,b,updated) VALUES(?,?,?,?)",thread,a,b,created);
   const t=this.one("SELECT a,b FROM chat_threads WHERE id=?",thread);
   if(t?.a!==a||t?.b!==b)throw Error('THREAD_CONFLICT');
   this.sql.exec("INSERT INTO chat_messages(thread,sender,body,created,nonce) VALUES(?,?,?,?,?)",thread,sender,body,created,nonce);
   const m=this.one("SELECT id,thread,sender,body,created,nonce FROM chat_messages WHERE sender=? AND nonce=?",sender,nonce);
   this.sql.exec("INSERT INTO stage_nonce VALUES(?,?,?)",sender,nonce,fp);hook();
   this.add('chat',m.id,'upsert',m);return {id:m.id,duplicate:false};
  });
 }
 deleteMessage(id){return this.tx(()=>{
  const m=this.one("SELECT id,thread,sender,body,created,nonce FROM chat_messages WHERE id=?",Number(id));
  if(!m||m.body==='')return false;
  m.body='';this.sql.exec("UPDATE chat_messages SET body='' WHERE id=?",m.id);
  this.add('chat',m.id,'upsert',m);return true;
 })}
 progress(){return Number(this.one("SELECT step FROM stage_progress WHERE id=1")?.step||0)}
 finish(step){this.tx(()=>{if(step!==this.progress()+1)throw Error("BAD_STEP");this.sql.exec("INSERT INTO stage_progress VALUES(1,?) ON CONFLICT(id) DO UPDATE SET step=excluded.step",step)})}
 summary(){return {rooms:this.one("SELECT COUNT(*) n FROM rooms").n,messages:this.one("SELECT COUNT(*) n FROM chat_messages").n,approvals:this.one("SELECT COUNT(*) n FROM approvals").n,heads:{meet:this.head('meet'),chat:this.head('chat')},checkpoints:Object.fromEntries(['meet1','meet2','chat1','chat2'].map(t=>[t,this.cursor(t)]))}}
}
