import test from 'node:test';
import assert from 'node:assert/strict';
import {Hub,smartReport,addQuality} from '../meet-worker/engine.mjs';
import {selection,summary,exportRows,roomReport} from '../dashboard/meet/report-model.mjs';
import {financialRows,decodeDocs} from '../dashboard/meet/report-finance.js';
import {xlsx,csv,pdfImages} from '../dashboard/meet/report-export.mjs';
const people=[{uid:'teacher',name:'المعلم',role:'teacher'},{uid:'one',name:'الطالب',role:'student'},{uid:'two',name:'غائب',role:'student'}];
test('authoritative reports: admitted devices only, reconnects, one roll per student, role privacy and bounded metrics',()=>{
 let now=Date.now();const h=new Hub([],()=>{},()=>now),messages={};
 h.onAttendance=()=>{};
 function connect(p,key=p.uid){messages[key]=[];return h.connect(p,m=>messages[key].push(m))}
 const admin=connect({uid:'a',name:'الإدارة',role:'admin'}),t=connect(people[0]),s=connect(people[1]),other=connect(people[2]);
 h.act(admin,{op:'schedule',title:'رياضيات',people,starts:[now],minutes:30,price:75});
 const r=[...h.rooms.values()][0],act=(c,op,m={})=>h.act(c,{id:r.id,op,consent:true,...m});
 const row=key=>messages[key].filter(m=>m.type==='list').at(-1).rows[0];
 act(t,'join',{deviceKey:'device-teacher-001',multiDevice:true});act(s,'join');act(other,'join');
 act(s,'reportQuality',{sample:{rtt:3}});assert.equal(r.logs.length,1);
 now+=10000;act(t,'admit',{target:s.uid});act(s,'reportQuality',{sample:{rtt:400,audioLoss:6,videoLoss:NaN,jitter:-1}});
 assert.equal(r.logs[1].quality.samples,1);act(s,'reportQuality',{sample:{rtt:0}});assert.equal(r.logs[1].quality.samples,1);
 assert.equal(r.roll.length,1);
 const t2=connect(people[0],'teacher2');act(t2,'join',{deviceKey:'device-teacher-002',multiDevice:true});
 now+=30000;act(s,'reportQuality',{sample:{rtt:100,audioLoss:2,videoLoss:8,jitter:25}});
 h.disconnect(s);now+=20000;const back=connect(people[1],'back');act(back,'join');act(t,'admit',{target:'one'});
 now+=10000;act(t2,'leave');now+=30000;act(back,'reportQuality',{sample:{offline:true}});act(t,'end');
 assert.equal(r.roll.length,1);assert.equal(row('back').smartReport.people.length,1);assert.equal(row('back').smartReport.people[0].uid,'one');assert.equal(row('back').logs,undefined);
 assert.equal(row('teacher').smartReport.people.length,3);
 const [teacher,student,absent]=row('a').smartReport.people;
 assert.equal(teacher.present,100000);assert.equal(student.present,70000);assert.equal(student.returns,1);assert.equal(student.disconnects,1);assert.equal(absent.status,'absent');assert.equal(student.quality.samples,3);assert.equal(student.quality.weak,2);assert.equal(student.quality.metrics.rtt.avg,250);
 assert.equal(student.quality.metrics.videoLoss.avg,8);assert.equal(student.quality.metrics.jitter.avg,25);assert.equal(student.shared,70000)
});
test('quality rejects invalid and bounded samples; historical reports mark unknown, not good',()=>{
 const l={};assert.equal(addQuality(l,{rtt:-1,audioLoss:200}),false);assert.equal(l.quality,undefined);
 for(let i=0;i<620;i++)addQuality(l,{rtt:50});assert.equal(l.quality.samples,600);
 const now=Date.now(),r={id:'x',title:'حصة',teacher:'المعلم',people,start:now,end:now+60000,ended:now+60000,started:now,logs:[{uid:'teacher',in:now,out:now+60000},{uid:'one',in:now+5000,out:now+60000}]};
 const data=smartReport(r,{role:'admin'});assert.equal(data.people[1].quality,null);assert.equal(data.people[1].disconnects,null);
 assert.equal(roomReport(r,'admin').people[0].present,60000);
 let list=selection([r],'admin',now+60000,7,'','late');assert.equal(list[0].people.length,1);assert.equal(summary(list).late,1);
 list=selection([r],'admin',now+60000,30);assert.equal(summary(list).absent,1);assert.equal(exportRows(list,new Map(),'admin').length,4)
});
test('same advance-credit ledger: partial, paid, deleted and free; queries project only selected fields',()=>{
 const a={id:'a',meetId:'r1',date:'2026-12-20',price:75,status:'حاضر',paid:false},b={...a,id:'b',meetId:'r2',date:'2026-12-21'},c={...a,id:'c',meetId:'r3',deleted:true},d={...a,id:'d',meetId:'r4',price:0};
 const p={status:'approved',creditPiastres:10000,createdAt:'2026-12-20T12:00:00Z'};
 const f=financialRows([a,b,c,d],[p]);assert.equal(f.r1.state,'paid');assert.equal(f.r1.advance,7500);assert.equal(f.r2.state,'partial');assert.equal(f.r2.remaining,5000);assert.equal(f.r3.state,'deleted');assert.equal(f.r4.state,'free');
 assert.equal(decodeDocs([{document:{name:'x/b',fields:{price:{integerValue:'75'},paid:{booleanValue:false}}}}])[0].paid,false);
});
test('excel workbook literal text and real PDF bytes',async()=>{
 const book=new Uint8Array(await xlsx([['اسم','مبلغ'],['=2+3',75]]).arrayBuffer());
 assert.equal(new DataView(book.buffer).getUint32(0,true),0x04034b50);
 const text=new TextDecoder().decode(book);assert.match(text,/t="inlineStr"><is><t xml:space="preserve">=2\+3/);assert.doesNotMatch(text,/<f>/);
 const csvText=await csv([['=2+3']]).text();assert.match(csvText,/'=2\+3/);
 const doc=await pdfImages([{data:new Uint8Array([255,216,255,217]),width:1,height:1}]).text();assert.match(doc,/^%PDF-1.4/);assert.match(doc,/\/Count 1/);assert.match(doc,/startxref/);
});
