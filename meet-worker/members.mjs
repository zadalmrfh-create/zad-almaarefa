// Authoritative access lives beside the rooms. Only the verified owner can grant roles.
const valid=u=>u&&/^[-\w]{1,128}$/.test(u.uid)&&typeof u.uid==='string';
const roles=['teacher','student'];
export function member(u,role){
 if(!valid(u)||![...roles,'pending','blocked'].includes(role))throw Error('member');
 return {uid:u.uid,role,name:String(u.name||'مشارك').trim().slice(0,90)||'مشارك',email:String(u.email||'').slice(0,254)}
}
export function resolve(user,entry,rooms){
 if(user.role==='admin')return user;
 if(entry)return roles.includes(entry.role)?entry:null;
 // Only a current or future assignment made by an administrator carries over.
 for(const r of rooms)if(!r.ended&&r.end>Date.now()){
  const assigned=r.people.find(p=>p.uid===user.uid);
  if(assigned)return member({...user,name:assigned.name},assigned.role)
 }
 return null
}
export function jobs(sql){
 sql.exec('CREATE TABLE IF NOT EXISTS transfers (id TEXT PRIMARY KEY, payload TEXT NOT NULL)');
 return (id,data)=>sql.exec('INSERT OR IGNORE INTO transfers VALUES (?,?)',id,JSON.stringify(data))
}
export const summary=r=>({id:r.id,title:r.title,start:r.start,teacher:r.teacher,ended:r.ended,people:r.people});
