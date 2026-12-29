export const MEALS=['Breakfast','Lunch','Dinner','Snacks'];
export const LABELS=['Calories','Protein','Carbs','Fat'];
export const LIMIT=100000;
export const today=()=>dateKey(new Date());
export function dateKey(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function shiftDay(s,d){const [y,m,a]=s.split('-').map(Number);return dateKey(new Date(y,m-1,a+d,12))}
export function validDate(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&dateKey(new Date(s+'T12:00:00'))===s}
export const finite=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=LIMIT;
export const clean=x=>String(x??'').trim().slice(0,200);
export function foodFromRow(r){return {id:'usda:'+r[0],name:r[1],source:'USDA · '+r[2],basis:'100g',n:r.slice(3,7),portions:r[7],url:'https://fdc.nal.usda.gov/food-details/'+r[0]+'/nutrients'}}
export function validFood(f){return f&&typeof f.id==='string'&&f.id.length<=200&&typeof f.name==='string'&&f.name.length>0&&f.name.length<=500&&typeof f.source==='string'&&f.source.length<=100&&['100g','serving'].includes(f.basis)&&Array.isArray(f.n)&&f.n.length===4&&finite(f.n[0])&&f.n.slice(1).every(v=>v===null||finite(v))&&Array.isArray(f.portions)&&f.portions.length<=30&&f.portions.every(p=>Array.isArray(p)&&p.length===2&&typeof p[0]==='string'&&p[0].length<=150&&finite(p[1])&&p[1]>0)}
export function options(f){return f.basis==='serving'?[['Serving',1]]:[['Grams',1],['Ounces',28.349523125],...f.portions.map(([name,w])=>[name,w])]}
export function nutrients(f,qty,mult){if(!validFood(f)||!finite(qty)||qty<=0||!finite(mult)||mult<=0)throw Error('Enter a positive quantity.');let scale=qty*mult/(f.basis==='100g'?100:1);if(scale>LIMIT)throw Error('Quantity is too large.');return f.n.map(v=>v===null?null:v*scale)}
export function totals(entries){const out=[0,0,0,0],incomplete=[false,false,false,false];for(const e of entries){const vals=nutrients(e.food,e.qty,e.mult);vals.forEach((v,i)=>{if(v===null)incomplete[i]=true;else out[i]+=v})}return {out,incomplete}}
export function validEntry(e){try{return e&&typeof e.id==='string'&&e.id.length<=200&&validDate(e.date)&&MEALS.includes(e.meal)&&typeof e.unit==='string'&&e.unit.length<=150&&nutrients(e.food,e.qty,e.mult).every(v=>v===null||Number.isFinite(v))}catch{return false}}
export function validateState(s){if(!s||s.version!==1||!Array.isArray(s.entries)||!Array.isArray(s.favorites)||!Array.isArray(s.custom)||s.entries.length>50000||s.favorites.length>5000||s.custom.length>5000||!s.entries.every(validEntry)||!s.favorites.every(validFood)||!s.custom.every(validFood)||new Set(s.entries.map(e=>e.id)).size!==s.entries.length)throw Error('This is not a valid Food Diary backup.');return {version:1,entries:s.entries,favorites:s.favorites,custom:s.custom}}
export const blank=()=>({version:1,entries:[],favorites:[],custom:[]});
export function normalize(s){return s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim()}
const stem=w=>w.length>4&&w.endsWith('ies')?w.slice(0,-3)+'y':w.length>4&&w.endsWith('oes')?w.slice(0,-2):w.length>3&&w.endsWith('s')&&!w.endsWith('ss')?w.slice(0,-1):w;
export function scoreName(name,q){
 const n=normalize(name),terms=normalize(q).split(' ').filter(Boolean).map(stem),words=n.split(' ').map(stem);
 if(!terms.length||terms.some(t=>!words.some(w=>w===t||w.startsWith(t))))return -1;
 const phrase=terms.join(' '),nw=words.join(' '),head=normalize(name.split(',')[0]).split(' ').map(stem).join(' ');
 let score=terms.reduce((a,t)=>a+(words.includes(t)?20:7),0);
 if(nw===phrase)score+=75;
 if(head===phrase)score+=48;else if(head.startsWith(phrase+' '))score+=12;else if(head===terms.at(-1))score+=24;
 if(nw.startsWith(phrase+' '))score+=15;
 if(nw.includes(phrase))score+=6;
 // Surface the ordinary food ahead of specialty derivatives unless the
 // search explicitly asks for them. Never merge raw and cooked records.
 for(const w of ['flour','chip','candy','tube','powder','dried','dehydrated','babyfood','infant','dessert','extract','imitation','oil','starch','crumb','syrup','cracker','cookie'])if(words.includes(w)&&!terms.includes(w))score-=72;
 if(words.includes('plain')&&!terms.includes('plain'))score+=8;
 if(words.includes('raw')&&!terms.includes('raw'))score+=3;
 if(words.includes('cooked')&&!terms.includes('cooked'))score+=5;
 score-=Math.min(20,Math.max(0,words.length-terms.length)*.7);
 return score;
}
export function searchLocal(rows,extras,q,limit=60){if(!normalize(q))return [];const hits=[];for(const f of extras){const score=scoreName(f.name,q);if(score>=0)hits.push([score+5,f])}for(const r of rows){const score=scoreName(r[1],q);if(score>=0)hits.push([score+(r[2]==='Survey Foods'?2:0),r])}hits.sort((a,b)=>b[0]-a[0]||String(a[1][1]??a[1].name).localeCompare(String(b[1][1]??b[1].name)));const seen=new Set();return hits.flatMap(([_,r])=>{const f=Array.isArray(r)?foodFromRow(r):r;const key=normalize(f.name)+'|'+f.n.join(',');if(seen.has(key))return [];seen.add(key);return [f]}).slice(0,limit)}
export function fromFdc(r){const ns=new Map();const ordered=(r.foodNutrients??[]).slice().sort((a,b)=>Number(/per 100/i.test(b.derivationDescription||''))-Number(/per 100/i.test(a.derivationDescription||'')));for(const n of ordered)if(Number.isFinite(n.value)&&!ns.has(n.nutrientId))ns.set(n.nutrientId,n.value);const energy=ns.get(1008)??ns.get(2048)??ns.get(2047);if(!finite(energy)||!r.description)return null;const p=r.servingSizeUnit?.toLowerCase()==='g'&&finite(r.servingSize)&&r.servingSize>0?[[r.householdServingFullText?'1 serving ('+clean(r.householdServingFullText).slice(0,130)+')':'1 serving',r.servingSize]]:[];const f={id:'usda:'+r.fdcId,name:r.description,brand:clean(r.brandName||r.brandOwner),source:clean(r.brandOwner||r.brandName)?'USDA · '+clean(r.brandOwner||r.brandName).slice(0,85):'USDA · Branded',barcode:typeof r.gtinUpc==='string'?clean(r.gtinUpc).slice(0,32):undefined,basis:'100g',n:[energy,ns.get(1003)??null,ns.get(1005)??null,ns.get(1004)??null],portions:p,url:'https://fdc.nal.usda.gov/food-details/'+r.fdcId+'/nutrients'};return validFood(f)?f:null}
export function fromOFF(r){const ns=r.nutriments??{},num=v=>v===null||v===undefined||v===''?null:Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;let kcal=num(ns['energy-kcal_100g']);if(kcal===null&&num(ns.energy_100g)!==null)kcal=num(ns.energy_100g)/4.184;if(kcal===null||kcal>900||!r.product_name||!r.code)return null;const weight=num(r.serving_quantity),p=weight&&r.serving_quantity_unit?.toLowerCase()==='g'?[[r.serving_size?'1 serving ('+clean(r.serving_size).slice(0,130)+')':'1 serving',weight]]:[];const f={id:'off:'+r.code,name:clean(r.product_name)+(r.brands?' · '+clean(r.brands).slice(0,120):''),source:'Open Food Facts',barcode:String(r.code).slice(0,32),basis:'100g',n:[kcal,num(ns.proteins_100g),num(ns.carbohydrates_100g),num(ns.fat_100g)],portions:p,url:'https://world.openfoodfacts.org/product/'+encodeURIComponent(r.code)};return validFood(f)?f:null}

// Match the name or brand, not unrelated single-term hits from a remote API.
// Prefer USDA entries when both catalogs identify the same UPC; never merge nutrients.
export function matchBranded(foods,q){
 const query=normalize(q),terms=query.split(' ').filter(Boolean).map(stem);
 if(!terms.length)return [];
 const barcodeKey=s=>String(s||'').replace(/^0+/,'');
 const barcode=/^\d{8,14}$/.test(query),seen=new Set();
 const fields=f=>[f.name,f.brand||'',f.source].map(normalize);
 const text=f=>fields(f).join(' ');
 const phrase=f=>fields(f).some(n=>(' '+n.split(' ').map(stem).join(' ')+' ').includes(' '+terms.join(' ')+' ')||n.replace(/ /g,'').includes(query.replace(/ /g,'')));
 const hits=foods.filter(validFood).filter(f=>f.basis!=='100g'||f.n[0]<=900).filter(f=>{
  if(barcode)return barcodeKey(f.barcode)===barcodeKey(query);
  const words=text(f).split(' ').map(stem);
  return terms.every(t=>words.some(w=>w===t||w.startsWith(t)))||phrase(f);
 });
 const exact=(!barcode&&terms.length>1)?hits.filter(phrase):[];
 return (exact.length?exact:hits).filter(f=>{const key=f.barcode?'upc:'+barcodeKey(f.barcode):f.id;if(seen.has(key))return false;seen.add(key);return true});
}

export function needsBrandedLookup(local,q){return !local.some(f=>scoreName(f.name,q)>=45)}
