import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {pages,privatePages,canonical,storeUrl,optimizePage,noIndex,sitemap,patchBuild} from './seo-core.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>fs.readFile(path.join(root,f),'utf8');
const head=h=>h.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)[1];
const count=(s,re)=>Array.from(s.matchAll(re)).length;
test('21 unique public titles, descriptions and canonical URLs',()=>{
 assert.equal(Object.keys(pages).length,21);
 for(const i of [0,1])assert.equal(new Set(Object.values(pages).map(v=>v[i])).size,21);
 assert.equal(new Set(Object.keys(pages).map(canonical)).size,21);
 assert.equal(Object.keys(pages).some(p=>privatePages.includes(p)),false);
});
test('public pages have one title, description, canonical and valid JSON-LD',async()=>{
 for(const f of Object.keys(pages)){
  const html=await read(f),h=head(html);
  assert.equal(count(h,/<title\b/gi),1,f);assert.equal(count(h,/<meta\b[^>]*name=["']description["']/gi),1,f);
  assert.equal(count(h,/<link\b[^>]*rel=["']canonical["']/gi),1,f);assert.ok(h.includes(`href="${canonical(f)}"`),f);
  assert.ok(h.includes('content="index,follow,max-image-preview:large"'),f);
  const schema=h.match(/<script id="zad-seo-schema" type="application\/ld\+json">([\s\S]*?)<\/script>/);assert.ok(schema,f);assert.doesNotThrow(()=>JSON.parse(schema[1]));
  assert.equal(optimizePage(html,f),html,`idempotent ${f}`);
 }
});
test('private pages get noindex, but no authentication scripts are replaced',async()=>{
 for(const f of privatePages){let s;try{s=await read(f)}catch(e){if(e.code==='ENOENT')continue;throw e;}
  assert.ok(head(s).includes('name="robots" content="noindex,follow"'),f);assert.equal(noIndex(s),s,f);
 }
});
test('sitemap exactly matches public page allowlist',async()=>{
 const xml=await read('sitemap.xml');assert.equal(xml,sitemap(Object.keys(pages)));assert.equal(count(xml,/<loc>/g),21);
 for(const f of privatePages)assert.ok(!xml.includes(canonical(f)),f);
});
test('build whitelist allows sitemap and exact download assets but not other files',async()=>{
 const {isPublicFile}=await import('../scripts/site-files.mjs');
 for(const f of ['sitemap.xml','download/index.html','download/download.css','download/download.js'])assert.equal(isPublicFile(f),true,f);
 for(const f of ['download/private.pdf','download/.env','download/secret.json','firestore.rules','seo-tools/seo-core.mjs'])assert.equal(isPublicFile(f),false,f);
 const s=await read('scripts/site-files.mjs');assert.equal(patchBuild(s),s);
});
test('application download and homepage link to published store',async()=>{
 const d=await read('download/index.html'),h=await read('index.html');assert.ok(d.includes(storeUrl));assert.ok(h.includes(storeUrl));assert.ok(!d.includes('بانتظار الاعتماد والنشر'));assert.equal(count(h,/id="zad-seo-quick-links"/g),1);
});
test('existing favicon and Google verification file are intact',async()=>{
 const h=await read('index.html');assert.ok(h.includes('images/favicon-48.png'));await fs.access(path.join(root,'images/share-preview-v2.png'));await fs.access(path.join(root,'google4353e3838371284d.html'));
});
test('head editing does not rewrite arbitrary HTML body or scripts',()=>{
 const s='<!doctype html><html><head><title>old</title><script src="a.js"></script><link rel="icon" href="x.ico"></head><body><main>Hi</main><script>let x=5;</script></body></html>';
 const p=optimizePage(s,'index.html');assert.ok(p.endsWith('<body><main>Hi</main><script>let x=5;</script></body></html>'));assert.ok(p.includes('<script src="a.js"></script>'));assert.ok(p.includes('<link rel="icon" href="x.ico">'));
});
