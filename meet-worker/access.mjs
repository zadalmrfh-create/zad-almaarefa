const project='zad-meet-6018a';
const oauth='https://oauth2.googleapis.com/token';
const encode=s=>btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const bytes=new TextEncoder();
let cached;
async function authorize(raw){
 const key=JSON.parse(raw);
 if(key.project_id!==project||key.client_email!=='zad-meet-worker@'+project+'.iam.gserviceaccount.com')throw Error('account');
 const now=Math.floor(Date.now()/1000);
 if(cached?.id===key.private_key_id&&cached?.until>now)return cached.token;
 const der=atob(key.private_key.replace(/-----[^-]+-----|\s/g,''));
 const signer=await crypto.subtle.importKey('pkcs8',Uint8Array.from(der,c=>c.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 const data=encode(JSON.stringify({alg:'RS256',typ:'JWT'}))+'.'+encode(JSON.stringify({
  iss:key.client_email,scope:'https://www.googleapis.com/auth/datastore',aud:oauth,iat:now,exp:now+600
 }));
 const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',signer,bytes.encode(data));
 const body=new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:data+'.'+encode(String.fromCharCode(...new Uint8Array(signature)))});
 const res=await fetch(oauth,{method:'POST',body,redirect:'error',signal:AbortSignal.timeout(4000)});
 if(!res.ok)throw Error('oauth_'+res.status);
 const {access_token:token,expires_in}=await res.json();
 if(!token)throw Error('oauth');
 cached={id:key.private_key_id,token,until:now+Number(expires_in)-90};
 return token
}

// Private, server-side copy in the standalone Meet project. Never use a stale backup to authorize.
export async function backup(env,members){
 try{
  const token=await authorize(env.MEET_SERVICE_ACCOUNT);
  const profiles=JSON.stringify(members.map(({uid,name,role})=>({uid,name,role})));
  const res=await fetch('https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/meetPrivate/roster',{
   method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({fields:{profiles:{stringValue:profiles},updated:{integerValue:String(Date.now())}}}),redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!res.ok)throw Error();
 }catch{console.warn('MEET_ROSTER_BACKUP_FAILED')}
}
