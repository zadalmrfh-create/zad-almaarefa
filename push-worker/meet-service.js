// Existing public requests, scheduling and notification checks stay with their existing handler.
import push,{ChatNotifications as Notifications} from './worker.js';
import {SignJWT,importPKCS8} from 'jose';
import {cairoMinute,fields} from './reminders.js';
import {recordMeetAttendance} from './attendance.js';

export default {
 ...push,
 async fetch(request,env,ctx){
  const response=await push.fetch(request,env,ctx);
  if(request.method==='OPTIONS'&&response.ok)response.headers.set('X-Zad-Roll','1');
  return response
 }
};
const base=e=>'https://firestore.googleapis.com/v1/projects/'+e.PROJECT_ID+'/databases/(default)/documents';
let cached;
async function datastoreToken(e){
 if(cached&&cached.expires>Date.now()+60000)return cached.token;
 const a=JSON.parse(e.PUSH_SERVICE_ACCOUNT);
 if(a.project_id!==e.PROJECT_ID)throw Error('PROJECT_MISMATCH');
 const key=await importPKCS8(a.private_key,'RS256');
 const url='https://oauth2.googleapis.com/token';
 const assertion=await new SignJWT({scope:'https://www.googleapis.com/auth/datastore'})
  .setProtectedHeader({alg:'RS256'}).setIssuer(a.client_email).setAudience(url).setIssuedAt().setExpirationTime('5m').sign(key);
 const res=await fetch(url,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
 const data=await res.json();
 if(!res.ok||!data.access_token)throw Error('TOKEN_UNAVAILABLE');
 cached={token:data.access_token,expires:Date.now()+Math.min(data.expires_in||300,3600)*1000};
 return cached.token
}
async function google(e,url,body){
 const r=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+await datastoreToken(e),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 return {r,j:await r.json()}
}
async function profile(e,uid){
 const {r,j}=await google(e,base(e)+'/users/'+encodeURIComponent(uid));
 if(r.status===404)return {};
 if(!r.ok)throw Error('PROFILE_UNAVAILABLE');
 return fields(j)
}
export class ChatNotifications extends Notifications {
 async notifyMeet(...args){return super.notifyMeet(...args)}
 async notifyChat(...args){return super.notifyChat(...args)}
 async recordAttendance(job){return recordMeetAttendance(this.env,job,{google,profile,base,cairoMinute})}
}
