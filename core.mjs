// The current view is only a device preference, never diary or sync data.
export function restoreTab(...candidates){const saved=candidates.find(v=>['diary','history','weight','foods'].includes(v));return saved==='weight'?'history':saved??'diary'}
// Choose an axis once per gesture. After a left swipe starts, vertical drift
// must not affect either the slider position or the deletion threshold.
export function swipeIntent(dx,dy){
 dy=Math.abs(dy);
 if(Math.max(Math.abs(dx),dy)<7)return 'pending';
 return dx>0&&dx>=dy*1.5?'left':'native';
}
export function swipeCommit(dx,peak,width,speed){
 const reversing=peak-dx>12;
 const threshold=Math.min(150,width*.38);
 const flick=dx>=Math.min(80,width*.22)&&speed>=.75;
 return !reversing&&(dx>=threshold||flick);
}
export const MEALS=['Breakfast','Lunch','Dinner','Snacks'];
export const LABELS=['Calories','Protein','Carbs','Fat'];
export const LIMIT=100000;
export const today=()=>dateKey(new Date());
export function dateKey(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function shiftDay(s,d){const [y,m,a]=s.split('-').map(Number);return dateKey(new Date(y,m-1,a+d,12))}
export function validDate(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&dateKey(new Date(s+'T12:00:00'))===s}
// Calendar wheels operate on local dates; clamp the day when month/year changes.
export function calendarJump(year,month){
 const y=Number(year),m=Number(month);
 if(!Number.isInteger(y)||y<1000||y>9999||!Number.isInteger(m)||m<1||m>12)return null;
 return y+'-'+String(m).padStart(2,'0')+'-01';
}
export function calendarDays(year,month){
 const first=calendarJump(year,month);if(!first)return 0;
 return new Date(Number(year),Number(month),0,12).getDate();
}
export function wheelDate(year,month,day){
 const first=calendarJump(year,month),d=Number(day);
 if(!first||!Number.isInteger(d))return null;
 return first.slice(0,8)+String(Math.max(1,Math.min(d,calendarDays(year,month)))).padStart(2,'0');
}
export const finite=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=LIMIT;
export const clean=x=>String(x??'').trim().slice(0,200);
export function foodFromRow(r){return {id:'usda:'+r[0],name:r[1],source:'USDA · '+r[2],basis:'100g',n:r.slice(3,7),portions:r[7],url:'https://fdc.nal.usda.gov/food-details/'+r[0]+'/nutrients'}}
export function validFood(f){return f&&typeof f.id==='string'&&f.id.length<=200&&typeof f.name==='string'&&f.name.length>0&&f.name.length<=500&&typeof f.source==='string'&&f.source.length<=100&&['100g','serving'].includes(f.basis)&&Array.isArray(f.n)&&f.n.length===4&&finite(f.n[0])&&f.n.slice(1).every(v=>v===null||finite(v))&&Array.isArray(f.portions)&&f.portions.length<=30&&f.portions.every(p=>Array.isArray(p)&&p.length===2&&typeof p[0]==='string'&&p[0].length<=150&&finite(p[1])&&p[1]>0)}
// Only scale explicit volume portions with a measured weight. Keep the
// original choices and their indices intact for saved entries.
export const isCup=name=>/^1 cup(?=$|[ ,(])/i.test(name);
function cupOption(label,grams){
 const serving=label.match(/^1 serving \((.+)\)$/i);
 const text=(serving?.[1]??label).trim().replace(/(\d)(?=[¼½¾⅓⅔])/g,'$1 ').replace(/[¼½¾⅓⅔]/g,c=>({'¼':'1/4','½':'1/2','¾':'3/4','⅓':'1/3','⅔':'2/3'})[c]);
 const match=text.match(/^(\d+\s+)?(\d+\/\d+|\d*\.?\d+)\s+cups?(?=$|[ ,(])(.*)$/i);
 if(!match||/\b(?:makes?|yields?|about|approx|container|package|piece|reconstituted)\b/i.test(text))return;
 const [,whole,amount,description]=match;
 // A package annotation in grams belongs to the original serving.
 if(serving&&description&&!/^\s*\(\d+(?:\.\d+)?\s*g\)$/i.test(description))return;
 const [num,den=1]=amount.split('/').map(Number);
 if(!den||!num||whole&&!amount.includes('/'))return;
 const cups=Number(whole||0)+num/den;
 const weight=grams/cups;
 if(!finite(weight)||weight<=0)return;
 const suffix=serving?'':description.replace(/\s*\(1 NLEA serving\)$/i,'').trimEnd();
 return ['1 cup'+suffix,weight];
}
// Comparable USDA records in foods.json. Tests verify each weight against
// its FDC ID. Match whole foods to avoid using a flavor as an ingredient.
export const cupReferences=[
 [/^(?:(?:smooth|creamy|crunchy|natural|chunky|salted|unsalted) )*peanut butter(?: (?:creamy|smooth|crunchy|chunky|natural|unsalted|salted))*$/,174294,258],
 [/^(?:(?:whole|skim|nonfat|low fat|reduced fat|2|1|fat free|vitamin d|lactose free) )*milk(?: (?:whole|skim|2|1|nonfat|low fat|reduced fat|vitamin d|fat free))*$/,2705385,244],
 [/^(?:(?:plain|greek|nonfat|low fat|whole milk|vanilla) )*yogurt(?: (?:greek|plain|nonfat|low fat|vanilla))*$/,170886,245],
 [/^(?:(?:salted|unsalted|sweet cream) )*butter(?: salted| unsalted)?$/,173410,227],
 [/^(?:extra virgin |pure )?olive oil$/,2710186,224],
 [/^(?:pure |raw )?honey$/,169640,339],
 [/^(?:granulated |white |cane )*sugar$/,169655,200],
 [/^(?:all purpose |white |unbleached |bleached )*flour$/,168894,125],
 [/^(?:cooked (?:white |jasmine |basmati )?rice|(?:white |jasmine |basmati )?rice cooked)$/,169753,158],
 [/^(?:cooked brown rice|brown rice cooked)$/,169704,202],
 [/^(?:(?:dry|raw|uncooked) (?:white |brown )?rice|(?:white |brown )?rice (?:dry|raw|uncooked))$/,169703,185],
 [/^(?:cooked quinoa|quinoa cooked)$/,168917,185],
 [/^(?:dry quinoa|quinoa uncooked|uncooked quinoa)$/,168874,170],
 [/^(?:cooked (?:pasta|spaghetti|macaroni)|(?:pasta|spaghetti|macaroni) cooked)$/,2708357,140],
 [/^(?:rolled oats|old fashioned oats|quick oats|oats raw)$/,2708489,80],
 [/^(?:cooked oatmeal|oatmeal cooked|cooked oats)$/,173905,234],
 [/^(?:shredded (?:sharp |mild )?cheddar(?: cheese)?|cheddar cheese shredded)$/,2705709,113],
 [/^(?:raw |fresh )?blueberries(?: raw)?$/,171711,148],
 [/^(?:raw |fresh |baby )*spinach(?: raw)?$/,168462,30],
 [/^(?:raw |fresh |chopped )*broccoli(?: raw)?$/,2709643,90],
 [/^(?:brewed |black |iced )*coffee(?: black| brewed)?$/,2710375,240],
 [/^(?:sparkling |spring |purified |bottled |tap )?water$/,2710707,240],
 [/^(?:vanilla |chocolate |strawberry )?ice cream$/,2705630,135],
 [/^(?:semi sweet |dark |milk )?chocolate chips$/,2710333,225],
 [/^(?:air popped |popped )popcorn$/,2708219,8],
 [/^(?:general mills )?(?:original )?cheerios$/,173884,28],
 [/^(?:mild |medium |hot )?salsa$/,2709736,256],
 [/^(?:light |low fat |fat free )?sour cream$/,2705616,240]
];
export function estimateCup(f){
 if(f.basis!=='100g')return null;
 // Scale this product's own household measures before borrowing a density.
 for(const [label,g] of f.portions){
  const text=label.replace(/^1 serving \((.+)\)$/i,'$1').trim();
  const match=text.match(/^(\d*\.?\d+|\d+\/\d+)\s*(tbsp|tablespoons?|tsp|teaspoons?|fl\.?\s*oz|fluid ounces?|ml)\.?\s*(?:\(\d+(?:\.\d+)?\s*g\))?$/i);
  if(!match)continue;
  const [n,d=1]=match[1].split('/').map(Number);
  const unit=match[2].toLowerCase();
  const factor=/^(tbsp|table)/.test(unit)?16:/^(tsp|tea)/.test(unit)?48:unit==='ml'?240:8;
  const grams=g*factor*d/n;
  if(grams>0&&grams<=LIMIT&&Number.isFinite(grams))return {grams,source:text};
 }
 const name=normalize(f.name.split(' · ')[0]).replace(/\borganic /g,'').trim();
 const reference=cupReferences.find(([pattern])=>pattern.test(name));
 return reference?{grams:reference[2],source:'USDA FDC '+reference[1]}:null;
}
// A slice must be backed by the food's own recorded portion weight.
export const isSlice=name=>/^1\s+(?:[\w/-]+\s+){0,8}(?:piece\/)?slice(?=$|[ ,(])/i.test(name);
export function sliceable(name){
 const n=normalize(name);
 return /\b(?:pies?|pizzas?|cakes?|cheesecake|torte|bread|loaf)\b/.test(n)&&!/\bpie (?:filling|fillings|crust|shell|mix|spice)\b/.test(n)&&!/\b(?:dry mix|snack cakes|bread sticks)\b/.test(n);
}
function sliceOption(f,label,grams){
 const serving=label.match(/^1 serving \((.+)\)$/i),text=(serving?.[1]??label).trim();
 if(serving&&isSlice(text))return [text,grams];
 // Labels such as "2 slices (56 g)" give a known weight per slice.
 const count=text.match(/^(\d+(?:\.\d+)?)\s+slices?(?:\s*\(\d+(?:\.\d+)?\s*g\))?$/i);
 if(count&&Number(count[1])>0)return ['1 slice (from label)',grams/Number(count[1])];
 // USDA describes many pie and pizza wedges as a piece.
 if(sliceable(f.name)&&/\b(?:pie|pies|pizza|pizzas|cake|cakes|cheesecake|torte)\b/i.test(f.name)&&/^1 piece(?=$|[ ,(])/i.test(text)&&!/\b(?:individually wrapped|bite size|miniature)\b/i.test(text))
  return [text.replace(/^1 piece/i,'1 slice'),grams];
 return null;
}
function preferredSliceIndex(opts){
 let index=opts.findIndex(([n])=>/^1 (?:slice$|regular slice\b|medium or regular slice\b)/i.test(n));
 if(index<0)index=opts.findIndex(([n])=>isSlice(n)&&!/\b(?:mini|small|large|thin|thick)\b/i.test(n));
 if(index<0)index=opts.findIndex(([n])=>isSlice(n));return index;
}
export function options(f){
 if(f.basis==='serving')return [['Serving',1]];
 const opts=[['Grams',1],['Ounces',28.349523125],...f.portions];
 for(const [name,grams] of f.portions){
  if(isCup(name))continue;
  const cup=cupOption(name,grams);
  if(cup&&!opts.some(([n,w])=>n===cup[0]&&w===cup[1]))opts.push(cup);
 }
 if(!opts.some(([name])=>isCup(name))){
  const estimate=estimateCup(f);
  if(estimate)opts.push(['1 cup (estimated)',estimate.grams]);
 }
 for(const [name,grams] of f.portions){
  if(isSlice(name))continue;
  const slice=sliceOption(f,name,grams);
  if(slice&&finite(slice[1])&&slice[1]>0&&!opts.some(([n,w])=>isSlice(n)&&w===slice[1]))opts.push(slice);
 }
 return opts;
}
// Food Calories are numerically identical to kcal. Keep stored nutrition
// on its original basis; only scale the displayed/logged quantity.
export const DISPLAY_UNITS=[['serving','Serving / portion'],['cup','1 cup'],['slice','1 slice'],['g','1 gram'],['oz','1 ounce (weight)'],['100g','100 grams']];
export const validDisplayUnit=mode=>DISPLAY_UNITS.some(([id])=>id===mode);
export function portionView(f,mode='serving'){
 if(mode==='slice'){
  const opts=options(f),index=f.basis==='100g'?preferredSliceIndex(opts):-1;
  if(index<0)return {...portionView(f,'serving'),fallback:true,detail:'Slice weight unavailable'};
  const [name,mult]=opts[index];return {index,qty:1,mult,label:'slice',detail:name+' · '+Number(mult.toFixed(2))+' g'};
 }
 if(mode==='cup'){
  const opts=options(f);
  let index=opts.findIndex(([n])=>/^1 cup$/i.test(n));
  if(index<0)index=opts.findIndex(([n])=>isCup(n)&&cupOption(n,1));
  if(index<0)return {...portionView(f,'serving'),fallback:true,detail:'Cup weight unavailable'};
  const [name,mult]=opts[index];
  return {index,qty:1,mult,label:'cup',detail:name+' · '+Number(mult.toFixed(2))+' g'};
 }
 if(f.basis==='serving')return {index:0,qty:1,mult:1,label:'serving',detail:mode==='serving'?'':'Weight not available',fallback:mode!=='serving'};
 const opts=options(f);
 if(mode==='g')return {index:0,qty:1,mult:1,label:'g',detail:''};
 if(mode==='oz')return {index:1,qty:1,mult:opts[1][1],label:'oz',detail:''};
 if(mode==='100g')return {index:0,qty:100,mult:1,label:'100 g',detail:''};
 const original=opts.slice(0,2+f.portions.length);
 // A finished pie or similar sliced food defaults to a documented slice,
 // never an arbitrary whole pie or an unspecified measure.
 let index=sliceable(f.name)?preferredSliceIndex(opts):-1;
 if(index<0)index=original.findIndex(([name],i)=>i>1&&/^1 (serving|medium)\b/i.test(name));
 if(index<0)index=original.findIndex(([name],i)=>i>1&&/^1\s/.test(name));
 if(index<0&&original.length>2)index=2;
 if(index<0)return {index:0,qty:100,mult:1,label:'100 g',detail:'No serving size listed',fallback:true};
 const [name,mult]=opts[index];return {index,qty:1,mult,label:/^1 serving\b/i.test(name)?'serving':name,detail:name+' · '+Number(mult.toFixed(2))+' g'};
}
export function withServingWeight(f,grams){
 if(!finite(grams)||grams<=0)throw Error('Enter a positive serving weight.');
 const result={...f,basis:'100g',n:f.basis==='serving'?f.n.map(v=>v===null?null:v*100/grams):f.n.slice(),portions:[['1 serving',grams]]};
 if(!validFood(result))throw Error('Check the portion weight and nutrition values.');return result;
}
export function nutrients(f,qty,mult){if(!validFood(f)||!finite(qty)||qty<=0||!finite(mult)||mult<=0)throw Error('Enter a positive quantity.');let scale=qty*mult/(f.basis==='100g'?100:1);if(scale>LIMIT)throw Error('Quantity is too large.');return f.n.map(v=>v===null?null:v*scale)}
export function totals(entries){const out=[0,0,0,0],incomplete=[false,false,false,false];for(const e of entries){const vals=nutrients(e.food,e.qty,e.mult);vals.forEach((v,i)=>{if(v===null)incomplete[i]=true;else out[i]+=v})}return {out,incomplete}}
export function validEntry(e){try{return e&&typeof e.id==='string'&&e.id.length<=200&&validDate(e.date)&&MEALS.includes(e.meal)&&typeof e.unit==='string'&&e.unit.length<=150&&nutrients(e.food,e.qty,e.mult).every(v=>v===null||Number.isFinite(v))}catch{return false}}
// Version 2 adds a private weigh-in collection. Older version 1 backups
// migrate losslessly; old clients reject V2 instead of silently dropping it.
export const KG_PER_LB=0.45359237;
export const weightId=date=>'weight:'+date;
export function validWeight(w){
 return !!w&&validDate(w.date)&&w.id===weightId(w.date)&&finite(w.kg)&&w.kg>0;
}
export function weightValue(kg,unit='lb'){return unit==='kg'?kg:kg/KG_PER_LB}
export function makeWeight(date,value,unit='lb'){
 if(!['lb','kg'].includes(unit)||!Number.isFinite(value)||value<=0)throw Error('Enter a positive weight.');
 const kg=unit==='kg'?value:value*KG_PER_LB;
 const record={id:weightId(date),date,kg};
 if(!validWeight(record))throw Error('Check the date and weight.');
 return record;
}
// Adding a date does not implicitly edit today's record. Replacing an
// existing date or moving an existing entry requires explicit permission.
export function saveWeight(weights,record,{editId=null,replace=false,move=false}={}){
 if(!validWeight(record))throw Error('Check the weigh-in.');
 if(editId&&!weights.some(w=>w.id===editId))throw Error('This weigh-in no longer exists.');
 if(editId&&editId!==record.id&&!move)throw Error('Confirm moving the weigh-in to another date.');
 if(weights.some(w=>w.id===record.id&&w.id!==editId)&&!replace)throw Error('Confirm replacing the existing date.');
 return weights.filter(w=>w.id!==record.id&&w.id!==editId).concat(record);
}
export function weightSeries(weights,unit='lb'){
 return weights.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(w=>({...w,value:weightValue(w.kg,unit)}));
}
export const WEIGHT_RANGES=[['3m','3M'],['6m','6M'],['year','Year'],['all','All time']];
export function weightRangeStart(range,asOf=today()){
 const months={'3m':3,'6m':6,year:12}[range];if(!months||!validDate(asOf))return null;
 const [y,m,d]=asOf.split('-').map(Number),start=new Date(y,m-1-months,1,12);
 const days=new Date(start.getFullYear(),start.getMonth()+1,0,12).getDate();
 start.setDate(Math.min(d,days));return dateKey(start);
}
export function filterWeights(weights,range='all',asOf=today()){
 const start=weightRangeStart(range,asOf);
 return start?weights.filter(w=>w.date>=start&&w.date<=asOf):weights.slice();
}
export function weightHistory(weights,unit='lb',expanded=false){
 const list=weightSeries(weights,unit).reverse();return expanded?list:list.slice(0,3);
}
// Shape-preserving cubic: each segment's two control points remain between
// its measurements, so smoothing cannot invent a higher or lower peak.
export function weightCurve(points){
 if(points.length<2)return [];
 const slopes=points.slice(1).map((p,i)=>(p.y-points[i].y)/(p.x-points[i].x));
 const tangent=points.map((_,i)=>{
  if(i===0)return slopes[0];
  if(i===points.length-1)return slopes.at(-1);
  const a=slopes[i-1],b=slopes[i];
  if(!a||!b||Math.sign(a)!==Math.sign(b))return 0;
  return Math.sign(a)*Math.min(2*Math.abs(a*b)/(Math.abs(a)+Math.abs(b)),3*Math.abs(a),3*Math.abs(b));
 });
 return points.slice(1).map((end,i)=>{
  const start=points[i],dx=(end.x-start.x)/3,lo=Math.min(start.y,end.y),hi=Math.max(start.y,end.y),clamp=y=>Math.max(lo,Math.min(hi,y));
  return {start,c1:{x:start.x+dx,y:clamp(start.y+tangent[i]*dx)},c2:{x:end.x-dx,y:clamp(end.y-tangent[i+1]*dx)},end};
 });
}
export function weightGraph(weights,unit='lb'){
 const series=weightSeries(weights,unit);if(!series.length)return null;
 const stamp=w=>Date.parse(w.date+'T00:00:00Z');
 const start=stamp(series[0]),end=stamp(series.at(-1)),min=Math.min(...series.map(w=>w.value)),max=Math.max(...series.map(w=>w.value));
 const pad=Math.max((max-min)*0.12,Math.max(max,1)*0.01,0.1),lo=Math.max(0,min-pad),hi=max+pad;
 return {series,lo,hi,points:series.map(w=>({x:end===start?0.5:(stamp(w)-start)/(end-start),y:(hi-w.value)/(hi-lo)}))};
}
export function validateState(s){
 if(!s||![1,2].includes(s.version)||!Array.isArray(s.entries)||!Array.isArray(s.favorites)||!Array.isArray(s.custom)||s.entries.length>50000||s.favorites.length>5000||s.custom.length>5000||!s.entries.every(validEntry)||!s.favorites.every(validFood)||!s.custom.every(validFood)||new Set(s.entries.map(e=>e.id)).size!==s.entries.length||new Set(s.favorites.map(f=>f.id)).size!==s.favorites.length||new Set(s.custom.map(f=>f.id)).size!==s.custom.length)throw Error('This is not a valid Food Diary backup. Update Food Diary if needed.');
 const weights=s.version===1&&s.weights===undefined?[]:s.weights;
 if(!Array.isArray(weights)||weights.length>50000||!weights.every(validWeight)||new Set(weights.map(w=>w.id)).size!==weights.length)throw Error('This backup contains invalid weight records.');
 return {version:2,entries:s.entries,favorites:s.favorites,custom:s.custom,weights:weights.map(w=>({id:w.id,date:w.date,kg:w.kg}))};
}
// Export only diary fields. A partially invalid stored record can still be
// saved for repair, but never include sync credentials or unrelated settings.
export function recoveryDiary(raw){
 let data;
 try{data=typeof raw==='string'?JSON.parse(raw):raw}catch{return null}
 if(!data||typeof data!=='object'||Array.isArray(data))return null;
 const out={};
 for(const key of ['version','entries','favorites','custom','weights'])if(Object.hasOwn(data,key))out[key]=data[key];
 return Object.keys(out).length?JSON.parse(JSON.stringify(out,(key,val)=>/^(?:sync|apiKey|pairingCode|code|base|flight|token|accessToken|serverToken)$/i.test(key)?undefined:val)):null;
}
export const blank=()=>({version:2,entries:[],favorites:[],custom:[],weights:[]});
export function normalize(s){return s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim()}
const stem=w=>w.length>4&&w.endsWith('ies')?w.slice(0,-3)+'y':w.length>4&&w.endsWith('oes')?w.slice(0,-2):w.length>3&&w.endsWith('s')&&!w.endsWith('ss')?w.slice(0,-1):w;
const aliases=new Map([
 ['coke zero','coca cola zero sugar'],['coke zero sugar','coca cola zero sugar'],['coke','coca cola'],['diet coke','diet coca cola'],
 ['pb','peanut butter'],['pb and j','peanut butter and jelly'],['mac n cheese','macaroni and cheese'],['mac and cheese','macaroni and cheese'],
 ['icecream','ice cream'],['peanutbutter','peanut butter'],['choc milk','chocolate milk'],['oj','orange juice'],['bbq','barbecue'],
 ['redvines','red vines'],['oreos','oreo'],['cheezit','cheez it'],['cheezits','cheez it'],['drpepper','dr pepper'],['mountaindew','mountain dew']
]);
// Keep qualifiers such as flavor and size when expanding a brand prefix.
const prefixes=new Map([
 ['cokezero','coca cola zero sugar'],['coke zero','coca cola zero sugar'],['coca cola zero','coca cola zero sugar'],
 ['cocacola','coca cola'],['diet coke','diet coca cola'],['redvines','red vines'],
 ['drpepper','dr pepper'],['mtn dew','mountain dew'],['mountaindew','mountain dew'],
 ['cheezits','cheez it'],['cheezit','cheez it'],['kitkat','kit kat'],
 ['oreos','oreo'],['naturevalley','nature valley'],['trader joe s','trader joes'],['reese s','reeses'],
 ['kellogg s','kelloggs'],['hershey s','hersheys'],['coke','coca cola']
]);
// Barcodes may be pasted exactly as printed beneath the bars (spaces or
// hyphens). Normalize only an entirely numeric barcode, never food names.
export function normalizeBarcode(value){
 const raw=String(value??'').trim();
 if(!/^[\d\s-]+$/.test(raw))return '';
 const code=raw.replace(/[\s-]/g,'');
 return /^\d{8,14}$/.test(code)?code:'';
}
export function barcodeLookupTerms(value,source){
 const code=normalizeBarcode(value);
 if(!code||!/[1-9]/.test(code))return [];
 // UPC-A, EAN-13 and zero-padded GTIN-14 refer to the same trade item.
 // Keep a nonzero GTIN-14 packaging digit intact. Do not guess UPC-E from
 // a manually entered 8-digit string (EAN-8 is ambiguous).
 const upc=code.length>=12?code.replace(/^0(?=\d{13}$)/,'').replace(/^0(?=\d{12}$)/,''):code;
 const alternate=upc.length===12?'0'+upc:upc.length===13&&upc[0]==='0'?upc.slice(1):null;
 const preferred=source==='fdc'?upc:code;
 return [...new Set([preferred,code,upc,alternate].filter(Boolean))].slice(0,2);
}
export function canonicalQuery(q){
 const barcode=normalizeBarcode(q);if(barcode)return barcode;
 const n=normalize(q);
 if(aliases.has(n))return aliases.get(n);
 for(const [short,full] of prefixes){
  if(n===short||n.startsWith(short+' ')){
   let suffix=n.slice(short.length);
   if(full.endsWith(' sugar'))suffix=suffix.replace(/^ sugar\b/,'');
   return full+suffix;
  }
 }
 return n;
}
// Optimal string alignment: insertion, omission, substitution or a swapped
// adjacent letter. Small bounds keep short and numeric queries precise.
export function editDistance(a,b,max=2){
 if(a===b)return 0;if(Math.abs(a.length-b.length)>max)return max+1;
 let older=null,prev=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){const cur=[i];let low=i;
  for(let j=1;j<=b.length;j++){let v=Math.min(cur[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
   if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,older[j-2]+1);
   cur.push(v);low=Math.min(low,v);
  }if(low>max)return max+1;older=prev;prev=cur;
 }return Math.min(max+1,prev[b.length]);
}
const bound=w=>w.length>=7?2:w.length>=4?1:0;
const prepareName=name=>{const n=normalize(name),raw=n.split(' '),words=raw.map(stem);return {n,raw,words,nw:words.join(' '),head:normalize(name.split(',')[0]).split(' ').map(stem).join(' ')}};
const prepareQuery=query=>{const terms=query.split(' ').filter(Boolean).map(stem);return {terms,phrase:terms.join(' ')}};
function exactPrepared(info,q){
 const {words,nw,head}=info,{terms,phrase}=q;
 if(!terms.length||terms.some(t=>!words.some(w=>w===t||w.startsWith(t))))return -1;
 let score=terms.reduce((a,t)=>a+(words.includes(t)?20:7),0);
 if(nw===phrase)score+=75;
 if(head===phrase)score+=48;else if(head.startsWith(phrase+' '))score+=12;else if(head===terms.at(-1))score+=24;
 if(nw.startsWith(phrase+' '))score+=15;
 if(nw.includes(phrase))score+=6;
 for(const w of ['flour','chip','candy','tube','powder','dried','dehydrated','babyfood','infant','dessert','extract','imitation','oil','starch','crumb','syrup','cracker','cookie','mix'])if(words.includes(w)&&!terms.includes(w))score-=72;
 if(terms.includes('egg')&&terms.includes('white')&&!terms.some(t=>['omelet','omelette','scrambled','fried','cheese','meat','vegetable'].includes(t))&&words.some(w=>['omelet','omelette','cheese','meat','vegetable','sandwich'].includes(w)))score-=60;
 if(terms.includes('muffin')&&!terms.includes('toaster')&&words.includes('toaster'))score-=35;
 if(terms.includes('pie')&&!terms.some(t=>['filling','crust','shell','mix','spice'].includes(t))&&/\bpie (?:filling|fillings|crust|shell|mix|spice)\b/.test(info.n))score-=100;
 if(words.includes('plain')&&!terms.includes('plain'))score+=8;
 if(words.includes('raw')&&!terms.includes('raw'))score+=3;
 if(words.includes('cooked')&&!terms.includes('cooked'))score+=5;
 return Math.max(1,score-Math.min(20,Math.max(0,words.length-terms.length)*.7));
}
const exactScore=(name,query)=>exactPrepared(prepareName(name),prepareQuery(query));
export function scoreName(name,q){return exactScore(name,canonicalQuery(q))}
function typoMatcher(query){
 const tokens=query.split(' ').filter(Boolean),compact=query.replace(/ /g,''),memo=tokens.map(()=>new Map());
 if(!tokens.length||tokens.length>10||query.length>100||/\d/.test(query))return ()=>null;
 const matchWord=(t,w,i)=>{
  const m=memo[i];if(m.has(w))return m.get(w);
  const ts=stem(t),ws=stem(w),max=bound(t);
  const d=ws===ts?0:ws.startsWith(ts)?0.4:max?Math.min(editDistance(t,w,max),editDistance(ts,ws,max)):99;
  const out=d<=max||d===0.4?d:99;m.set(w,out);return out;
 };
 return name=>{
  const info=typeof name==='string'?prepareName(name):name,n=info.n;if(compact.length>=6&&n.replace(/ /g,'').includes(compact)){
   // Favor a spacing-only match near the start or in the leading food name.
   return {score:120+(n.replace(/ /g,'').startsWith(compact)?25:0)-n.length/100,corrected:query};
  }
  const words=info.raw,used=new Set(),corrected=[];let total=0,prefix=0;
  for(let i=0;i<tokens.length;i++){let best=99,idx=-1;
   for(let j=0;j<words.length;j++){if(used.has(j))continue;const d=matchWord(tokens[i],words[j],i);if(d<best){best=d;idx=j;if(d===0)break}}
   if(idx<0||best>=99)return null;used.add(idx);total+=best;corrected.push(best>=1?words[idx]:tokens[i]);if(best===0.4)prefix++;
  }
  if(total<1||total>Math.max(1,Math.min(3,tokens.length+0.5)))return null;
  const fixed=corrected.join(' '),relevance=exactPrepared(info,prepareQuery(fixed));
  return {score:90-total*25-prefix*10+Math.min(140,Math.max(0,relevance))*.5-Math.max(0,words.length-tokens.length)*.3,corrected:fixed};
 };
}
const foodName=r=>Array.isArray(r)?r[1]:r.name;
const barcodeKey=s=>normalizeBarcode(s).replace(/^0+/,'');
export const foodKey=f=>barcodeKey(f.barcode)?'upc:'+barcodeKey(f.barcode):
 JSON.stringify([normalize(f.name),f.brand,f.basis,f.n,f.portions]);
export function foodHistory(entries){
 const counts=new Map(),foods=new Map();
 for(const {food} of entries){
  counts.set(food.id,(counts.get(food.id)||0)+1);
  foods.set(food.id,food);
 }
 const brands=new Set([...foods.values()].map(f=>normalize(String(f.brand||''))).filter(Boolean));
 return {counts,brands,foods:[...foods.values()].reverse()};
}
const rowIndexes=new WeakMap();
function indexed(rows){let idx=rowIndexes.get(rows);if(!idx){idx=rows.map(r=>[r,prepareName(r[1]),r[2]==='Survey Foods'?2:0]);rowIndexes.set(rows,idx)}return idx}
export function searchLocal(rows,extras,q,limit=60,counts=new Map()){
 let query=canonicalQuery(q);if(!query)return [];
 if(/^\d{8,14}$/.test(query))return matchBranded(extras,query).slice(0,limit);
 const uniqueExtras=[...new Map(extras.slice().reverse().map(f=>[f.id,f])).values()].reverse();
 const records=[...uniqueExtras.map(f=>[f,prepareName(f.name+(f.brand&&!normalize(f.name).includes(normalize(String(f.brand)))?' '+f.brand:'')),5+Math.min(12,3*Math.log2(1+(counts.get(f.id)||0)))]),...indexed(rows)];
 function getExact(q){const prepared=prepareQuery(q),found=[],brand=knownBrandFor(q);for(const [r,info,bonus] of records){
  const score=exactPrepared(info,prepared);
  if(score>=0&&(!brand||productBrand(Array.isArray(r)?{name:r[1]}:r,brand,q)))found.push([score+bonus,r])
 }return found}
 let exact=getExact(query);
 if(!exact.some(([score])=>score>=45)){const suggestion=brandSuggestion(query);if(suggestion!==query){const corrected=getExact(suggestion);if(corrected.length||knownBrandFor(suggestion)){query=suggestion;exact=corrected}}}
 const near=[],fuzzy=typoMatcher(query),brand=knownBrandFor(query);
 // Exact terms remain first; only broaden a short/weak result list.
 if(exact.length<Math.min(15,limit)||!exact.some(([score])=>score>=45)){
  const ids=new Set(exact.map(x=>x[1]));
  if(query.length>=4)for(const [r,info,bonus] of records){if(ids.has(r))continue;const m=fuzzy(info);if(m&&(!brand||productBrand(Array.isArray(r)?{name:r[1]}:r,brand,query)))near.push([m.score+bonus,r])}
 }
 const order=(a,b)=>b[0]-a[0]||foodName(a[1]).localeCompare(foodName(b[1]));
 exact.sort(order);near.sort(order);const seen=new Set(),out=[];
 for(const [_,r] of [...exact,...near]){const f=Array.isArray(r)?foodFromRow(r):r,key=foodKey(f);if(seen.has(key)||seen.has(f.id))continue;seen.add(key);seen.add(f.id);out.push(f);if(out.length>=limit)break}
 return out;
}
// A small spelling vocabulary of common brand search terms, not nutrition
// records. The actual branded products and nutrients always come from USDA/OFF.
const brandTerms=['red vines','cheerios','doritos','cheetos','cheez it','coca cola','pepsi','gatorade','snickers','kit kat','twix','oreo','reeses','skittles','hersheys','lays','pringles','takis','nutella','kraft','heinz','kelloggs','nature valley','clif bar','quest bar','chobani','fage','fairlife','yoplait','silk','oikos','quaker','jimmy dean','trader joes','dr pepper','mountain dew','goldfish','ritz'];
const knownBrandFor=q=>brandTerms.find(b=>q===b||q.startsWith(b+' '));
function productBrand(f,brand,query){
 const name=normalize(f.name),canonical=canonicalQuery(f.name),declared=canonicalQuery(String(f.brand||''));
 const tokenPhrase=(text,phrase)=>(' '+text+' ').includes(' '+phrase+' ');
 // A manufacturer's name isn't the product: e.g. Coca-Cola Company also
 // makes NOS. An explicit product brand or product name is required.
 if(declared===brand)return true;
 const at=(' '+name+' ').indexOf(' '+brand+' ');
 if(at>=0&&/\b(?:with|containing|topped with|flavored with)\b/.test(name.slice(0,at)))return false;
 if(/\b(?:crumb topping|cookie crumb|dry mix)\b/.test(name)&&!/(?:crumb|topping|mix)/.test(query))return false;
 if(tokenPhrase(name,query)||tokenPhrase(canonical,query))return true;
 if(at<0&&!tokenPhrase(canonical,brand))return query===brand&&name.replace(/ /g,'')===brand.replace(/ /g,'');
 if(at>=0&&/^(?:company|corporation|inc|co)\b/.test(name.slice(at+brand.length).trim()))return false;
 const words=name.split(' ').map(stem);
 return query.split(' ').map(stem).every(t=>words.some(w=>w===t||w.startsWith(t)));
}
function brandSuggestion(n){
 if(!n||/\d/.test(n))return n;const words=n.split(' ');let best=null;
 for(const brand of brandTerms){const terms=brand.split(' ');if(words.length<terms.length){if(words.length===1&&n.length>=6&&editDistance(n,brand.replace(/ /g,''),1)<=1&&(!best||best.d>1))best={d:1,q:brand};continue;}
  if(terms.length>1&&words[0].length>=6&&editDistance(words[0],brand.replace(/ /g,''),1)<=1){
   if(!best||best.d>1)best={d:1,q:[brand,...words.slice(1)].join(' ')};
  }
  const part=words.slice(0,terms.length),a=part.join(' '),b=brand;
  if(a===b)return n;
  const max=a.length>=7?2:a.length>=4?1:0;if(!max)continue;
  const d=editDistance(a,b,max);
  // Require a complete/shared token in multi-word phrases, or a similar
  // prefix for a single brand word. Avoid guessing very short brands.
  const compatible=terms.length>1?terms.some((w,i)=>w===part[i]):part[0].length>=5&&part[0][0]===terms[0][0];
  if(d<=max&&compatible&&(!best||d<best.d))best={d,q:[brand,...words.slice(terms.length)].join(' ')};
 }
 return best?.q||n;
}
export function suggestSearch(q,local=[]){
 const barcode=normalizeBarcode(q);if(barcode)return barcode;
 const n=normalize(q),canonical=canonicalQuery(q);
 if(canonical!==n)return canonical;
 // Never autocorrect a correctly spelled known brand to an unrelated food.
 if(brandTerms.some(b=>n===b||n.startsWith(b+' ')))return n;
 if(!n||/\d/.test(n)||local.some(f=>scoreName(f.name,n)>=45))return n;
 const hint=brandSuggestion(n);if(hint!==n)return hint;
 // Data-driven spelling correction from a high-confidence local match.
 const fuzzy=typoMatcher(n),votes=new Map();
 for(const f of local.slice(0,8)){const m=fuzzy(f.name);if(!m||m.corrected===n||m.score<55)continue;votes.set(m.corrected,(votes.get(m.corrected)||0)+1)}
 const rank=[...votes].sort((a,b)=>b[1]-a[1]);return rank.length&&rank[0][1]>=2&&rank[0][1]>(rank[1]?.[1]||0)?rank[0][0]:n;
}
export function fromFdc(r){const ns=new Map();const ordered=(r.foodNutrients??[]).slice().sort((a,b)=>Number(/per 100/i.test(b.derivationDescription||''))-Number(/per 100/i.test(a.derivationDescription||'')));for(const n of ordered)if(Number.isFinite(n.value)&&!ns.has(n.nutrientId))ns.set(n.nutrientId,n.value);const energy=ns.get(1008)??ns.get(2048)??ns.get(2047);if(!finite(energy)||!r.description)return null;const p=r.servingSizeUnit?.toLowerCase()==='g'&&finite(r.servingSize)&&r.servingSize>0?[[r.householdServingFullText?'1 serving ('+clean(r.householdServingFullText).slice(0,130)+')':'1 serving',r.servingSize]]:[];const f={id:'usda:'+r.fdcId,name:r.description,brand:clean(r.brandName||r.brandOwner),source:clean(r.brandOwner||r.brandName)?'USDA · '+clean(r.brandOwner||r.brandName).slice(0,85):'USDA · Branded',barcode:typeof r.gtinUpc==='string'?clean(r.gtinUpc).slice(0,32):undefined,basis:'100g',n:[energy,ns.get(1003)??null,ns.get(1005)??null,ns.get(1004)??null],portions:p,url:'https://fdc.nal.usda.gov/food-details/'+r.fdcId+'/nutrients'};return validFood(f)?f:null}
export function fromOFF(r){const ns=r.nutriments??{},num=v=>v===null||v===undefined||v===''?null:Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;let kcal=num(ns['energy-kcal_100g']);if(kcal===null&&num(ns.energy_100g)!==null)kcal=num(ns.energy_100g)/4.184;if(kcal===null||kcal>900||!r.product_name||!r.code)return null;const weight=num(r.serving_quantity),p=weight&&r.serving_quantity_unit?.toLowerCase()==='g'?[[r.serving_size?'1 serving ('+clean(r.serving_size).slice(0,130)+')':'1 serving',weight]]:[];const f={id:'off:'+r.code,name:clean(r.product_name)+(r.brands?' · '+clean(r.brands).slice(0,120):''),brand:clean(r.brands),source:'Open Food Facts',barcode:String(r.code).slice(0,32),basis:'100g',n:[kcal,num(ns.proteins_100g),num(ns.carbohydrates_100g),num(ns.fat_100g)],portions:p,url:'https://world.openfoodfacts.org/product/'+encodeURIComponent(r.code)};return validFood(f)?f:null}

// Match the name or brand, not unrelated single-term hits from a remote API.
// Prefer USDA entries when both catalogs identify the same UPC; never merge nutrients.
export function matchBranded(foods,q){
 const query=canonicalQuery(q),terms=query.split(' ').filter(Boolean).map(stem);
 if(!terms.length)return [];

 const barcode=/^\d{8,14}$/.test(query),seen=new Set(),fuzzy=typoMatcher(query);
 const fields=f=>[f.name,f.brand||'',f.source].map(normalize);
 const phrase=f=>fields(f).some(n=>(' '+n.split(' ').map(stem).join(' ')+' ').includes(' '+terms.join(' ')+' ')||terms.length>1&&query.replace(/ /g,'').length>=6&&n.replace(/ /g,'')===query.replace(/ /g,''));
 const candidates=foods.filter(validFood).filter(f=>f.basis!=='100g'||f.n[0]<=900);
 const knownBrand=knownBrandFor(query);
 const matchesBrand=f=>!knownBrand||productBrand(f,knownBrand,query);
 const hits=candidates.filter(f=>{
  if(barcode){const key=barcodeKey(query);return !!key&&barcodeKey(f.barcode)===key;}
  const names=fields(f);
  if(!matchesBrand(f))return false;
  const words=[...names,...names.map(canonicalQuery)].join(' ').split(' ').map(stem);
  return terms.every(t=>words.some(w=>w===t||w.startsWith(t)))||phrase(f);
 });
 const near=!barcode&&!hits.length?candidates.filter(matchesBrand).map(f=>[f,Math.max(-1,...fields(f).map(n=>fuzzy(n)?.score??-1))]).filter(x=>x[1]>=0).sort((a,b)=>b[1]-a[1]).map(x=>x[0]):[];
 // Keep products whose brand and description are separate fields even if
 // another record has the full query in one phrase. Deduplicate before
 // ranking so the caller's preferred source remains authoritative.
 const unique=(hits.length?hits:near).filter(f=>{const key=barcodeKey(f.barcode)?'upc:'+barcodeKey(f.barcode):f.id;if(seen.has(key))return false;seen.add(key);return true});
 // Deduplicate in source order before ranking so USDA wins matching UPCs.
 if(barcode||!hits.length)return unique;
 const rank=f=>{
  const name=normalize(f.name);
  if(name===query)return 4;
  if(name.startsWith(query+' '))return 3;
  if((' '+name+' ').includes(' '+query+' '))return 2;
  return phrase(f)?1:0;
 };
 return unique.sort((a,b)=>rank(b)-rank(a));
}

// Each attempt is exact-matched against the full query by the caller.
export async function lookupCatalog(source,q,raw,explicit,lookup,current=()=>true){
 const barcode=normalizeBarcode(q);
 if(barcode){
  let error=null;
  for(const term of barcodeLookupTerms(barcode,source)){
   if(!current())return [];
   try{const found=await lookup(source,term,q);if(found.length)return found;error=null}
   catch(e){error=e;break} // transport/rate failures are not a missing product
  }
  if(error)throw error;
  return [];
 }
 let found=await lookup(source,q,q);if(found.length||!explicit||!current())return found;
 if(!/\d/.test(q)){
  const original=canonicalQuery(raw);
  // A spelling suggestion is not authoritative for unfamiliar brands.
  // Try the original query as a bounded fallback before broadening.
  if(original&&original!==q) return lookup(source,original,original);
  const parts=q.split(' ').filter(w=>w.length>=4).sort((a,b)=>b.length-a.length);
  if(source==='fdc'&&parts.length>1)return lookup(source,parts[0],q);
 }
 return found;
}

export function needsBrandedLookup(local,q){
 const query=canonicalQuery(q);
 if(brandTerms.some(b=>query===b||query.startsWith(b+' ')))return true;
 return !local.some(f=>scoreName(f.name,q)>=45);
}
// Stable ordering within each relevance tier retains USDA catalog ranking.
export function rankResults(foods,query,history){
 const q=canonicalQuery(query);
 if(!q||/^\d{8,14}$/.test(q))return foods;
 const prepared=prepareQuery(q);
 return foods.map(f=>{
  const name=normalize(f.name),brand=normalize(String(f.brand||''));
  const relevance=exactPrepared(prepareName(f.name),prepared);
  const tier=name===q?4:brand===q?3:relevance>=45?2:relevance>=0?1:0;
  const count=history.counts.get(f.id)||0;
  return {f,score:tier*100+Math.min(30,count*4)+(history.brands.has(brand)?2:0)};
 }).sort((a,b)=>b.score-a.score).map(x=>x.f);
}
