import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'..'),payload=path.join(here,'payload');
const changes=new Map();
const read=rel=>fs.readFile(path.join(root,rel),'utf8');
const replaceOne=(text,re,value,label)=>{const matches=[...text.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];if(matches.length!==1)throw Error(`Expected one ${label}, found ${matches.length}. No project files changed.`);return text.replace(re,()=>value)};
const version='catalog-nav-v1';
try{
  let html=await read('store/index.html'),js=await read('store/shop.js');
  if(!html.includes('id="catalogChoices"')){
    html=replaceOne(html,/<section\b[^>]*id="view-catalog"[^>]*>[\s\S]*?<\/section>\s*(?=<section\b[^>]*id="view-product")/, (await fs.readFile(path.join(payload,'catalog-section.html'),'utf8')).trimStart(),'catalog section');
  }else if(!html.includes('id="catalogResults"'))throw Error('Unknown existing catalog layout. No changes made.');
  if(!html.includes('catalog-navigation.css'))html=replaceOne(html,/<link\b[^>]*href="app\.css(?:\?[^\"]*)?"[^>]*>/,html.match(/<link\b[^>]*href="app\.css(?:\?[^\"]*)?"[^>]*>/)?.[0]+'\n  <link rel="stylesheet" href="catalog-navigation.css?v=1">','store stylesheet');
  html=replaceOne(html,/src="shop\.js(?:\?[^\"]*)?"/,`src="shop.js?v=${version}"`,'shop module');
  if(!js.includes('createCatalogBrowser')){
    if(!js.includes('function displayedPrice(')||!js.includes('function card(')||!js.includes('let catalogLoaded='))throw Error('Unrecognized shop implementation. No changes made.');
    js=`import {createCatalogBrowser} from './catalog-navigation.js?v=1';\n`+js;
    js=replaceOne(js,/function renderCatalog\(\)\s*\{[\s\S]*?\n\}\s*(?=function show\()/,`const catalogBrowser=createCatalogBrowser({getProducts:()=>products,renderCard:card,getPrice:displayedPrice,byNewest,isLoaded:()=>catalogLoaded});\nfunction renderCatalog(){catalogBrowser.render();}\n\n`,'catalog renderer');
    js=replaceOne(js,/if\(a\.dataset\.go\)\s*return show\(a\.dataset\.go\);/,`if(a.dataset.go){if(a.dataset.go==='catalog')catalogBrowser.reset();return show(a.dataset.go);}`,'catalog entry');
    js=replaceOne(js,/if\(a\.dataset\.type\)\s*\{\$\('#typeFilter'\)\.value=a\.dataset\.type;\s*return show\('catalog'\)\}/,`if(a.dataset.type){catalogBrowser.showType(a.dataset.type);return show('catalog')}`,'type shortcut');
    js=replaceOne(js,/\['search','typeFilter','stageFilter','sortFilter'\]\.forEach\(id=>\$\('#'\+id\)\?\.addEventListener\('input',renderCatalog\)\);/,`// Catalog search and filter events are managed by catalog-navigation.js.`,'old search listeners');
  }else if(!js.includes('catalogBrowser.render()'))throw Error('Unknown catalog integration. No changes made.');
  changes.set('store/index.html',html);changes.set('store/shop.js',js);
  for(const rel of ['store/catalog-navigation-core.js','store/catalog-navigation.js','store/catalog-navigation.css','tests/store-navigation.test.mjs'])changes.set(rel,await fs.readFile(path.join(payload,rel),'utf8'));
  const pending=[];for(const [rel,after] of changes){let before=null;try{before=await read(rel)}catch(e){if(e.code!=='ENOENT')throw e}if(before!==after)pending.push({rel,before,after});}
  if(!pending.length){console.log('Store navigation already installed.');process.exit(0);}
  const backup=path.join(root,'.zad-store-navigation-backup',new Date().toISOString().replace(/[:.]/g,'-'));
  for(const {rel,before} of pending){if(before!==null){const dest=path.join(backup,rel);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,before)}}
  const written=[];try{for(const {rel,after} of pending){const dest=path.join(root,rel);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,after);written.push(rel);}}catch(e){for(const {rel,before} of pending.filter(p=>written.includes(p.rel))){const dest=path.join(root,rel);if(before===null)await fs.rm(dest,{force:true});else await fs.writeFile(dest,before)}throw e;}
  console.log(`Installed store navigation (${pending.length} files). Backup: ${backup}`);
  console.log('No catalog records, Firebase rules, payment code or live data changed.');
}catch(e){console.error(e.message);process.exitCode=1;}
