import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {pages,privatePages,optimizePage,noIndex,canonicalAlias,patchBuild,updateDownload,addHomeLinks,sitemap} from './seo-core.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const backup=path.join(root,'.zad-seo-pro-backup',new Date().toISOString().replace(/[:.]/g,'-'));
const edits=new Map();
const read=async f=>fs.readFile(path.join(root,f),'utf8');
const queue=async(f,fn,optional=false)=>{let before;try{before=await read(f);}catch(e){if(optional&&e.code==='ENOENT'){console.log('Skipped missing optional: '+f);return false;}throw e;}const after=fn(before);if(before!==after)edits.set(f,{before,after});return true;};
await read('package.json');
const published=[];
for(const f of Object.keys(pages)){
 const present=await queue(f,h=>optimizePage(f==='index.html'?addHomeLinks(h):f==='download/index.html'?updateDownload(h):h,f),false);
 if(present)published.push(f);
}
for(const f of privatePages)await queue(f,noIndex,true);
// Canonicalize the duplicate exam directory only if content still matches exactly (apart from metadata).
const alias='sections/tests/index.html', target='sections/tests/code-exams.html';
try{const a=await read(alias),t=await read(target);const body=s=>s.slice(s.search(/<body\b/i)).trim();if(body(a)===body(t))await queue(alias,h=>canonicalAlias(h,target));else console.log('Exam alias differs: kept unchanged.');}catch(e){if(e.code!=='ENOENT')throw e;}
await queue('scripts/site-files.mjs',patchBuild);
await queue('.gitignore',s=>s.split(/\r?\n/).includes('.zad-seo-pro-backup/')?s:s.replace(/\s*$/,'')+'\n\n# Local SEO rollback copies (never publish).\n.zad-seo-pro-backup/\n',true);
let oldSitemap=null;try{oldSitemap=await read('sitemap.xml');}catch(e){if(e.code!=='ENOENT')throw e;}
const newSitemap=sitemap(published);if(oldSitemap!==newSitemap)edits.set('sitemap.xml',{before:oldSitemap,after:newSitemap});
if(process.argv.includes('--dry-run')){console.log('Dry run: '+edits.size+' file changes; '+published.length+' public URLs. No files written.');for(const f of edits.keys())console.log(f);process.exit(0);}
if(!edits.size){console.log('SEO PRO already applied.');process.exit(0);}
for(const [f,v] of edits){if(v.before!==null){const b=path.join(backup,f);await fs.mkdir(path.dirname(b),{recursive:true});await fs.writeFile(b,v.before,'utf8');}}
const written=[];
try{for(const [f,v] of edits){await fs.writeFile(path.join(root,f),v.after,'utf8');written.push(f);}}
catch(e){for(const f of written){const v=edits.get(f);if(v.before===null)await fs.rm(path.join(root,f),{force:true});else await fs.writeFile(path.join(root,f),v.before,'utf8');}throw e;}
console.log(`Updated ${edits.size} files; ${published.length} sitemap URLs. Backup: ${path.relative(root,backup)}`);
console.log('Run npm run check, npm run build, npm run verify:build before publishing.');
