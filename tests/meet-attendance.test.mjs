import test from 'node:test';
import assert from 'node:assert/strict';
import {Hub,attendance} from '../meet-worker/engine.mjs';
import {attendance as web,attendanceCSV} from '../dashboard/meet/time.mjs';
const people=['teacher','one','two'].map((uid,i)=>({uid,name:uid,role:i?'student':'teacher'}));
test('merge duplicates, split rejoin and exclude time without the teacher',()=>{
 const r={start:1000000,end:1090000,ended:1080000,people,logs:[[0,0,30],[0,40,80],[1,10,20],[1,12,25],[1,28,0]].map(([i,a,b])=>({uid:people[i].uid,in:1000000+a*1000,out:b?1000000+b*1000:0}))};
 const [one,two]=attendance(r);assert.deepEqual(web(r),attendance(r));
 assert.equal(one.shared,57000);assert.equal(one.total,70000);assert.equal(one.present,67000);assert.equal(one.returns,1);assert.equal(one.percent,81);assert.equal(one.late,10000);assert.equal(two.percent,0);
 r.logs=[];assert.equal(attendance(r)[0].percent,null)
});
test('teacher sees both students, student sees own result only, waiting time excluded',()=>{
 let now=Date.now();const h=new Hub([],()=>{},()=>now),out={};
 const add=p=>{out[p.uid]=[];return h.connect(p,m=>out[p.uid].push(m))};
 const admin=add({uid:'a',name:'admin',role:'admin'}),[t,s,b]=people.map(add);
 h.act(admin,{op:'schedule',title:'Arabic',people,starts:[now],minutes:30});
 const id=[...h.rooms.keys()][0],act=(c,op,extra={})=>h.act(c,{id,op,consent:true,...extra});
 for(const c of [t,s,b])act(c,'join');
 now+=10000;act(t,'admit',{target:s.uid});now+=30000;act(t,'end');
 const row=uid=>out[uid].at(-1).rows[0];assert.equal(row('teacher').attendance.length,2);
 assert.equal(row('one').attendance.length,1);assert.equal(row('one').attendance[0].shared,30000);
 assert.equal(row('two').attendance[0].present,0);assert.equal(row('one').logs,undefined);
 assert.ok(!out.one.find(m=>m.type==='left').why.includes('two'));assert.ok(out.teacher.find(m=>m.type==='left').why.includes('75٪'));
});
test('CSV escapes quotes and spreadsheet formulas',()=>assert.equal(attendanceCSV([[' =x','a"b']]),'\uFEFF"\' =x","a""b"'));
