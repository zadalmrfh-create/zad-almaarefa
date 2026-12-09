import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const marker='zad-admin-cleanup-v1';
const edits=new Map();
const originals=new Map();
async function edit(file,fn){const raw=await fs.readFile(path.join(root,file),'utf8');originals.set(file,raw);const s=raw.replace(/\r\n/g,'\n');const next=fn(s);if(next!==s)edits.set(file,raw.includes('\r\n')?next.replace(/\n/g,'\r\n'):next);}
function once(s,old,next,label){if(!s.includes(old))throw Error('Missing expected source: '+label);if(s.indexOf(old)!==s.lastIndexOf(old))throw Error('Ambiguous source: '+label);return s.replace(old,()=>next);}
function bump(s,name){return s.replace(new RegExp('('+name.replaceAll('.','\\.')+')(?:\\?v=[^\"\'\\s>]+)?','g'),'$1?v=20261209-admin-cleanup');}
await edit('index.html',s=>{if(s.includes('data-zad-admin-cleanup="v1"'))return s;s=once(s,'<section id="zadStudentProgress" aria-labelledby="zadStudentProgressTitle">','<section id="zadStudentProgress" aria-labelledby="zadStudentProgressTitle" hidden style="display:none" data-zad-admin-cleanup="v1">','home section');return bump(s,'assets/student-home-progress.js');});
await edit('assets/student-home-progress.js',s=>{if(s.includes(marker))return s;
s=once(s,"const root=document.getElementById('zadStudentProgress');",`const root=document.getElementById('zadStudentProgress');
// ${marker}: default hidden, reveal only after server confirms a student account.
function hideProgress(state='hidden'){if(!root)return;root.hidden=true;root.style.display='none';root.replaceChildren();root.dataset.state=state;root.setAttribute('aria-busy','false');}
function revealProgress(){root.hidden=false;root.style.removeProperty('display');}
export function canShowStudentProgress({user,profile,adminRecord,adminEmail}){
  return !!user?.uid && !!profile && profile.role==='student' && adminRecord===false && typeof adminEmail==='string' && !!adminEmail.trim() && String(user.email||'').trim().toLowerCase()!==adminEmail.trim().toLowerCase();
}`, 'home root');
s=once(s,"if(root){root.classList.add('zad-home-progress','zad-discovery');showMessage('جارٍ التحقق من حسابك…','loading');connect();}","if(root){root.classList.add('zad-home-progress','zad-discovery');hideProgress('checking');connect();}",'home initial');
s=once(s,"showMessage('جارٍ الاتصال بحسابك…','loading');connection=", "hideProgress('checking');connection=",'home connect');
s=once(s,"loading=false;showMessage('تعذر التحقق من الجلسة. أعد المحاولة.','error');", "generation++;loading=false;hideProgress('auth-error');",'home auth error');
s=once(s,"sdk=null;loading=false;showMessage('تعذر الاتصال بخدمة الحساب. جرّب التحديث؛ يمكنك متابعة التصفح والبحث.','error');", "sdk=null;loading=false;hideProgress('connection-error');",'home connection error');
const start=s.indexOf('async function loadUser(user){'),end=s.indexOf('  const values=await Promise.allSettled',start);if(start<0||end<0)throw Error('Missing home load function');
s=s.slice(0,start)+`async function loadUser(user){const sequence=++generation;currentUser=user;loading=true;hideProgress('checking');
  if(!user){loading=false;hideProgress('signed-out');return;}
  if(String(user.email||'').trim().toLowerCase()===String(sdk.ADMIN_EMAIL||'').trim().toLowerCase()){loading=false;hideProgress('other-role');return;}
  const uid=user.uid,read=source=>deadline(sdk.getDocsFromServer(sdk.query(sdk.collection(sdk.db,source),sdk.where('studentUid','==',uid))));
  let profile,adminRecord;
  try{const [snapshot,admin]=await deadline(Promise.all([sdk.getDocFromServer(sdk.doc(sdk.db,'users',uid)),sdk.getDocFromServer(sdk.doc(sdk.db,'admins',uid))]));if(!active(sequence,uid))return;profile=snapshot.exists()?snapshot.data():null;adminRecord=admin.exists();}
  catch{if(active(sequence,uid)){loading=false;hideProgress('profile-error');}return;}
  if(!canShowStudentProgress({user,profile,adminRecord,adminEmail:sdk.ADMIN_EMAIL})){loading=false;hideProgress('other-role');return;}
  revealProgress();showMessage('جارٍ تحميل سجلات حسابك…','loading');
`+s.slice(end);
s=once(s,"window.addEventListener('pagehide',()=>{generation++;unsubscribe?.();unsubscribe=null;});","window.addEventListener('pagehide',()=>{generation++;hideProgress('inactive');unsubscribe?.();unsubscribe=null;});",'home pagehide');return s;});
const retired=['platform-kpi.html','management-export.html','platform-finance.html'];
await edit('dashboard/admin/index.html',s=>{let next=s;for(const name of retired){const re=new RegExp('^[ \\t]*<a\\b[^>]*href=["\\\'](?:\\./)?'+name.replace('.','\\.')+'(?:[?#][^"\\\']*)?["\\\'][^>]*>[\\s\\S]*?<\\/a>[ \\t]*(?:\\n|$)','gm');next=next.replace(re,'');if(next.includes(name))throw Error('Unrecognized admin link '+name);}return bump(next,'attendance-admin.js');});
await edit('dashboard/attendance-subjects.js',s=>{if(s.includes(marker))return s;s=once(s,"  'علم النفس',","  'علم النفس',\n  'التاريخ',",'subject list');s=once(s,"export const PSYCHOLOGY_SUBJECT = 'علم النفس';",`// ${marker}
export const HISTORY_SUBJECT = 'التاريخ';
export const hasHistorySubject = subjects => (Array.isArray(subjects)?subjects:[subjects]).some(s=>String(s??'').trim()===HISTORY_SUBJECT);
export const PSYCHOLOGY_SUBJECT = 'علم النفس';`,'subject helper');s=once(s,"if (!name || hasPsychologySubject(name)) return '';","if (!name || hasPsychologySubject(name) || hasHistorySubject(name)) return '';",'teacher default');return s;});
await edit('dashboard/admin/attendance-admin.js',s=>{if(s.includes(marker))return s;s=once(s,'hasPsychologySubject, psychologyTeacherNames }','hasPsychologySubject, psychologyTeacherNames, hasHistorySubject }','attendance imports');s=bump(s,'attendance-subjects.js');s=once(s,"const $ = id => document.getElementById(id);",`// ${marker}
const $ = id => document.getElementById(id);`,'attendance marker');
// Reuse the existing manual-teacher selector for History in both add and edit flows.
s=s.replaceAll('const psychology=hasPsychologySubject(selected);','const psychology=hasPsychologySubject(selected)||hasHistorySubject(selected);');
s=s.replace('معلم حصة علم النفس<select','معلم الحصة (التاريخ / علم النفس)<select');
s=s.replace("const historicalPsychology=hasPsychologySubject(subjectsOfAttendance(original||{}))?original?.teacherName:'';","const historicalPsychology=(hasPsychologySubject(subjectsOfAttendance(original||{}))||hasHistorySubject(subjectsOfAttendance(original||{})))?original?.teacherName:'';");
s=s.replace('if(hasPsychologySubject(selected))attendanceEditForm.elements.psychologyTeacher.value','if(hasPsychologySubject(selected)||hasHistorySubject(selected))attendanceEditForm.elements.psychologyTeacher.value');
s=s.replace('psychology&&hasPsychologySubject(subjectsOfAttendance(original))&&','psychology&&(hasPsychologySubject(subjectsOfAttendance(original))||hasHistorySubject(subjectsOfAttendance(original)))&&');
if((s.match(/const psychology=hasPsychologySubject\(selected\)\|\|hasHistorySubject\(selected\);/g)||[]).length!==3 || !s.includes('const historicalPsychology=(hasPsychologySubject') || !s.includes('if(hasPsychologySubject(selected)||hasHistorySubject(selected))attendanceEditForm') || !s.includes('psychology&&(hasPsychologySubject'))throw Error('Unexpected teacher selection code; no changes written.');
return s;});
const archive=[];
for(const name of retired){const f='dashboard/admin/'+name;try{const raw=await fs.readFile(path.join(root,f));archive.push([f,raw]);}catch(e){if(e.code!=='ENOENT')throw e;}}
for(const [file,source] of edits){if(!file.endsWith('.js'))continue;const r=spawnSync(process.execPath,['--input-type=module','--check'],{input:source,encoding:'utf8'});if(r.status!==0)throw Error(file+': '+r.stderr);}
if(!edits.size&&!archive.length){console.log('Already installed.');process.exit(0);}
const backup=await fs.mkdtemp(path.join(path.dirname(root),'zad-admin-cleanup-backup-'));
for(const [file] of edits){const dest=path.join(backup,file);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,originals.get(file));}
for(const [file,raw] of archive){const dest=path.join(backup,file);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,raw);}
try{for(const [file,source] of edits)await fs.writeFile(path.join(root,file),source);for(const [file] of archive)await fs.unlink(path.join(root,file));}catch(e){for(const [file] of edits)await fs.writeFile(path.join(root,file),originals.get(file));for(const [file,raw] of archive)await fs.writeFile(path.join(root,file),raw);throw e;}
console.log('SUCCESS: '+edits.size+' files patched, '+archive.length+' retired pages archived.');console.log('Backup: '+backup);
