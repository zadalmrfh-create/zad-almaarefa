import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {diagnostics} from '../meet-worker/worker.mjs';
const now=Date.now(),row={time:now,code:'camera',api:30,client:'android-0.14',phase:'call'};
function store(){
 const db=new DatabaseSync(':memory:');
 return {exec:(s,...args)=>db.prepare(s).all(...args)}
}
test('accept only technical fields and deduplicate retries',()=>{
 const db=store();
 diagnostics(db,[{...row,email:'private',message:'private',uid:'private'},row],now);
 assert.deepEqual(JSON.parse(JSON.stringify(diagnostics(db,undefined,now))),[row]);
});
test('reject arbitrary labels, large batches and stale data',()=>{
 const db=store();
 assert.equal(diagnostics(db,Array(11).fill(row),now).length,0);
 assert.equal(diagnostics(db,[null,{...row,code:'other'},{...row,api:'secret'},{...row,time:0}],now).length,0);
 diagnostics(db,[row],now);
 assert.equal(diagnostics(db,undefined,now+604800001).length,0);
});
test('cap storage at 500 rows and return only latest 100',()=>{
 const db=store();
 for(let i=0;i<510;i++)diagnostics(db,[{...row,time:now-i}],now);
 assert.equal(db.exec('SELECT COUNT(*) n FROM diagnostics')[0].n,500);
 assert.equal(diagnostics(db,undefined,now).length,100)
});
