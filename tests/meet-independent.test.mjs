import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(p,'utf8');
test('no platform database calls in the live meeting and no polling for the notification bell',()=>{
 for(const f of ['dashboard/meet/identity.js','dashboard/meet/platform.js','dashboard/meet/app.js','meet-worker/worker.mjs','meet-worker/members.mjs']){
  assert.doesNotMatch(read(f),/getFirestore|firebase-firestore|projects\/zad-elmarefa|collection\(db|\.getDoc\(/)
 }
 const text=read('notifications.js');
 assert.doesNotMatch(text,/setInterval\(|getDocs\(/);
 const listeners=[],values=[];let stopped=0;
 const watch=runInNewContext(text.slice(text.indexOf('function watchNotifications'),text.indexOf('function mountUI'))+';watchNotifications',{
  db:{},collection:()=>0,query:()=>0,where:()=>0,limit:()=>0,onSnapshot:(_,f)=>{listeners.push(f);return ()=>stopped++}
 });
 const stop=watch('s',rows=>values.push(rows.map(x=>x.id).join(',')),assert.fail);
 const doc=id=>({id,data:()=>({})});
 assert.equal(listeners.length,2);
 listeners[0]([doc('x')]);listeners[1]([doc('y')]);listeners[0]([doc('z')]);
 assert.deepEqual(values,['x,y','z,y']);stop();assert.equal(stopped,2);
});
