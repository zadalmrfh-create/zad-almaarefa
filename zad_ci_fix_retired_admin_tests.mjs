/**
 * Zad Al-Maarefa: synchronize CI checks with intentionally retired admin screens.
 * Only four source files under tests/ and scripts/ are updated.
 * Verifies exact source Git blob hashes before any change and writes a full backup.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';

const root = process.cwd();
const targets = Object.freeze({
  'tests/admin-schedule-ui.test.mjs':'cdc316982cf392bee45b6cb4ea5ca877595aeea0',
  'tests/library-migration-core.test.mjs':'ca3aac4c3aaabdd24ed6306b914f2c578974597a',
  'tests/weekly-personal-schedule.test.mjs':'ffa58c2f9f9a5210a1268a7e34ec11bcf8cd8cf3',
  'scripts/check-site.mjs':'95e4f92f88ed4fb6753df933c5b743b38cd080d7'
});
const marker = 'Zad CI retired-admin cleanup 2026-12-03';
const blobSha = body => crypto.createHash('sha1').update(`blob ${Buffer.byteLength(body)}\0`).update(body).digest('hex');
function replaceOnce(src,oldText,newText,name){
  const at = src.indexOf(oldText);
  if(at<0 || src.indexOf(oldText,at+oldText.length)!==-1)throw new Error(`${name}: expected source anchor missing or ambiguous`);
  return src.slice(0,at)+newText+src.slice(at+oldText.length);
}
function replaceSection(src,start,end,replace,name){
  const a=src.indexOf(start);
  const b=src.indexOf(end,a+start.length);
  if(a<0||b<0||src.indexOf(start,a+start.length)!==-1||src.indexOf(end,b+end.length)!==-1)
    throw new Error(`${name}: expected section boundaries missing or ambiguous`);
  return src.slice(0,a)+replace+'\n'+src.slice(b);
}
function changeAdminTest(src){
  src=replaceOnce(src,"import {readFileSync} from 'node:fs';","import {readFileSync, existsSync} from 'node:fs';",'admin imports');
  src=replaceOnce(src,"const script = read('dashboard/admin/personal-schedule-admin.js');\n",'', 'retired controller import');
  src=replaceSection(src,
    "test('personal schedule is a real top-level admin panel",
    "test('content management allows only events, teachers and featured students",
`// ${marker}. Verify the intended removal rather than requiring deleted files.
test('retired personal-schedule admin panel is not exposed by the live admin UI',()=>{
  assert.doesNotMatch(admin,/id="personalScheduleManagement"/);
  assert.doesNotMatch(admin,/href="#personalScheduleManagement"/);
  assert.doesNotMatch(admin,/src="personal-schedule-admin\\.js/);
  assert.doesNotMatch(read('dashboard/admin/admin-workspace.js'),/personalScheduleManagement/);
  assert.equal(existsSync(resolve(import.meta.dirname,'..','dashboard/admin/personal-schedule-admin.js')),false);
});`, 'retired personal-schedule assertion');
  src=replaceSection(src,
    "test('content management allows only events, teachers and featured students",
    "test('personal lesson payload and access target the selected student",
`test('content management keeps supported tabs and omits intentionally retired library admin screens',()=>{
  const tabs = [...admin.matchAll(/data-content-tab="([^"]+)"/g)].map(match=>match[1]);
  assert.deepEqual(tabs,['events','teachers','featuredStudents']);
  const types = /const contentTypes = \\{([\\s\\S]*?)\\};/.exec(admin)?.[1];
  const fields = /const fieldSets = \\{([\\s\\S]*?)\\};/.exec(admin)?.[1];
  assert.ok(types);assert.ok(fields);
  assert.doesNotMatch(types,/\\b(?:libraryBooks|azharBooks)\\b/);
  assert.doesNotMatch(fields,/\\b(?:libraryBooks|azharBooks)\\b/);
  assert.doesNotMatch(admin,/href="library-protected-admin\\.html"/);
  assert.doesNotMatch(admin,/href="library-migration\\.html"/);
  assert.equal(existsSync(resolve(import.meta.dirname,'..','dashboard/admin/library-protected-admin.html')),false);
  assert.equal(existsSync(resolve(import.meta.dirname,'..','dashboard/admin/library-migration.html')),false);
  assert.match(admin,/id="libraryDownloadTracking"/);
});`, 'retired library assertion');
  return src;
}
function changeMigrationTest(src){
  const old=`  const ui=await readFile(new URL('../dashboard/admin/library-migration.js',import.meta.url),'utf8');
  assert.equal(ui.includes("new URL('assets/library-migration-inventory.json',siteRoot)"),true);
  assert.equal(ui.includes('summary-text-index.json'),false);assert.equal(ui.includes('library-catalog.json'),false);`;
  const updated=`  // ${marker}: the migration admin page/controller were removed on purpose.
  // Keep the public inventory and the active, subscriber-checked download gate safe.
  const admin=await readFile(new URL('../dashboard/admin/index.html',import.meta.url),'utf8');
  const gate=await readFile(new URL('../assets/library-book-access.js',import.meta.url),'utf8');
  assert.doesNotMatch(admin,/href="library-migration\\.html"/);
  assert.doesNotMatch(admin,/href="library-protected-admin\\.html"/);
  assert.doesNotMatch(gate,/summary-text-index\\.json|library-catalog\\.json/);
  await assert.rejects(readFile(new URL('../dashboard/admin/library-migration.js',import.meta.url),'utf8'),{code:'ENOENT'});`;
  return replaceOnce(src,old,updated,'removed migration controller read');
}
function changeWeeklyTest(src){
  const start="test('all seven inputs and student routes are wired; same private Firestore collection and no attendance writes'";
  const a=src.indexOf(start);
  if(a<0||src.indexOf(start,a+start.length)!==-1)throw new Error('weekly student-route test marker not found');
  const b=src.indexOf('\n});',a);
  if(b<0||src.slice(b+4).trim())throw new Error('weekly test is not at end of file');
  const update=`// ${marker}: the old admin editor was retired, student schedule routes remain.
test('student recurring lessons still link securely without the retired admin editor',()=>{
  const student=read('dashboard/student/index.html'),stage=read('dashboard/student/stage4-student.js'),page=read('dashboard/student/lesson-page.js'),today=read('dashboard/student/student-today.js');
  assert.match(student,/expandPersonalLessons\\(personal\\.value/);
  assert.match(stage,/where\\('recurrence','==','weekly'\\)/);
  for(const file of [student,stage,today])assert.match(file,/lessonPageUrl\\(lesson\\.id,\\s*location\\.href,\\s*lesson\\.privateSchedule,\\s*lesson\\.occurrenceDay\\)/);
  assert.match(page,/personalLessonForPage\\(snapshot,viewer\\.uid,occurrenceDay\\)/);
  assert.match(read('dashboard/student/lesson-meet.js'),/!lesson\\.privateSchedule/);
  const admin=read('dashboard/admin/index.html');
  assert.doesNotMatch(admin,/id="personalScheduleManagement"/);
});`;
  return src.slice(0,a)+update+'\n';
}
function changeCheckSite(src){
  const old="  'dashboard/admin/library-migration.html','dashboard/admin/library-protected-admin.html','sections/book-access.html',";
  const updated=`  // ${marker}: intentionally retired admin pages are not publication entry points.
  'sections/book-access.html',`;
  return replaceOnce(src,old,updated,'old integrated pages list');
}
const transforms=Object.freeze({
  'tests/admin-schedule-ui.test.mjs':changeAdminTest,
  'tests/library-migration-core.test.mjs':changeMigrationTest,
  'tests/weekly-personal-schedule.test.mjs':changeWeeklyTest,
  'scripts/check-site.mjs':changeCheckSite
});

try {
  const list=Object.keys(targets);
  if(!fs.existsSync(path.join(root,'package.json')) || !fs.existsSync(path.join(root,'scripts','site-files.mjs')))
    throw new Error('Open the project root containing package.json and scripts/site-files.mjs.');
  const current=new Map(),changed=new Map();
  for(const file of list){
    const abs=path.join(root,...file.split('/'));
    const before=fs.readFileSync(abs,'utf8');
    const after=transforms[file](before.includes(marker)?
      // Already-patched files are identified before attempting the strict old-source transform.
      (()=>{throw new Error('Already patched marker')})() : before);
    current.set(file,before);changed.set(file,after);
    if(blobSha(before)!==targets[file])throw new Error(`${file}: local file differs from confirmed GitHub source. No files were edited.`);
    if(before===after)throw new Error(`${file}: transform made no difference`);
  }
  // Validate generated JS before touching original project.
  for(const [file,body] of changed){
    const check=spawnSync(process.execPath,['--input-type=module','--check'],{input:body,encoding:'utf8'});
    if(check.status!==0)throw new Error(`${file}: syntax error in generated patch: ${check.stderr||check.error?.message}`);
  }
  const backup=fs.mkdtempSync(path.join(os.tmpdir(),'zad-ci-retired-admin-backup-'));
  for(const file of list){
    const destination=path.join(backup,...file.split('/'));
    fs.mkdirSync(path.dirname(destination),{recursive:true});
    fs.writeFileSync(destination,current.get(file));
  }
  const done=[];
  try{
    for(const file of list){fs.writeFileSync(path.join(root,...file.split('/')),changed.get(file),'utf8');done.push(file);}
    const tests=spawnSync(process.execPath,['--test',
      'tests/admin-schedule-ui.test.mjs',
      'tests/library-migration-core.test.mjs',
      'tests/weekly-personal-schedule.test.mjs'
    ],{cwd:root,encoding:'utf8',timeout:120000});
    if(tests.status!==0)throw new Error('Targeted tests failed:\n'+(tests.stdout||'').slice(-4500)+'\n'+(tests.stderr||'').slice(-2000));
    console.log('CI test updates installed. Targeted tests passed.');
    console.log('Backup:',backup);
    console.log('Changed files:\n'+list.join('\n'));
    console.log('Next: npm test && npm run check && npm run build && npm run verify:build');
    console.log('Upload exactly the four changed tests/ and scripts/ source files to the main branch.');
    console.log('No production deployment, Firebase writes, Git commits or pushes performed.');
  }catch(error){
    for(const file of done)fs.writeFileSync(path.join(root,...file.split('/')),current.get(file),'utf8');
    throw new Error(`${error.message}\nOriginal files automatically restored. Backup: ${backup}`);
  }
}catch(error){
  if(error.message==='Already patched marker'){
    // Safely handle a previous install only if every target uses our marker.
    const statuses=Object.keys(targets).map(file=>fs.existsSync(path.join(root,file))&&fs.readFileSync(path.join(root,file),'utf8').includes(marker));
    if(statuses.every(Boolean))console.log('CI retired-admin cleanup is already installed. No files changed.');
    else {console.error('Some files were patched but others were not. No further changes made.');process.exitCode=1;}
  } else {console.error('CI fix not installed:',error.message);process.exitCode=1;}
}
