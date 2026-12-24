import {readFileSync,existsSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const read=(name)=>{assert(existsSync(name),'مفقود: '+name);return readFileSync(name,'utf8')};
const admin=read('dashboard/admin/code-exam-results-admin.js');
const student=read('dashboard/student/exam-results-student.js');
const teacher=read('dashboard/teacher/teacher-exam-results.js');
const membership=read('dashboard/admin/library-subscriptions-admin.js');
const grading=read('dashboard/admin/exam-result-verification.js');
const book=read('assets/library-book-access.js');
const rules=read('firestore.rules');
const storage=read('STORAGE_PHASE2_LIBRARY_SNIPPET.rules');
const entry=read('dashboard/admin/index.html');
// The current review flow uses a shared grade calculation and a separate essay review.
assert(admin.includes('reviewCodeEssay(id,x)') && admin.includes('createEssayReview(result,'),
  'Admin essay review must use the validated review builder');
assert(grading.includes('const approved=hasApprovedGrade(x)') && admin.includes('const progress=codeExamProgress(x)'));
const certificateActions=admin.match(/if\s*\(progress\.approved\)\s*\{([\s\S]*?)\}\s*else/)?.[1] || '';
assert(certificateActions.includes('printableExamResult(certData)') &&
  certificateActions.includes('zad:certificate-from-exam'), 'Only approved code results may offer certificate actions');
for(const view of [student,teacher]){
  assert(view.includes('exam-result-verification.js') && /codeExamProgress\s*\(/.test(view),
    'Students and teachers must use the same grade calculation');
}
assert(rules.includes("request.resource.data.reviewedBy == request.auth.uid")&&rules.includes("request.resource.data.verified == true"));
assert(rules.includes("match /libraryProtectedBooks/{bookId}"));
assert(storage.includes('match /libraryProtected/{bookId}/{fileName}'));
assert(storage.includes("librarySubscriptions/")&&storage.includes("libraryProtectedBooks/"));
assert(!storage.includes('getDownloadURL'));
assert(book.includes('getBlob(')&&!book.includes('getDownloadURL('));
// Protected downloads and subscription management replaced the retired upload form.
assert(entry.includes('id="libraryMembershipRequests"') &&
  /<script[^>]+src="(?:\.\/)?library-subscriptions-admin\.js(?:\?[^"]*)?"/.test(entry),
  'Subscription management must be available from the admin dashboard');
assert(membership.includes("doc(db,'libraryPaymentRequests',r.id)") &&
  membership.includes("doc(db,'librarySubscriptions',q.studentUid)") &&
  membership.includes('runTransaction(db,'),'Subscription approval must be transactional');
assert(book.includes('libraryAccessState()') && book.includes('snap.data().published !== true') &&
  book.includes('book.storagePath !== storagePath') && book.includes('getBlob(ref(getStorage(),storagePath))'));
assert(storage.includes('allow list: if false') && storage.includes('data.published == true') &&
  storage.includes('data.expiresAt > request.time') && storage.includes('libraryAdmin()'));
assert(rules.includes('match /librarySubscriptions/{uid}') && rules.includes('match /libraryPaymentRequests/'));
assert(rules.includes('match /lessonOpenEvents/'), 'ملف القواعد يجب أن يحتفظ بإصلاح المرحلة الأولى');
assert(rules.includes('periodType'), 'قواعد التقييمات الشهرية لازمة');
console.log('Stage 2 checks passed (manual Firebase and Storage validation still required).');
