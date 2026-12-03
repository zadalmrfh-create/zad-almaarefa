import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {personalLessonCollection, personalLessonData, personalLesson} from '../dashboard/student-schedule-core.js';
import {lessonForStudent} from '../dashboard/student/student-today-core.js';
const read = path => readFileSync(resolve(import.meta.dirname,'..',path),'utf8');
const admin = read('dashboard/admin/index.html');
// Zad CI retired-admin cleanup 2026-12-03. Verify the intended removal rather than requiring deleted files.
test('retired personal-schedule admin panel is not exposed by the live admin UI',()=>{
  assert.doesNotMatch(admin,/id="personalScheduleManagement"/);
  assert.doesNotMatch(admin,/href="#personalScheduleManagement"/);
  assert.doesNotMatch(admin,/src="personal-schedule-admin\.js/);
  assert.doesNotMatch(read('dashboard/admin/admin-workspace.js'),/personalScheduleManagement/);
  assert.equal(existsSync(resolve(import.meta.dirname,'..','dashboard/admin/personal-schedule-admin.js')),false);
});
test('content management keeps supported tabs and omits intentionally retired library admin screens',()=>{
  const tabs = [...admin.matchAll(/data-content-tab="([^"]+)"/g)].map(match=>match[1]);
  assert.deepEqual(tabs,['events','teachers','featuredStudents']);
  const types = /const contentTypes = \{([\s\S]*?)\};/.exec(admin)?.[1];
  const fields = /const fieldSets = \{([\s\S]*?)\};/.exec(admin)?.[1];
  assert.ok(types);assert.ok(fields);
  assert.doesNotMatch(types,/\b(?:libraryBooks|azharBooks)\b/);
  assert.doesNotMatch(fields,/\b(?:libraryBooks|azharBooks)\b/);
  assert.doesNotMatch(admin,/href="library-protected-admin\.html"/);
  assert.doesNotMatch(admin,/href="library-migration\.html"/);
  assert.equal(existsSync(resolve(import.meta.dirname,'..','dashboard/admin/library-protected-admin.html')),false);
  assert.equal(existsSync(resolve(import.meta.dirname,'..','dashboard/admin/library-migration.html')),false);
  assert.match(admin,/id="libraryDownloadTracking"/);
});
test('personal lesson payload and access target the selected student, not other accounts',()=>{
  const data = personalLessonData({title:' English ',subject:'English',teacherName:'Miss Fatma',date:'2026-11-26T16:00',meetUrl:'https://meet.google.com/abc-defg-hij'});
  assert.equal(data.title,'English');
  assert.deepEqual(personalLessonCollection('student-a'),['studentSchedules','student-a','lessons']);
  assert.throws(()=>personalLessonData({...data,meetUrl:'javascript:alert(1)'}));
  const lesson = personalLesson({id:'lesson-a',data:()=>data},'student-a');
  assert.equal(lessonForStudent(lesson,'student-a',''),true);
  assert.equal(lessonForStudent(lesson,'student-b',''),false);
  assert.equal(lessonForStudent({...lesson,deleted:true},'student-a',''),false);
  assert.match(read('firestore.rules'),/match \/studentSchedules\/\{studentUid\}\/lessons\/\{lessonId\}\s*\{\s*allow read: if request.auth != null && \(request.auth.uid == studentUid \|\| isAdmin\(\)\);\s*allow create, update, delete: if isAdmin\(\);/);
});
