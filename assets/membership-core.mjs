export const PERIODS=Object.freeze({monthly:30,quarterly:90,annual:365});
export const LABELS=Object.freeze({monthly:'شهري - 30 يومًا',quarterly:'ربع سنوي - 90 يومًا',annual:'سنوي - 365 يومًا',legacy:'اشتراك المكتبة السابق'});
export function validPrice(p){return Number.isSafeInteger(p)&&p>=100&&p<=100000000;}
export function plans(settings={}){return Object.entries(PERIODS).flatMap(([id,days])=>{const p=settings.membershipPlans?.[id];return settings.membershipEnabled===true&&p?.enabled===true&&validPrice(p.pricePiastres)?[{id,days,pricePiastres:p.pricePiastres}]:[];});}
export function millis(t){return typeof t?.toMillis==='function'?t.toMillis():NaN;}
export function active(g,now=Date.now()){return g?.status==='active'&&(!Object.hasOwn(g,'expiresAt')||millis(g.expiresAt)>now);}
export function permanent(g){return g?.status==='active'&&!Object.hasOwn(g,'expiresAt');}
export function nextExpiry(g,days,now){if(!Object.values(PERIODS).includes(days)||!Number.isSafeInteger(now))throw Error('Invalid duration');if(permanent(g))throw Error('Existing unlimited subscription');return Math.max(now,active(g,now)?millis(g.expiresAt):now)+days*86400000;}
export function validRequest(r){return Object.hasOwn(PERIODS,r.planId)&&PERIODS[r.planId]===r.planDays&&validPrice(r.amountPiastres);}
export function refKey(r){const s=String(r.reference??'').trim().toLowerCase();if(s.length<4||s.length>100)throw Error('Invalid reference');return encodeURIComponent(s);}
