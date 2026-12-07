export const validUid=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[\x00-\x1f/]/.test(x);
export const validNonce=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/i.test(x);
export const validText=x=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=1500;
export function mayChat(a,b,assigned=false){return !!a&&!!b&&a.uid!==b.uid&&(['admin','student','teacher'].includes(a.role))&&(['admin','student','teacher'].includes(b.role))&&(a.role==='admin'||b.role==='admin'||(assigned&&((a.role==='teacher'&&b.role==='student')||(b.role==='teacher'&&a.role==='student'))));}
export function member(t,uid){return !!t&&(t.a===uid||t.b===uid);}
export function peerOf(t,uid){return member(t,uid)?(t.a===uid?t.b:t.a):null;}
export function unread(t,uid){return member(t,uid)&&t.last_id>(t.a===uid?t.read_a:t.read_b);}
export function pair(a,b){if(!validUid(a)||!validUid(b)||a===b)throw Error('INVALID_PEER');return [a,b].sort();}
export const FILE_MAX=5*1024*1024;
export const PART_MAX=1048576;
export const splitFile=data=>{const parts=[];for(let i=0;i<data.length;i+=PART_MAX)parts.push(data.slice(i,i+PART_MAX));return parts;};
export const fileTypes=['image/jpeg','image/png','image/webp','application/pdf','audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav'];
export function validateFile(f){if(!f||!fileTypes.includes(f.mime)||typeof f.name!=='string'||!f.name.trim()||f.name.length>100||/[\x00-\x1f\x7f/\\]/.test(f.name)||typeof f.data!=='string'||f.data.length>4*Math.ceil(FILE_MAX/3)||f.data.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(f.data))throw Error('INVALID_FILE');const size=f.data.length/4*3-(f.data.endsWith('==')?2:f.data.endsWith('=')?1:0);if(!size||size>FILE_MAX)throw Error('FILE_TOO_LARGE');const raw=atob(f.data.slice(0,24));const bytes=Array.from(raw.slice(0,16),x=>x.charCodeAt(0));const is=(...xs)=>xs.every((v,i)=>bytes[i]===v);const s=raw.slice(0,16);const ok=({'image/jpeg':()=>is(255,216,255),'image/png':()=>is(137,80,78,71,13,10,26,10),'image/webp':()=>s.startsWith('RIFF')&&s.slice(8,12)==='WEBP','application/pdf':()=>s.startsWith('%PDF-'),'audio/webm':()=>is(26,69,223,163),'audio/ogg':()=>s.startsWith('OggS'),'audio/mp4':()=>s.slice(4,8)==='ftyp','audio/mpeg':()=>s.startsWith('ID3')||(bytes[0]===255&&(bytes[1]&224)===224),'audio/wav':()=>s.startsWith('RIFF')&&s.slice(8,12)==='WAVE'})[f.mime]();if(!ok)throw Error('INVALID_FILE');return {...f,name:f.name.trim(),bytes:size};}
export function receipt(id,read,delivered){return id<=read?'read':id<=delivered?'delivered':'sent';}
