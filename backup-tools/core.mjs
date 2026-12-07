import {randomBytes,scryptSync,createCipheriv,createDecipheriv} from 'node:crypto';
export const ROOT='projects/zad-elmarefa/databases/(default)/documents';
export const LIMIT=10000;
export const RESTORE_COLLECTIONS=new Set(['bookings','lessonAttendance','lessons','manualPaymentLedger','vodafonePayments','studentWeeklyReports','teacherHomeworks','teacherStudentNotes','librarySubscriptions','libraryPaymentRequests','codeExamResults','unitOneExamAttempts','certificates','platformFinanceEntries','events']);
const AAD=Buffer.from('ZAD-FIRESTORE-BACKUP-V1');
export function validate(s){
 if(s?.version!==1||s.root!==ROOT||!Number.isFinite(Date.parse(s.readTime))||!Array.isArray(s.documents)||s.documents.length>LIMIT)throw Error('INVALID_BACKUP');
 const seen=new Set(); for(const d of s.documents){const p=d.name?.slice(ROOT.length+1).split('/'); if(!d.name?.startsWith(ROOT+'/')||!p?.length||p.length%2||p.some(x=>!x||x==='.'||x==='..')||seen.has(d.name)||!d.fields||typeof d.fields!=='object'||Array.isArray(d.fields))throw Error('INVALID_DOCUMENT'); seen.add(d.name);}
 return s;
}
function key(password,salt){if(typeof password!=='string'||password.length<16)throw Error('PASSWORD_MIN_16');return scryptSync(password,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024});}
export function seal(snapshot,password){validate(snapshot);const salt=randomBytes(16),iv=randomBytes(12);const c=createCipheriv('aes-256-gcm',key(password,salt),iv);c.setAAD(AAD);const data=Buffer.concat([c.update(JSON.stringify(snapshot),'utf8'),c.final()]);return JSON.stringify({format:'zad-backup-v1',salt:salt.toString('base64'),iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')});}
export function open(blob,password){const b=JSON.parse(blob);if(b.format!=='zad-backup-v1')throw Error('INVALID_FORMAT');const salt=Buffer.from(b.salt,'base64'),iv=Buffer.from(b.iv,'base64'),tag=Buffer.from(b.tag,'base64');if(salt.length!==16||iv.length!==12||tag.length!==16)throw Error('INVALID_FORMAT');const c=createDecipheriv('aes-256-gcm',key(password,salt),iv);c.setAAD(AAD);c.setAuthTag(tag);return validate(JSON.parse(Buffer.concat([c.update(Buffer.from(b.data,'base64')),c.final()]).toString('utf8')));}
export function counts(s){const out=Object.create(null);for(const d of validate(s).documents){const k=d.name.slice(ROOT.length+1).split('/')[0];out[k]=(out[k]||0)+1;}return out;}
export function eligible(s,collection){if(!RESTORE_COLLECTIONS.has(collection))throw Error('COLLECTION_NOT_ALLOWED');return validate(s).documents.filter(d=>{const p=d.name.slice(ROOT.length+1).split('/');return p.length===2&&p[0]===collection;});}
export function createWrite(d){return {update:{name:d.name,fields:d.fields},currentDocument:{exists:false}};}
export async function collect(api,readTime){const documents=[];let visited=0,calls=0;const request=async (...args)=>{if(++calls>15000)throw Error('REQUEST_LIMIT');return api(...args);};
 async function walk(parent){let token;do{const r=await request('POST',parent+':listCollectionIds',{pageSize:100,readTime,...(token?{pageToken:token}:{})});for(const id of r.collectionIds||[]){let page;do{const params=new URLSearchParams({pageSize:'100',showMissing:'true',readTime,...(page?{pageToken:page}:{})});const list=await request('GET',parent+'/'+id,undefined,false,params);for(const d of list.documents||[]){if(++visited>LIMIT)throw Error('DOCUMENT_LIMIT');if(d.createTime||d.updateTime)documents.push({name:d.name,fields:d.fields||{}});await walk(d.name);}page=list.nextPageToken;}while(page);}token=r.nextPageToken;}while(token);}
 await walk(ROOT);return validate({version:1,root:ROOT,readTime,documents});}
export async function preview(api,docs){const missing=[],existing=[];for(const d of docs){const found=await api('GET',d.name,undefined,true);(found?existing:missing).push(d);}return {missing,existing};}
export async function restore(api,docs){let written=0;for(let i=0;i<docs.length;i+=20){await api('POST',ROOT+':commit',{writes:docs.slice(i,i+20).map(createWrite)});written+=Math.min(20,docs.length-i);}return written;}
