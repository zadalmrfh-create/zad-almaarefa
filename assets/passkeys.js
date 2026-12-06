import {PASSKEY_API} from './passkeys-config.js';
export const enabled=Boolean(PASSKEY_API && window.isSecureContext && window.PublicKeyCredential);
async function request(path,body={},token){const r=await fetch(PASSKEY_API.replace(/\/$/,'')+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw new Error(data.error||'تعذر الاتصال');return data;}
async function browser(){return import('https://cdn.jsdelivr.net/npm/@simplewebauthn/browser@13.2.2/+esm');}
export async function loginPasskey(){const {startAuthentication}=await browser();const {id,options}=await request('/login/options');const response=await startAuthentication({optionsJSON:options});return (await request('/login/verify',{id,response})).token;}
export async function registerPasskey(user){const {startRegistration}=await browser();const token=await user.getIdToken(true);const {id,options}=await request('/register/options',{},token);const response=await startRegistration({optionsJSON:options});return request('/register/verify',{id,response},token);}
export async function revokePasskeys(user){return request('/revoke',{},await user.getIdToken(true));}
