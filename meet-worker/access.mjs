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

// Store only a short grant. Never accept an administrator role from the mirror.
async function stamp(raw,uid,role,name,checked){
 const key=await crypto.subtle.importKey('raw',bytes.encode(JSON.parse(raw).private_key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const tag=await crypto.subtle.sign('HMAC',key,bytes.encode(JSON.stringify(['meet-access-v1',uid,role,name,checked])));
 return encode(String.fromCharCode(...new Uint8Array(tag)))
}
export async function access(env,uid,grant){
 if(!env.MEET_SERVICE_ACCOUNT){console.warn('MEET_SYNC missing_secret');return}
 try{
  const token=await authorize(env.MEET_SERVICE_ACCOUNT);
  const url='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/meetAccess/'+uid;
  const opts={headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(3000)};
  if(grant){
   opts.method='PATCH';
   opts.body=JSON.stringify({fields:{stamp:{stringValue:await stamp(env.MEET_SERVICE_ACCOUNT,uid,grant.role,grant.name,grant.checked)},role:{stringValue:grant.role},name:{stringValue:grant.name},checked:{integerValue:String(grant.checked)}}});
  }
  const res=await fetch(url,opts);
  if(!grant&&res.status===404)return;
  if(!res.ok)throw Error('database_'+res.status);
  if(grant){console.info('MEET_SYNC saved');return}
  const {fields:f}=await res.json();
  const role=f?.role?.stringValue,name=f?.name?.stringValue,age=Date.now()-Number(f?.checked?.integerValue);
  if(age>=0&&age<120000&&['student','teacher'].includes(role)&&typeof name==='string'&&name.length<=90&&f.stamp?.stringValue===await stamp(env.MEET_SERVICE_ACCOUNT,uid,role,name,Number(f.checked.integerValue))){
   console.info('MEET_SYNC hit');
   return {uid,role,name:name.slice(0,90)}
  }
 }catch(e){
  console.warn('MEET_SYNC',/^(account|oauth(_\d{3})?|database_\d{3})$/.test(e.message)?e.message:'unavailable')
 }
}
