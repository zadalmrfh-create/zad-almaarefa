import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const changed=new Map();
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const edit=(f,fn)=>{const old=read(f),next=fn(old);if(next!==old)changed.set(f,next);};
const removals=['dashboard/parent','parent-tools/install-parent-pro.mjs','parent-tools/rules.fragment','tests/parent-pro.test.mjs','PARENT-PRO-AR.txt'];
const exists=f=>fs.existsSync(path.join(root,f));
const hasParent=exists('dashboard/parent')||read('firestore.rules').includes('ZAD PARENT')||read('login/login.js').includes('../dashboard/parent/index.html')||read('login/index.html').includes('../dashboard/parent/index.html')||read('dashboard/admin/index.html').includes('../parent/index.html');
function strip(s,re){return s.replace(re,'');}
edit('firestore.rules',s=>{
  const account=/^[ \t]*\/\/ ZAD PARENT ACCOUNT V1\r?\n[ \t]*allow create:[\s\S]*?request\.resource\.data\.createdAt == request\.time;\r?\n/gm;
  const block=/^[ \t]*\/\/ ZAD PARENT PRO V1 BEGIN\r?\n[\s\S]*?^[ \t]*\/\/ ZAD PARENT PRO V1 END\r?\n(?:\r?\n)?/gm;
  const next=strip(strip(s,account),block);
  if(/ZAD PARENT|zadParentRequests|zadParentLinks|zadParentSupport|function\s+(?:ownParent|parentAccount)\b|role\s*==\s*['"]parent['"]/.test(next))throw Error('Unrecognized parent rules remain; review before deploying.');
  if(!/match\s+\/\{document=\*\*\}\s*\{\s*allow read, write: if false;/.test(next))throw Error('Expected default deny rule missing; review before deploying.');
  return next;
});
edit('login/index.html',s=>{const next=strip(s,/<p>\s*<a href="\.\.\/dashboard\/parent\/index\.html">[^<]*<\/a>\s*<\/p>\r?\n?/g);if(next.includes('../dashboard/parent/index.html'))throw Error('Unexpected parent link in login/index.html');return next;});
edit('dashboard/admin/index.html',s=>{const next=strip(s,/\r?\n?[ \t]*<a class="btn" href="\.\.\/parent\/index\.html">[^<]*<\/a>/g);if(next.includes('../parent/index.html'))throw Error('Unexpected parent link in admin dashboard');return next;});
edit('login/login.js',s=>{
  let next=s.replace(/}\s*else if\s*\(profile\.role === 'parent' && profile\.status === 'active'\)\s*\{\s*window\.location\.replace\('\.\.\/dashboard\/parent\/index\.html'\);\s*}\s*else if/g,'} else if');
  if(next.includes('../dashboard/parent/index.html'))throw Error('Unexpected parent routing remains');
  // Former parent accounts must not fall through to the student dashboard.
  if(hasParent&&!next.includes('ZAD RETIRED ACCOUNT GUARD')){
    const anchor=/([ \t]*)if \(profile\.status === 'banned'\) \{/;
    if(!anchor.test(next))throw Error('Missing account guard anchor');
    next=next.replace(anchor,(m,indent)=>`${indent}// ZAD RETIRED ACCOUNT GUARD\n${indent}if (profile.role === 'parent') {\n${indent}  await signOut(auth);\n${indent}  msg('هذه الخدمة لم تعد متاحة. تواصل مع إدارة الأكاديمية.');\n${indent}  return;\n${indent}}\n\n${m}`);
  }
  return next;
});
// Back up only the affected source files, outside the website. Do not touch Firebase data.
const pending=removals.filter(exists);
if(!changed.size&&!pending.length){console.log('Parent PRO already removed.');process.exit(0);}
const backup=fs.mkdtempSync(path.join(path.dirname(root),'zad-parent-removal-backup-'));
for(const f of [...changed.keys(),...pending]){const target=path.join(backup,f);fs.mkdirSync(path.dirname(target),{recursive:true});fs.cpSync(path.join(root,f),target,{recursive:true});}
try{
  for(const [f,next] of changed)fs.writeFileSync(path.join(root,f),next);
  for(const f of pending)fs.rmSync(path.join(root,f),{recursive:true,force:true});
}catch(error){for(const f of [...changed.keys(),...pending])fs.cpSync(path.join(backup,f),path.join(root,f),{recursive:true,force:true});throw error;}
console.log('Parent PRO removed. Modified:',changed.size,'Removed:',pending.length);
console.log('Backup:',backup);
console.log('Deploy Firestore rules and rebuild/redeploy website. Existing cloud records were not deleted.');
