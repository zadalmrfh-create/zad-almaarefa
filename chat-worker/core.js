export const validUid=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[\x00-\x1f/]/.test(x);
export const validNonce=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/i.test(x);
export const validText=x=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=1500;
export function mayChat(a,b,assigned=false){return !!a&&!!b&&a.uid!==b.uid&&(['admin','student','teacher'].includes(a.role))&&(['admin','student','teacher'].includes(b.role))&&(a.role==='admin'||b.role==='admin'||(assigned&&((a.role==='teacher'&&b.role==='student')||(b.role==='teacher'&&a.role==='student'))));}
export function member(t,uid){return !!t&&(t.a===uid||t.b===uid);}
export function peerOf(t,uid){return member(t,uid)?(t.a===uid?t.b:t.a):null;}
export function unread(t,uid){return member(t,uid)&&t.last_id>(t.a===uid?t.read_a:t.read_b);}
export function pair(a,b){if(!validUid(a)||!validUid(b)||a===b)throw Error('INVALID_PEER');return [a,b].sort();}
