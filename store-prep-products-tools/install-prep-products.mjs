import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'..');
const version='prep14-20261214';
const read=rel=>fs.readFile(path.join(root,rel),'utf8');
const normal=s=>String(s??'').normalize('NFKC').replace(/[\u064b-\u065f\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
// Keep existing source bytes intact; locate the static baseProducts array without executing project code.
function locateArray(text){
  const matches=[...text.matchAll(/\bexport\s+const\s+baseProducts\s*=\s*\[/g)];
  if(matches.length!==1)throw Error('Unknown catalog structure. No changes made.');
  const start=matches[0].index+matches[0][0].length-1;
  let depth=0,quote='',escaped=false;
  for(let i=start;i<text.length;i++){
    const c=text[i];
    if(quote){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c===quote)quote='';continue;}
    if(c==='"'||c==="'"){quote=c;continue;}
    if(c==='[')depth++;
    if(c===']'&&--depth===0){
      let data;try{data=JSON.parse(text.slice(start,i+1))}catch{throw Error('Catalog array is not the expected JSON data format. No changes made.');}
      if(!Array.isArray(data)||data.some(x=>!x||typeof x.id!=='string'))throw Error('Unexpected product format. No changes made.');
      return {start,end:i,data};
    }
  }
  throw Error('Unclosed catalog array. No changes made.');
}
function replaceOne(text,re,fn,label){
  const matches=[...text.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];
  if(matches.length!==1)throw Error(`Expected one ${label}; found ${matches.length}. No changes made.`);
  return text.replace(re,fn);
}
try{
  const items=JSON.parse(await fs.readFile(path.join(here,'payload/products.json'),'utf8'));
  if(items.length!==14||new Set(items.map(p=>p.id)).size!==14||items.some(p=>p.deliveryReady!==false||JSON.stringify(p).includes('mega.nz')))throw Error('Invalid update payload.');
  const catalog=await read('store/catalog-data.js');
  const {start,end,data}=locateArray(catalog);
  if(new Set(data.map(p=>p.id)).size!==data.length)throw Error('Duplicate product IDs in existing catalog. Resolve before installing.');
  const additions=[];let order=Math.max(0,...data.map(p=>Number(p.baseOrder)||0));
  for(const p of items){
    const same=data.find(x=>x.id===p.id);
    if(same){if(same.source!==p.source)throw Error('Product ID collision: '+p.id);continue;}
    if(data.some(x=>normal(x.title)===normal(p.title)&&normal(x.grade)===normal(p.grade)))throw Error('Possible duplicate product: '+p.title+'. No changes made.');
    additions.push({...p,baseOrder:++order});
  }
  let updated=catalog;
  if(additions.length){
    const inside=catalog.slice(start+1,end).trimEnd();
    const body=JSON.stringify(additions,null,2).slice(1,-1).trimEnd();
    updated=catalog.slice(0,start+1)+inside+(data.length?',':'')+body+'\n'+catalog.slice(end);
    const after=locateArray(updated).data;
    if(after.length!==data.length+additions.length||JSON.stringify(after.slice(0,data.length))!==JSON.stringify(data))throw Error('Existing catalog verification failed. No changes made.');
  }
  const changes=new Map([['store/catalog-data.js',updated]]);
  // Cache-bust only the relevant module URLs; never replace checkout, coupon or catalog-navigation logic.
  for(const name of ['shop','admin']){
    const jsRel=`store/${name}.js`, htmlRel=`store/${name==='shop'?'index':'admin'}.html`;
    const js=await read(jsRel),html=await read(htmlRel);
    changes.set(jsRel,replaceOne(js,/(['"])\.\/catalog-data\.js(?:\?[^'"]*)?\1/g,(_m,q)=>`${q}./catalog-data.js?v=${version}${q}`,`${name} catalog import`));
    changes.set(htmlRel,replaceOne(html,new RegExp(`src="${name}\\.js(?:\\?[^\"]*)?"`,'g'),()=>`src="${name}.js?v=${version}"`,`${name} module reference`));
  }
  const pending=[];for(const [rel,after] of changes){const before=await read(rel);if(before!==after)pending.push({rel,before,after});}
  if(!pending.length){console.log('Already installed: 14 prep products. No changes.');process.exit(0);}
  const backup=path.join(root,'.zad-prep-products-backup',new Date().toISOString().replace(/[:.]/g,'-'));
  for(const {rel,before} of pending){const dest=path.join(backup,rel);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,before);}
  const written=[];try{for(const {rel,after} of pending){await fs.writeFile(path.join(root,rel),after);written.push(rel);}}catch(e){for(const {rel,before} of pending.filter(x=>written.includes(x.rel)))await fs.writeFile(path.join(root,rel),before);throw e;}
  console.log(`Added ${additions.length} catalog products (${data.length+additions.length} base products total).`);
  console.log(`Backup: ${backup}`);
  console.log('No existing records, prices, Firebase rules or live data changed. Import the separate selected-only private JSON in store admin to enable delivery.');
}catch(e){console.error(e.message);process.exitCode=1;}
