import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
// Execute the actual transaction body with a local in-memory persistence boundary.
test('per-student attendance writes nothing before approval, counts both students once and preserves advance',async()=>{
 const raw=readFileSync('dashboard/admin/meet-bridge.js','utf8');
 const store=new Map([['users/t',{role:'teacher'}],['users/s1',{role:'student'}],['users/s2',{role:'student'}]]);
 const get=async id=>({data:()=>store.get(id),exists:()=>store.has(id)});
 const api=runInNewContext(raw.slice(raw.indexOf('const attendance=')).replaceAll('export async','async')+';({approve,approved})',{
  db:{},auth:{currentUser:{uid:'owner'}},doc:(_,col,id)=>col+'/'+id,getDoc:get,serverTimestamp:()=>100,
  runTransaction:async(_,cb)=>cb({get,set:(id,d)=>store.set(id,d)})
 });
 const r={id:'session',ended:1,teacher:'teacher',people:[{uid:'t'}],title:'Arabic'};
 const a={uid:'s1',name:'A',role:'student'},b={...a,uid:'s2',name:'B'};
 assert.equal(await api.approved(r,a),false);
 await assert.rejects(api.approve({...r,ended:0},a,75,'2026-12-18'));
 await assert.rejects(api.approve(r,a,-1,'2026-12-18'));assert.equal(store.size,3);
 await api.approve(r,a,75,'2026-12-18');await api.approve(r,b,60,'2026-12-18');
 await assert.rejects(api.approve(r,a,90,'2026-12-18'));
 const records=[...store.values()].filter(x=>x.source==='zad-meet');
 assert.deepEqual(records.map(x=>x.price),[75,60]);assert.ok(records.every(x=>x.teacherUid==='t'&&x.advanceUseMode==='keep'&&!x.paid&&x.status==='حاضر'))
});
