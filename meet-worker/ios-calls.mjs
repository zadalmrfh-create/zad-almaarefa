import {eligibleNotice} from './notices.mjs';
const topic='com.zadalmarefa.meet.ios.voip';
const enabled=e=>!!(e.APNS_TEAM_ID&&e.APNS_KEY_ID&&e.APNS_PRIVATE_KEY);
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const part=o=>encode(new TextEncoder().encode(JSON.stringify(o)));
let cached;
async function jwt(env){
 const now=Math.floor(Date.now()/1000),kid=env.APNS_KEY_ID,iss=env.APNS_TEAM_ID;
 if(cached?.kid===kid&&cached.iss===iss&&now-cached.at<2700)return cached.value;
 const raw=env.APNS_PRIVATE_KEY.replaceAll('\\n','').replace(/-----[^-]+-----|\s/g,'');
 const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(raw),c=>c.charCodeAt(0)),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const input=part({alg:'ES256',kid})+'.'+part({iss,iat:now});
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(input));
 const value=input+'.'+encode(new Uint8Array(sig));
 cached={kid,iss,at:now,value};return value
}
export function initApple(sql){
 sql.exec('CREATE TABLE IF NOT EXISTS iosDevices(token TEXT PRIMARY KEY,uid TEXT,binding TEXT UNIQUE,sandbox INTEGER,expires INTEGER)');
 sql.exec('CREATE INDEX IF NOT EXISTS iosOwner ON iosDevices(uid)');
 sql.exec('CREATE TABLE IF NOT EXISTS iosRings(room TEXT,token TEXT,until INTEGER,PRIMARY KEY(room,token))')
}
export function registerApple(a,{uid,token,binding,sandbox,remove}){
 const sql=a.sql;
 if(typeof token!=='string'||!/^([a-f0-9]{2}){32,128}$/.test(token)||typeof binding!=='string'||!/^[-a-fA-F0-9]{36}$/.test(binding))return new Response(null,{status:400});
 if(remove===true){
  sql.exec('DELETE FROM iosDevices WHERE uid=? AND token=? AND binding=?',uid,token,binding);
  return Response.json({ok:true})
 }
 if(!['teacher','student'].includes(a.lookup(uid)?.role)||typeof sandbox!=='boolean')return new Response(null,{status:403});
 if(!enabled(a.env))return new Response(null,{status:503});
 sql.exec('INSERT OR REPLACE INTO iosDevices VALUES(?,?,?,?,?)',token,uid,binding,+sandbox,Date.now()+30*86400000);
 sql.exec('DELETE FROM iosDevices WHERE uid=? AND token NOT IN (SELECT token FROM iosDevices WHERE uid=? ORDER BY expires DESC,rowid DESC LIMIT 5)',uid,uid);
 return Response.json({ok:true})
}
export async function wakeApple(a,r,now=Date.now(),transport=fetch){
 const start=r.instant?r.start:r.started,until=Math.min(start+45000,r.end);
 if(!enabled(a.env)||!start||r.ended||r.calendarHidden||now<start||now>=until)return;
 const {sql}=a;
 sql.exec('DELETE FROM iosRings WHERE until<=?',now);
 sql.exec('DELETE FROM iosDevices WHERE expires<=?',now);
 const targets=[];
 const allowed=p=>(r.instant||p.role==='student')&&eligibleNotice(r,p,id=>a.lookup(id))&&!a.hub.peers(r).some(x=>x.uid===p.uid)&&!r.logs?.some(l=>l.uid===p.uid);
 for(const p of r.people){
  if(!allowed(p))continue;
  for(const d of sql.exec('SELECT * FROM iosDevices WHERE uid=?',p.uid)){
   if([...sql.exec('INSERT OR IGNORE INTO iosRings VALUES(?,?,?) RETURNING room',r.id,d.token,until)].length)targets.push({p,d})
  }
 }
 if(!targets.length)return;
 try{
  const authorization='bearer '+await jwt(a.env);
  await Promise.all(targets.map(async({p,d})=>{
   if(r.ended||r.calendarHidden||Date.now()>=until||!allowed(p)||![...sql.exec('SELECT 1 FROM iosDevices WHERE token=? AND binding=? AND uid=?',d.token,d.binding,p.uid)].length)return;
   const uuid=crypto.randomUUID();
   const res=await transport('https://api'+(d.sandbox?'.sandbox':'')+'.push.apple.com/3/device/'+d.token,{
    method:'POST',redirect:'error',headers:{authorization,'apns-id':uuid,'apns-topic':topic,'apns-push-type':'voip','apns-expiration':'0','apns-priority':'10','content-type':'application/json'},
    body:JSON.stringify({aps:{},uuid,room:r.id,until,binding:d.binding})});
   if(!res.ok){
    const reason=(await res.json().catch(()=>({}))).reason;
    if(res.status===410||reason==='BadDeviceToken')sql.exec('DELETE FROM iosDevices WHERE token=? AND binding=?',d.token,d.binding);
    console.warn('Apple call rejected',res.status)
   }
  }))
 }catch{console.warn('Apple call delivery failed')}
}
