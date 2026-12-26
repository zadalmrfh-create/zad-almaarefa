// Presentation-only classification. Never mutates product IDs, prices or source records.
export const TREE = [
  {id:'azhar',label:'الأزهر',icon:'🕌',description:'الإعدادية والثانوية',children:[
    {id:'prep',label:'المرحلة الإعدادية',icon:'📚',children:[
      {id:'prep1',label:'الصف الأول الإعدادي',icon:'١'},{id:'prep2',label:'الصف الثاني الإعدادي',icon:'٢'},{id:'prep3',label:'الصف الثالث الإعدادي',icon:'٣'}]},
    {id:'secondary',label:'المرحلة الثانوية',icon:'🎓',children:[
      {id:'sec1',label:'الصف الأول الثانوي الأزهري',icon:'١'},{id:'sec2',label:'الصف الثاني الثانوي الأزهري',icon:'٢'},{id:'sec3',label:'الصف الثالث الثانوي الأزهري',icon:'٣'}]}
  ]},
  {id:'bac',label:'البكالوريا',icon:'🎓',description:'المرحلة الثانوية',children:[
    {id:'secondary',label:'المرحلة الثانوية',icon:'📚',children:[
      {id:'sec1',label:'الصف الأول الثانوي',icon:'١'},{id:'sec2',label:'الصف الثاني الثانوي',icon:'٢'}]}
  ]}
];
export const DIGITAL_TYPES = new Set(['book','summary','evaluation','exam']);
export function normalize(value){
  return String(value??'').toLowerCase().normalize('NFKC')
    .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g,'')
    .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
    .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660))
    .replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0))
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
}
const word=(s,re)=>new RegExp(`(?:^| )(${re})(?: |$)`).test(s);
const prepRE=/(?:اعداد[ىي]|اعداديه)/;
const secRE=/(?:ثانو[ىي]|بكالوريا)/;
const azharRE=/ازهر/;
const bacRE=/بكالوريا/;
const generalRE=/(?:^| )(?:العام|عام)(?: |$)/;
const ORDINALS=['(?:الاول|اول|اولي|الاولي|1|1ث|1ع)','(?:الثاني|ثاني|الثانيه|ثانيه|تاني|تانيه|2|2ث|2ع)','(?:الثالث|ثالث|الثالثه|ثالثه|تالت|تالته|3|3ث|3ع)'];
export function gradeNumber(value){
  const g=normalize(value);
  const hits=ORDINALS.map((re,i)=>word(g,`و?${re}`)?i+1:0).filter(Boolean);
  return hits.length===1?hits[0]:0;
}
export function classify(product){
  const stage=normalize(product?.stage),grade=normalize(product?.grade);
  const meta=`${stage} ${grade}`;
  const bac=bacRE.test(meta),azhar=azharRE.test(meta),prep=prepRE.test(meta)||word(grade,'[123]ع');
  const general=generalRE.test(stage);
  const secondary=secRE.test(meta)||word(grade,'[123]ث');
  const n=gradeNumber(grade);
  // Conflicting explicit system labels remain searchable, not guessed into a category.
  if(bac&&azhar || (prep&&bac) || (prep&&secondary)) return [];
  if(prep && !general && n>=1 && n<=3) return ['azhar','prep',`prep${n}`];
  if(bac && !general && (n===1||n===2)) return ['bac','secondary',`sec${n}`];
  if(azhar && !general && secondary && (n===1||n===2||n===3)) return ['azhar','secondary',`sec${n}`];
  return [];
}
export function pathNodes(path=[]){
  const nodes=[];let children=TREE;
  for(const id of path){const node=children.find(x=>x.id===id);if(!node)break;nodes.push(node);children=node.children||[];}
  return nodes;
}
export function matchesPath(product,path=[]){
  const actual=classify(product);
  return path.every((id,i)=>actual[i]===id);
}
const TYPE_ALIASES={book:'كتاب كتب',summary:'ملخص ملخصات مذكرة',evaluation:'تقييم تقييمات واجب اداء صفي',exam:'امتحان امتحانات اختبار اختبارات'};
const GRADE_ALIASES={1:'اول الاول اولى الأولى 1',2:'ثاني الثاني ثانية تاني تانية 2',3:'ثالث الثالث ثالثة تالت تالتة 3'};
export function termOf(p){
  const explicit=normalize(p?.term??p?.semester??'');
  const detect=s=>{
    const one=/(?:^| )(?:الترم|ترم|الفصل(?: الدراسي)?) (?:الاول|الاولى|اول|اولي|1)(?: |$)|(?:^| )ت1(?: |$)/.test(s);
    const two=/(?:^| )(?:الترم|ترم|الفصل(?: الدراسي)?) (?:الثاني|ثاني|الثانيه|تاني|2)(?: |$)|(?:^| )ت2(?: |$)/.test(s);
    if(one&&two)return 'both'; return one?'1':two?'2':'';
  };
  if(explicit){if(/^(?:1|اول|الاول|اولي|first)$/.test(explicit))return '1';if(/^(?:2|ثاني|الثاني|تاني|second)$/.test(explicit))return '2';if(/^(?:both|all|كامل|العام الكامل|الترمين|الترمان|الفصلين|السنه كامله)$/.test(explicit))return 'both';const found=detect(explicit);if(found)return found;}
  return detect(normalize(p?.title))||'unknown';
}
export function searchText(p){
  const path=classify(p), n=gradeNumber(p.grade), meta=normalize(`${p.stage??''} ${p.grade??''}`);
  const gradeAliases=n?GRADE_ALIASES[n]:'';
  const stageAliases=prepRE.test(meta)?'اعدادي الاعدادية':secRE.test(meta)?'ثانوي الثانوية':'';
  const sysAliases=path[0]==='azhar'||azharRE.test(meta)?'ازهر الازهر ازهري ازهرية':path[0]==='bac'||bacRE.test(meta)?'بكالوريا البكالوريا':'';
  const term=termOf(p);
  return normalize([p.title,p.description,p.subject,p.teacherName,p.grade,p.stage,TYPE_ALIASES[p.type],gradeAliases,stageAliases,sysAliases,pathNodes(path).map(n=>n.label).join(' '),term==='1'||term==='both'?'ترم اول الفصل الدراسي الاول':'',term==='2'||term==='both'?'ترم ثاني الفصل الدراسي الثاني':''].filter(Boolean).join(' '));
}
export const catalogProducts=products=>products.filter(p=>DIGITAL_TYPES.has(p.type));
export function filterProducts(products,{path=[],scope='path',query='',type='',subject='',term='',min='',max=''}={},getPrice=p=>Number(p.price)){
  const tokens=normalize(query).split(' ').filter(Boolean);
  const minPrice=min===''?null:Number(min),maxPrice=max===''?null:Number(max);
  if((minPrice!==null&&(!Number.isFinite(minPrice)||minPrice<0))||(maxPrice!==null&&(!Number.isFinite(maxPrice)||maxPrice<0))||(minPrice!==null&&maxPrice!==null&&minPrice>maxPrice))return [];
  return catalogProducts(products).filter(p=>{
    if(scope!=='all'&&!matchesPath(p,path))return false;
    if(type&&type!==p.type)return false;
    if(subject&&normalize(p.subject)!==subject)return false;
    if(term){const t=termOf(p);if(t!==term&&!(t==='both'&&(term==='1'||term==='2')))return false;}
    const price=getPrice(p);
    if((minPrice!==null&&(!Number.isFinite(price)||price<minPrice))||(maxPrice!==null&&(!Number.isFinite(price)||price>maxPrice)))return false;
    return tokens.length===0||tokens.every(t=>searchText(p).includes(t));
  });
}
export function subjectOptions(products,path=[],scope='path'){
  const map=new Map();for(const p of catalogProducts(products)){if(scope!=='all'&&!matchesPath(p,path))continue;const key=normalize(p.subject);if(key&&!map.has(key))map.set(key,String(p.subject).trim());}
  return [...map].sort((a,b)=>a[1].localeCompare(b[1],'ar'));
}
export function sortProducts(products,sort,getPrice,byNewest){
  const out=[...products];
  if(sort==='cheap')out.sort((a,b)=>getPrice(a)-getPrice(b));
  else if(sort==='expensive')out.sort((a,b)=>getPrice(b)-getPrice(a));
  else if(sort==='name')out.sort((a,b)=>String(a.title).localeCompare(String(b.title),'ar'));
  else if(sort==='new')out.sort(byNewest);
  else out.sort((a,b)=>Number(b.popular||0)-Number(a.popular||0)||byNewest(a,b));
  return out;
}
