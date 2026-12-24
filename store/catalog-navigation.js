import {TREE,pathNodes,matchesPath,catalogProducts,filterProducts,subjectOptions,sortProducts} from './catalog-navigation-core.js?v=1';

export function createCatalogBrowser({getProducts,renderCard,getPrice,byNewest,isLoaded}){
  const root=document.getElementById('view-catalog');
  if(!root)throw new Error('Catalog navigation markup missing');
  const $=id=>document.getElementById(id);
  if(location.hash==='#catalog' && new URLSearchParams(location.search).get('track')==='vsdc') $('search').value='VSDC';
  if(location.hash==='#catalog' && new URLSearchParams(location.search).get('track')==='ai') $('search').value='الذكاء الاصطناعي';
  if(location.hash==='#catalog' && new URLSearchParams(location.search).get('track')==='web') $('search').value='البرمجة وتطوير المواقع';
  if(location.hash==='#catalog' && new URLSearchParams(location.search).get('track')==='design') $('search').value='التصميم والجرافيك';
  if(location.hash==='#catalog' && new URLSearchParams(location.search).get('track')==='data') $('search').value='تحليل البيانات';
  if(location.hash==='#catalog' && new URLSearchParams(location.search).get('track')==='security') $('search').value='الأمن السيبراني والشبكات';
  if(location.hash==='#catalog' && new URLSearchParams(location.search).get('track')==='freelance') $('search').value='أساسيات العمل الحر';
  const controls=['search','typeFilter','subjectFilter','termFilter','minPriceFilter','maxPriceFilter','sortFilter','catalogScope'];
  const get=id=>$(id).value;
  let path=[],showAll=false;
  const num=n=>Number(n).toLocaleString('ar-EG');
  const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
  const button=(text,action,value,cls='secondary')=>{const el=make('button',text,cls);el.type='button';el.dataset.catalogAction=action;if(value!==undefined)el.dataset.catalogValue=value;return el};
  function clearFilters(){for(const id of controls)$(id).value=id==='sortFilter'?'popular':id==='catalogScope'?'path':'';}
  function reset(){path=[];showAll=false;clearFilters();}
  function filters(){return {path:[...path],scope:get('catalogScope'),query:get('search'),type:get('typeFilter'),subject:get('subjectFilter'),term:get('termFilter'),min:get('minPriceFilter'),max:get('maxPriceFilter')};}
  function hasFilters(f){return Boolean(f.query.trim()||f.type||f.subject||f.term||f.min!==''||f.max!==''||f.scope==='all'||get('sortFilter')!=='popular');}
  function rebuildSubjects(list){
    const select=$('subjectFilter'),old=select.value,options=subjectOptions(list,path,get('catalogScope'));
    // Keep the selection stable while a Firestore snapshot is updating.
    const signature=JSON.stringify(options);
    if(select.dataset.signature!==signature){
      select.replaceChildren(new Option('كل المواد',''),...options.map(([key,label])=>new Option(label,key)));
      select.dataset.signature=signature;
      if(old&&options.some(([key])=>key===old))select.value=old;
    }
  }
  function renderTrail(nodes){
    const trail=$('catalogTrail');trail.replaceChildren();
    const labels=['الكتب والملخصات',...nodes.map(n=>n.label)];
    labels.forEach((label,i)=>{
      if(i)trail.append(make('span','‹','catalog-crumb-divider'));
      if(i===labels.length-1){const active=make('span',label,'catalog-current');active.setAttribute('aria-current','page');trail.append(active)}
      else trail.append(button(label,'up',String(i),'catalog-crumb'));
    });
    $('catalogBack').hidden=path.length===0;
  }
  function renderNavigation(list,nodes){
    const children=nodes.length?(nodes.at(-1).children||[]):TREE;
    const heading=$('catalogStepTitle'),choices=$('catalogChoices');
    heading.textContent=children.length?['اختر نظام التعليم','اختر المرحلة الدراسية','اختر الصف الدراسي'][nodes.length]:nodes.at(-1).label;
    choices.replaceChildren();
    for(const node of children){
      const el=button(undefined,'choose',node.id,'catalog-choice');
      const icon=make('span',node.icon,'catalog-choice-icon');icon.setAttribute('aria-hidden','true');
      const copy=make('span',undefined,'catalog-choice-copy');copy.append(make('strong',node.label));
      if(node.description)copy.append(make('small',node.description));
      const count=list.filter(p=>matchesPath(p,[...path,node.id])).length;
      copy.append(make('small',isLoaded()?`${num(count)} منتج متاح`:'جارِ تحميل المنتجات…','catalog-choice-count'));
      el.append(icon,copy,make('span','‹','catalog-choice-arrow'));choices.append(el);
    }
    choices.hidden=children.length===0;
    $('catalogAll').hidden=children.length===0;
    $('catalogAll').textContent=showAll?'إخفاء العرض الشامل':path.length?'عرض كل منتجات هذا القسم':'عرض كل الكتب والملخصات';
    $('catalogAll').setAttribute('aria-pressed',String(showAll));
    $('catalogScopeLabel').textContent=path.length?'نطاق البحث والفلترة':'نطاق العرض';
    $('catalogScope').options[0].textContent=path.length?'داخل القسم المحدد':'المتجر بالكامل (الكتب والملخصات)';
  }
  function render(){
    const list=catalogProducts(getProducts()),nodes=pathNodes(path);
    rebuildSubjects(list);
    renderTrail(nodes);renderNavigation(list,nodes);
    const f=filters(),leaf=nodes.length===3,active=hasFilters(f),visible=leaf||showAll||active;
    const results=$('catalogResults'),grid=$('catalogGrid'),count=$('catalogCount');
    results.hidden=!visible;
    if(active) $('catalogAll').hidden=true;
    const scoped=f.scope==='all'?list:list.filter(p=>matchesPath(p,path));
    count.textContent=isLoaded()?(visible?'':`${num(scoped.length)} منتج متاح في ${path.length?'هذا القسم':'المكتبة'}`):'جارِ تحميل المنتجات…';
    if(!visible){grid.replaceChildren();return;}
    $('catalogResultTitle').textContent=f.scope==='all'||!path.length?'نتائج من جميع الكتب والملخصات':`منتجات ${nodes.at(-1).label}`;
    const badPrice=(f.min!==''&&(!Number.isFinite(Number(f.min))||Number(f.min)<0))||(f.max!==''&&(!Number.isFinite(Number(f.max))||Number(f.max)<0))||(f.min!==''&&f.max!==''&&Number(f.min)>Number(f.max));
    $('catalogPriceError').hidden=!badPrice;
    if(!isLoaded()){grid.replaceChildren(make('div','جارِ تحميل المنتجات…','empty'));return;}
    const out=sortProducts(filterProducts(list,f,getPrice),get('sortFilter'),getPrice,byNewest);
    count.textContent=`${num(out.length)} من ${num(scoped.length)} منتج`;
    $('catalogResultCount').textContent=count.textContent;
    if(badPrice){grid.replaceChildren(make('div','اضبط نطاق السعر ثم حاول مرة أخرى.','empty'));return;}
    if(!out.length){grid.replaceChildren(make('div',active?'لا توجد منتجات تطابق البحث والفلاتر. جرّب إعادة الضبط أو البحث في كل المتجر.':'لا توجد منتجات جاهزة للعرض في هذا الصف حاليًا.','empty'));return;}
    grid.innerHTML=out.map(renderCard).join('');
  }
  function navigate(next){path=next;showAll=false;clearFilters();render();$('catalogStepTitle').focus({preventScroll:true});}
  root.addEventListener('click',event=>{
    const el=event.target.closest('[data-catalog-action]');if(!el||!root.contains(el))return;
    switch(el.dataset.catalogAction){
      case 'choose':{const next=[...path,el.dataset.catalogValue];if(pathNodes(next).length===next.length)navigate(next);break;}
      case 'up':navigate(path.slice(0,Number(el.dataset.catalogValue)));break;
      case 'back':navigate(path.slice(0,-1));break;
      case 'all':showAll=!showAll;render();break;
      case 'clear':clearFilters();showAll=false;render();break;
    }
  });
  for(const id of controls)$(id).addEventListener(id==='search'||id==='minPriceFilter'||id==='maxPriceFilter'?'input':'change',render);
  return {render,reset,showType(type){reset();$('typeFilter').value=type;showAll=true;}};
}
