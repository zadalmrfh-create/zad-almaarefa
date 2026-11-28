import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {baseProducts} from '../store/catalog-data.js';
import {SUBJECTS,teacherForSubject,hasPsychologySubject,psychologyTeacherNames,availableScienceTeachers} from '../dashboard/attendance-subjects.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const id='lib-mega-20261128-shafii-2';
const product=baseProducts.find(p=>p.id===id);
test('new Shafii book is catalogued once with the correct grade and safe pending delivery',()=>{
 assert.equal(baseProducts.filter(p=>p.id===id).length,1);
 assert.equal(product.subject,'الفقه الشافعي');assert.equal(product.grade,'الثاني الثانوي');assert.equal(product.stage,'أزهري');assert.equal(product.type,'book');assert.equal(product.price,50);assert.equal(product.deliveryReady,false);
 assert.doesNotMatch(JSON.stringify(product),/https?:\/\/|mega\.nz|storagePath|downloadUrl/i);
 assert.match(read('store/shop.js'),/x\.deliveryReady===true/);
});
test('psychology is a distinct attendance subject and not assigned to an unrelated teacher',()=>{
 assert.equal(SUBJECTS.filter(x=>x==='علم النفس').length,1);
 assert.equal(hasPsychologySubject(['العلوم','علم النفس']),true);
 assert.equal(teacherForSubject('علم النفس'),'');
 assert.deepEqual(availableScienceTeachers(['علم النفس']),[]);
 assert.equal(teacherForSubject('الرياضيات'),'سعد علاء');
 const profiles=[{role:'teacher',status:'active',name:'معلم تجريبي'},{role:'teacher',status:'pending',name:'غير مفعل'},{role:'student',status:'active',name:'طالب'}];
 assert.deepEqual(psychologyTeacherNames(profiles),['غير محدد','معلم تجريبي']);
 assert.deepEqual(psychologyTeacherNames(profiles,'معلم سابق'),['غير محدد','معلم تجريبي','معلم سابق']);
});
test('attendance add, edit and filtering use the same subject list',()=>{
 const src=read('dashboard/admin/attendance-admin.js');
 assert.match(src,/psychologyTeacherNames\(teacherProfiles\)/);
 assert.match(src,/data-edit-psychology-teacher/);
 assert.match(src,/hasPsychologySubject\(selected\)/);
 assert.match(src,/subjectsOfAttendance\(x\)\.includes\(selectedSubject\)/);
 assert.match(src,/if\(name==='غير محدد'\|\|isRetiredTeacherName/);
});
test('incremental import writes only the selected product, private link and public metadata',async()=>{
 const src=read('store/admin.js');
 const importFn=src.slice(src.indexOf('async function importExternalLinks()'),src.indexOf('async function uploadLocalPdfs()'));
 const batches=[];const msg=[];
 const context={
  privateManifest:{scope:'selected-only',items:[{productId:id,type:'external',url:'https://example.test/private-file'}]},
  productsLoaded:true,products:[product,{id:'old-product',type:'book',title:'Other',published:false}],
  confirm:()=>true,$:()=>({disabled:false}),db:{},currentUser:{uid:'admin'},updateImportProgress:m=>msg.push(m),
  doc:(_db,c,id)=>({c,id}),serverTimestamp:()=>0,
  metaForBulk:p=>({title:p.title,type:p.type,price:p.price}),publicProduct:p=>({title:p.title,deliveryReady:p.deliveryReady}),
  writeBatch:()=>{const writes=[];return {set:(ref,data)=>writes.push({ref,data}),commit:async()=>{batches.push(...writes);}};}
 };
 runInNewContext(importFn+'\nglobalThis.invoke=importExternalLinks;',context);
 await context.invoke();
 assert.equal(batches.length,3);
 assert.ok(batches.every(w=>w.ref.id===id));
 assert.equal(batches.find(w=>w.ref.c==='storeProductLinks').data.url,'https://example.test/private-file');
 assert.doesNotMatch(JSON.stringify(batches.find(w=>w.ref.c==='storePublicProducts').data),/example\.test/);
 assert.match(msg.at(-1),/دون تعديل المنتجات الأخرى/);
});
