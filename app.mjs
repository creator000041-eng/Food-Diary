import {MEALS,LABELS,today,shiftDay,validDate,clean,finite,foodFromRow,validFood,options,nutrients,totals,validateState,blank,searchLocal,fromFdc,fromOFF,matchBranded,needsBrandedLookup,suggestSearch,canonicalQuery,scoreName,DISPLAY_UNITS,validDisplayUnit,portionView,withServingWeight} from './core.mjs?v=9';
const $=sel=>document.querySelector(sel), main=$('#main'),dialog=$('#modal'),body=$('#modal-body'),title=$('#modal-title');
const KEY='food-diary:v1',KEY_API='food-diary:fdc-key',KEY_DISPLAY='food-diary:display-unit';
let displayUnit='serving';try{const saved=localStorage.getItem(KEY_DISPLAY);if(validDisplayUnit(saved))displayUnit=saved}catch{}
const unique=()=>crypto.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
let state=blank(),rows=[],tab='diary',date=today(),meal=MEALS[0],selected=null,editing=null,searchText='',onlineResults=[],searchEpoch=0,saveOK=true,toastTimer=0,requestTimes={fdc:[],off:[]},onlineBusy=false,searchTimer=0,searchStatus='',searchCache=new Map();
const fmt=(n,d=0)=>n===null?'—':new Intl.NumberFormat(undefined,{maximumFractionDigits:d}).format(n), escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function setDisplayUnit(mode){if(!validDisplayUnit(mode))return;displayUnit=mode;try{localStorage.setItem(KEY_DISPLAY,mode)}catch{}}
function displaySelector(id){return '<label class="display-basis" for="'+id+'"><span>Show calories per</span><select id="'+id+'">'+DISPLAY_UNITS.map(([key,label])=>'<option value="'+key+'" '+(key===displayUnit?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'}
function foodDisplay(f){
 const p=portionView(f,displayUnit),n=nutrients(f,p.qty,p.mult)[0];
 const digits=p.label==='g'?2:p.label==='oz'?1:0;
 return {value:fmt(n,digits)+' Cal / '+p.label,detail:p.detail};
}
function warning(msg){const w=$('#storage-warning');w.hidden=false;w.textContent=msg}
try{let raw=localStorage.getItem(KEY);if(raw)state=validateState(JSON.parse(raw))}catch(e){saveOK=false;warning('Stored diary could not be opened. Export any existing data before resetting. New edits are not being saved.')}
function save(){if(!saveOK)return false;try{localStorage.setItem(KEY,JSON.stringify(state));return true}catch(e){warning('This device could not save changes. Export a backup now; your current entries are still visible.');return false}}
function toast(msg){let n=$('#toast');n.textContent=msg;n.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.hidden=true,2800)}
function dayEntries(d=date){return state.entries.filter(e=>e.date===d)}
function labelDate(d){if(d===today())return 'Today';if(d===shiftDay(today(),-1))return 'Yesterday';return new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',weekday:'short'})}
function action(label,fn,cls='secondary'){let b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.onclick=fn;return b}
function entryLabel(e){return (e.unit.startsWith('1 ')?(e.qty===1?e.unit:fmt(e.qty,2)+' × '+e.unit):fmt(e.qty,2)+' '+e.unit)+(e.food.basis==='100g'&&e.unit!=='Grams'?' · '+fmt(e.qty*e.mult,1)+' g':'')}
function itemRow(food,sub,value,fn){let b=document.createElement('button');b.type='button';b.className='food-row';let detail=document.createElement('div'),n=document.createElement('div'),s=document.createElement('div'),v=document.createElement('div');n.className='name';n.textContent=food.name;s.className='amount';s.textContent=sub;v.className='value';v.textContent=value;detail.append(n,s);b.append(detail,v);b.onclick=fn;return b}
function render(){
 document.querySelectorAll('.tabs button').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false')});
 if(tab==='diary')renderDiary();if(tab==='history')renderHistory();if(tab==='foods')renderFoods();
}
const icon=[
 'M2 17h20M5 21h14M6 17a6 6 0 0 1 12 0M12 3v4M3 8l2 2M21 8l-2 2',
 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M19 5l-1.5 1.5M5 19l1.5-1.5M19 19l-1.5-1.5',
 'M21 14A9.3 9.3 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z',
 'M12 8C3 3 1 15 8 21q2 1 4 0 2 1 4 0C23 15 21 3 12 8Zm0 0Q12 3 8 2m5 3q1-3 5-3-1 3-5 3Z'
];
function renderDiary(){
 const entries=dayEntries(),{out,incomplete}=totals(entries);
 main.innerHTML='<div class="datebar"><h2>'+escape(labelDate(date))+'</h2><div class="date-select"><button class="icon-button" id="previous" aria-label="Previous day">‹</button><input class="date-input" id="date" aria-label="Diary date" type="date" value="'+date+'"><button class="icon-button" id="next-day" aria-label="Next day">›</button></div></div>'+
 '<section class="hero" aria-label="Daily nutrition"><p class="kicker">Total logged</p><div class="cal">'+fmt(out[0])+'<span class="unit">Cal</span></div><div class="macros">'+LABELS.slice(1).map((l,i)=>'<div class="macro"><label>'+l+'</label><strong>'+fmt(out[i+1],1)+(incomplete[i+1]?'+':'')+' <span style="font-size:14px;font-weight:500">g</span></strong></div>').join('')+'</div></section>'+
 '<button class="primary wide" id="add-any">+ Add food</button>'+
 '<div class="section-title"><h2>Meals</h2><button class="text-button" id="copy-day">Copy previous day</button></div><div id="meals"></div>';
 if(incomplete.some(Boolean)){const n=document.createElement('p');n.className='result-note';n.textContent='“+” indicates a partial macro total; some food labels did not supply that nutrient.';main.insertBefore(n,$('#add-any'))}
 $('#previous').onclick=()=>{date=shiftDay(date,-1);render()};$('#next-day').onclick=()=>{date=shiftDay(date,1);render()};$('#date').onchange=e=>{if(validDate(e.target.value)){date=e.target.value;render()}};
 $('#add-any').onclick=()=>openSearch(entries.length?entries.at(-1).meal:MEALS[0]);
 $('#copy-day').onclick=()=>{const prev=dayEntries(shiftDay(date,-1));if(!prev.length){toast('No foods logged on the previous day.');return}if(!confirm('Copy '+prev.length+' food entries to '+labelDate(date)+'? Existing entries will be kept.'))return;state.entries.push(...prev.map(e=>({...e,date,id:unique()})));save();render();toast('Previous day copied')};
 MEALS.forEach((m,i)=>{const a=entries.filter(e=>e.meal===m),sum=totals(a).out[0],section=document.createElement('section');section.className='meal';section.innerHTML='<div class="meal-head"><div class="meal-label"><svg class="meal-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+icon[i]+'"/></svg><div><h3>'+m+'</h3><p class="sub">'+(a.length?fmt(sum)+' Cal · '+a.length+' '+(a.length===1?'food':'foods'):'')+'</p></div></div></div>';const add=action('+',()=>openSearch(m),'add-mini');add.setAttribute('aria-label','Add to '+m);section.querySelector('.meal-head').append(add);for(const e of a)section.append(itemRow(e.food,entryLabel(e),fmt(nutrients(e.food,e.qty,e.mult)[0])+' Cal',()=>openFood(e.food,e)));$('#meals').append(section)});
}
function renderHistory(){
 const days=Array.from({length:7},(_,i)=>shiftDay(date,i-6)).map(d=>({d,a:dayEntries(d)}));const active=days.filter(d=>d.a.length);const sums=active.map(d=>totals(d.a));const average=sums.length?sums.reduce((a,b)=>a+b.out[0],0)/sums.length:0;
 main.innerHTML='<div class="section-title"><h2>Last 7 days</h2><span class="pill">'+active.length+'/7 logged</span></div><section class="card"><h3>'+fmt(average)+' Cal</h3><p>Average across days with entries, not unlogged days.</p></section><div class="card" id="history-days"></div><div class="card"><h3>Jump to a date</h3><label class="form-field"><span>Diary date</span><input type="date" id="history-date" value="'+date+'"></label></div>';
 const max=Math.max(1,...days.map(d=>totals(d.a).out[0]));
 for(const {d,a} of days){const kcal=totals(a).out[0],b=document.createElement('button');b.className='hist-row';b.innerHTML='<span>'+escape(labelDate(d))+'</span><span class="hist-bars"><i style="width:'+Math.max(0,kcal/max*100)+'%"></i></span><strong>'+ (a.length?fmt(kcal):'—')+'</strong>';b.onclick=()=>{date=d;tab='diary';render()};$('#history-days').append(b)}
 $('#history-date').onchange=e=>{if(validDate(e.target.value)){date=e.target.value;tab='diary';render()}};
}
function renderFoods(){
 main.innerHTML='<div class="section-title"><h2>Favorites</h2><button class="text-button" id="custom-food">+ Custom food</button></div>'+displaySelector('my-display-unit')+'<div class="meal" id="favorites"></div><div class="section-title"><h2>Custom foods</h2></div><div class="meal" id="custom-list"></div>';
 $('#my-display-unit').onchange=e=>{setDisplayUnit(e.target.value);renderFoods()};
 const last=lastPortions();
 for(const [key,list] of [['favorites',state.favorites],['custom-list',state.custom]]){
  const el=$('#'+key);if(!list.length){let p=document.createElement('p');p.className='empty';p.textContent=key==='favorites'?'Save frequently logged foods to find them quickly.':'Add a food using its nutrition label.';el.append(p)}
  for(const f of list){const d=foodDisplay(f);const row=itemRow(f,f.source+(d.detail?' · '+d.detail:''),d.value,()=>openFood(f,null));el.append(key==='favorites'?quickRow(row,f,last.get(f.id)):row)}
 }$('#custom-food').onclick=()=>openCustom();
}
// Keep a search sheet inside the visible viewport even with the phone
// keyboard open; do not size it from the number of search results.
function syncViewport(){const v=window.visualViewport,style=document.documentElement.style;style.setProperty('--visual-height',Math.round(v?.height??window.innerHeight)+'px');style.setProperty('--visual-top',Math.round(v?.offsetTop??0)+'px')}
let viewportFrame=0;
function scheduleViewport(){if(viewportFrame)return;viewportFrame=requestAnimationFrame(()=>{viewportFrame=0;syncViewport()})}
window.addEventListener('resize',scheduleViewport);
window.visualViewport?.addEventListener('resize',scheduleViewport);
window.visualViewport?.addEventListener('scroll',scheduleViewport);
syncViewport();
function modal(t,search=false){title.textContent=t;dialog.classList.toggle('search-mode',search);if(!dialog.open)dialog.showModal();else if(!search)$('#close-modal').focus({preventScroll:true});dialog.scrollTop=0;syncViewport()}
$('#close-modal').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{resetSearchRequest();selected=null;editing=null});
function storeEntry(item,editing=false){
 if(editing)state.entries=state.entries.map(x=>x.id===item.id?item:x);
 else state.entries.push(item);
 const ok=save();
 if(dialog.open)dialog.close();
 tab='diary';render();
 toast(ok?(editing?'Updated':'Logged to '+item.meal):'Updated in memory; export a backup.');
}
function quickRow(row,f,last){
 const target=dialog.open?meal:(last?.meal??meal);
 const preferred=portionView(f,'serving');
 const [unit,mult]=options(f)[preferred.index];
 const portion=last??{food:f,qty:preferred.qty,unit,mult};
 const calories=nutrients(portion.food,portion.qty,portion.mult)[0];
 const group=document.createElement('div');group.className='quick-row';
 const button=action('＋ '+(dialog.open?'Add':target),()=>{
  button.disabled=true;
  storeEntry({...portion,id:unique(),date,meal:target});
 },'quick-button');
 const total=fmt(calories,calories<10?2:0)+' Cal';
 const label=entryLabel(portion);
 const value=document.createElement('small');
 value.textContent=total;
 button.append(value);
 button.setAttribute('aria-label','Quick add '+f.name+', '+label+', '+total+' to '+target);
 row.querySelector('.amount').textContent=(last?'Last: ':'')+label;
 const rate=row.querySelector('.value');
 rate.className='amount rate';
 row.firstChild.append(rate);
 group.append(row,button);
 return group;
}
function lastPortions(){
 const last=new Map();
 for(const e of state.entries)last.set(e.food.id,e);
 return last;
}
function recent(){const used=new Set();return state.entries.slice().reverse().flatMap(e=>{if(used.has(e.food.id))return [];used.add(e.food.id);return [e.food]}).slice(0,12)}
let matchCache=null,typingTimer=0,paintedQuery=null,paintedSignature=null;
function localMatches(){
 if(!searchText.trim())return [];
 if(matchCache?.q===searchText&&matchCache.rows===rows)return matchCache.results;
 const results=searchLocal(rows,[...state.custom,...state.favorites,...recent()],searchText,55);matchCache={q:searchText,rows,results};return results;
}
function resolvedSearch(){return suggestSearch(searchText.trim(),localMatches())}
function resetSearchRequest(){clearTimeout(searchTimer);clearTimeout(typingTimer);searchEpoch++;onlineBusy=false}
function openSearch(m=meal){resetSearchRequest();meal=m;selected=null;editing=null;searchText='';onlineResults=[];searchStatus='';matchCache=null;renderSearch()}
function renderSearch(){modal('Add food · '+meal,true);paintedQuery=null;paintedSignature=null;
 body.innerHTML='<form id="search-form"><label class="form-field"><input aria-label="Search all foods" autocomplete="off" maxlength="100" enterkeyhint="search" id="query" autocapitalize="none" autocorrect="off" spellcheck="false" type="search" placeholder="Red Vines, banana, barcode…" value="'+escape(searchText)+'"></label><button type="submit" class="primary wide" id="online-search">Search all foods</button></form>'+displaySelector('search-display-unit')+'<div id="search-scroll"><div id="search-note" class="result-note" role="status" aria-live="polite"></div><div id="search-results" class="search-results"></div></div><button class="secondary wide" id="new-custom">+ Create custom food</button>';
 $('#query').oninput=e=>{
  searchText=e.target.value;resetSearchRequest();onlineResults=[];searchStatus='';matchCache=null;
  // Let users finish a keystroke before computing approximate matches.
  const button=$('#online-search'),results=$('#search-results');results.inert=true;results.dataset.pending='true';results.setAttribute('aria-busy','true');button.disabled=searchText.trim().length<2;button.textContent='Search all foods';
  typingTimer=setTimeout(()=>{
   updateSearch();
   const q=resolvedSearch();
   if(rows.length&&q.length>=3&&needsBrandedLookup(localMatches(),q)&&navigator.onLine)searchTimer=setTimeout(()=>searchOnline(false),1250);
  },100);
 };
 $('#search-display-unit').onchange=e=>{setDisplayUnit(e.target.value);updateSearch()};
 $('#search-form').onsubmit=e=>{e.preventDefault();clearTimeout(typingTimer);$('#query').blur();searchOnline(true)};
 $('#new-custom').onclick=()=>{resetSearchRequest();openCustom()};updateSearch();if(!state.entries.length&&!state.favorites.length)$('#query').focus({preventScroll:true});
}
function updateSearch(){
 const result=$('#search-results'),note=$('#search-note'),btn=$('#online-search');if(!result)return;
 const q=searchText.trim();
 btn.disabled=q.length<2||onlineBusy;btn.textContent=onlineBusy?'Searching…':'Search all foods';
 const corrected=q?resolvedSearch():'';
 const correction=corrected&&corrected!==q.toLowerCase().trim()?'Showing likely matches for “'+corrected+'”. ':'';
 const message=!q&&(state.entries.length||state.favorites.length)?'Tap a food to adjust it, or use + Add for the portion shown.':correction+(searchStatus||(q?'Exact matches first, then similar spellings. Search all foods checks online brands.':'Search '+rows.length.toLocaleString()+' offline foods or look up branded products online.'));
 const last=q?null:lastPortions();
 const savedIds=new Set(q?[]:state.favorites.map(f=>f.id));
 const list=q?localMatches():[...new Map([...recent(),...state.favorites.slice(0,12),...state.custom.slice(0,12)].map(f=>[f.id,f])).values()];
 const seen=new Set(list.map(f=>f.id)),products=onlineResults.filter(f=>!seen.has(f.id));
 const scroll=$('#search-scroll'),changedQuery=paintedQuery!==q,signature=JSON.stringify([q,corrected,displayUnit,list.map(f=>f.id),products.map(f=>f.id),(!list.length&&!products.length)?[onlineBusy,searchStatus]:'']);
 result.inert=false;delete result.dataset.pending;result.removeAttribute('aria-busy');
 let anchor=null,offset=0;const oldTop=scroll.scrollTop;
 if(!changedQuery&&oldTop>0){const top=scroll.getBoundingClientRect().top;anchor=[...result.querySelectorAll('[data-food-id]')].find(b=>b.getBoundingClientRect().bottom>top);if(anchor)offset=anchor.getBoundingClientRect().top-top}
 if(note.textContent!==message)note.textContent=message;
 function restoreScroll(){if(changedQuery)scroll.scrollTop=0;else if(anchor){const replacement=[...result.querySelectorAll('[data-food-id]')].find(b=>b.dataset.foodId===anchor.dataset.foodId);if(replacement)scroll.scrollTop+=replacement.getBoundingClientRect().top-scroll.getBoundingClientRect().top-offset;else scroll.scrollTop=oldTop}}
 if(paintedSignature===signature){restoreScroll();return}
 const fragment=document.createDocumentFragment();
 function section(label,foods){
  if(!foods.length)return;
  if(q){const h=document.createElement('h3');h.className='result-note';h.textContent=label;fragment.append(h)}
  for(const f of foods){const d=foodDisplay(f);const row=itemRow(f,f.source+(f.barcode?' · UPC '+f.barcode:'')+(d.detail?' · '+d.detail:''),d.value,()=>{resetSearchRequest();openFood(f,null)});row.dataset.foodId=f.id;fragment.append(!q&&(last.has(f.id)||savedIds.has(f.id))?quickRow(row,f,last.get(f.id)):row)}
 }
 const direct=q?list.filter(f=>scoreName(f.name,corrected)>=0):list,similar=q?list.filter(f=>scoreName(f.name,corrected)<0):[];
 if(q&&products.length&&needsBrandedLookup(list,corrected)){section('Branded products',products);section('Other library matches',direct)}
 else{section(q?'Food library':'Recent and saved',direct);section('Branded products',products)}
 section('Similar spellings',similar);
 if(!list.length&&!products.length&&!onlineBusy){const p=document.createElement('p');p.className='empty';p.textContent=q?(searchStatus?'No matching foods displayed. Try another name or check the package label.':'No offline match. Search all foods to find brands.'):'Type a food name to find it.';fragment.append(p)}
 result.replaceChildren(fragment);paintedQuery=q;paintedSignature=signature;
 restoreScroll();
}
function apiKey(){try{return localStorage.getItem(KEY_API)||'DEMO_KEY'}catch{return 'DEMO_KEY'}}
async function lookup(source,q,matchQuery=q){
 const cacheKey=source+':'+q.toLowerCase();
 if(searchCache.has(cacheKey))return matchBranded(searchCache.get(cacheKey),matchQuery);
 const now=Date.now();requestTimes[source]=requestTimes[source].filter(t=>now-t<60000);
 if(requestTimes[source].length>=6)throw Error('Search limit reached; try in a minute.');
 requestTimes[source].push(now);
 const fields='code,product_name,brands,nutriments,serving_size,serving_quantity,serving_quantity_unit';
 const url=source==='fdc'?'https://api.nal.usda.gov/fdc/v1/foods/search?'+new URLSearchParams({api_key:apiKey(),query:q,dataType:'Branded',pageSize:'50'}):/^\d{8,14}$/.test(q)?'https://world.openfoodfacts.org/api/v2/product/'+q+'.json?fields='+fields:'https://world.openfoodfacts.org/cgi/search.pl?'+new URLSearchParams({search_terms:q,search_simple:'1',action:'process',json:'1',page_size:'40',fields});
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const r=await fetch(url,{signal:controller.signal,cache:'no-store',headers:source==='off'?{'X-User-Agent':'FoodDiaryPersonal/0.2'}:{}});
  if(!r.ok)throw Error(r.status===429?'Rate limit reached.':'Service unavailable ('+r.status+').');
  const d=await r.json(),list=(source==='fdc'?(d.foods||[]).map(fromFdc):(d.products||[d.product].filter(Boolean)).map(fromOFF)).filter(Boolean);
  if(searchCache.size>=100)searchCache.delete(searchCache.keys().next().value);searchCache.set(cacheKey,list);return matchBranded(list,matchQuery);
 }finally{clearTimeout(timeout)}
}
async function searchOnline(all=true){
 clearTimeout(searchTimer);
 const q=resolvedSearch();if(q.length<2||onlineBusy)return;
 if(!navigator.onLine){searchStatus='You are offline. The saved library still works.';updateSearch();return}
 onlineBusy=true;searchStatus='Looking up branded products…';const epoch=++searchEpoch;updateSearch();
 const sources=all?['fdc','off']:['fdc'],results=new Map(),failed=[];
 await Promise.all(sources.map(async source=>{
  try{
   let found=await lookup(source,q);
   if(all&&source==='fdc'&&!found.length&&epoch===searchEpoch&&!/\d/.test(q)){
    // One bounded broader lookup on explicit submit for an unfamiliar
    // misspelled brand. Re-rank against the full query, never against only
    // the broadened term.
    const parts=q.split(' ').filter(w=>w.length>=4).sort((a,b)=>b.length-a.length);
    if(parts.length>1)found=await lookup(source,parts[0],q);
   }
   results.set(source,found)
  }catch(e){failed.push(source)}
  if(epoch!==searchEpoch)return;
  onlineResults=matchBranded([...(results.get('fdc')||[]),...(results.get('off')||[])],q);updateSearch();
 }));
 if(epoch!==searchEpoch)return;
 onlineBusy=false;
 searchStatus=(onlineResults.length?onlineResults.length+' matching branded products. Check the package serving size.':'No matching branded products found.')+(failed.length?' Some online sources were unavailable.':'')+(!all?' Tap Search all foods to also check packaged foods.':'');
 updateSearch();
}
function openFood(f,e=null){
 if(!validFood(f))return;selected=f;editing=e;modal(e?'Edit logged food':'Add to diary');
 let opts=options(f);if(e&&!opts.some(o=>o[0]===e.unit&&o[1]===e.mult))opts.push([e.unit,e.mult]);
 const preferred=portionView(f,displayUnit);
 const defaultOption=e?Math.max(0,opts.findIndex(o=>o[0]===e.unit&&o[1]===e.mult)):preferred.index;
 // Retain the measured amount across unit switches, independent of display rounding.
 let amount=e?.qty??preferred.qty;
 let weight=amount*opts[defaultOption][1];
 body.innerHTML='<div class="card"><h3>'+escape(f.name)+'</h3><p>'+escape(f.source)+(f.barcode?' · UPC '+escape(f.barcode):'')+'</p><p class="small" id="basis-summary"></p></div><form id="portion-form"><label class="form-field"><span>Meal</span><select id="meal">'+MEALS.map(x=>'<option '+(x===(e?.meal??meal)?'selected':'')+'>'+x+'</option>').join('')+'</select></label><div class="two"><label class="form-field"><span>Amount</span><input required type="number" id="qty" step="any" min="0.001" max="100000" inputmode="decimal" value="'+(e?.qty??preferred.qty)+'"></label><label class="form-field"><span>Unit</span><select id="unit">'+opts.map(([n,w],i)=>'<option value="'+i+'" '+(i===defaultOption?'selected':'')+'>'+escape(n==='Ounces'?'Ounces (weight)':n)+(f.basis==='100g'&&i>1?' ('+fmt(w,1)+' g)':'')+'</option>').join('')+'</select></label></div><div id="amount-options" role="group" aria-label="Set amount"></div><div class="mini-total" id="preview-nutrition" aria-live="polite"></div><div class="actions"><button class="primary" type="submit">'+(e?'Save changes':'Log food')+'</button><button type="button" id="favorite" class="secondary"></button></div></form><p class="result-note" id="food-details"></p>';
 if(f.url&&/^https:\/\/(fdc\.nal\.usda\.gov|world\.openfoodfacts\.org)\//.test(f.url)){let l=document.createElement('a');l.href=f.url;l.target='_blank';l.rel='noopener noreferrer';l.textContent='View source food record';l.className='source-link';body.append(l)}
 const fav=$('#favorite');function favLabel(){fav.textContent=state.favorites.some(x=>x.id===f.id)?'★ Saved':'☆ Favorite'}
 function preview(){let q=amount,[name,mult]=opts[Number($('#unit').value)];try{const n=nutrients(f,q,mult);const single=nutrients(f,1,mult)[0],unitLabel=name==='Grams'?'gram':name==='Ounces'?'oz':name==='Serving'?'serving':name;$('#basis-summary').textContent=fmt(single,name==='Grams'?2:name==='Ounces'?1:0)+' Cal per '+unitLabel;$('#preview-nutrition').innerHTML='<strong>'+fmt(n[0],n[0]>0&&n[0]<10?2:0)+'</strong> Cal<div class="preview-macros">'+n.slice(1).map((v,i)=>LABELS[i+1]+': '+(v===null?'unknown':fmt(v,1)+' g')).join(' · ')+'</div>';$('#food-details').textContent=f.basis==='100g'?fmt(q*mult,1)+' g total. Values are estimates; compare with the label if needed.':'Nutrition values use the serving size you entered.'}catch{$('#food-details').textContent='';$('#basis-summary').textContent='';$('#preview-nutrition').textContent='Enter a valid positive amount.'}}
 const input=$('#qty'),unitSelect=$('#unit');
 const current=()=>opts[Number(unitSelect.value)];
 function updateAmount(){
  amount=input.valueAsNumber;
  weight=amount*current()[1];
  preview();
 }
 function presets(){
  const grams=current()[0]==='Grams';
  const amounts=grams?[25,50,100,150,200]:[0.5,1,1.5,2,3];
  $('#amount-options').replaceChildren(...amounts.map(n=>action(n+(grams?' g':''),()=>{
   input.value=n;input.blur();updateAmount();
  },'amount-option')));
 }
 input.oninput=updateAmount;
 input.onfocus=()=>input.select();
 unitSelect.onchange=()=>{
  amount=weight>0?weight/current()[1]:1;
  if(!(weight>0))weight=amount*current()[1];
  input.value=Number(amount.toPrecision(7));
  presets();preview();
 };
 presets();preview();favLabel();
 fav.onclick=()=>{if(state.favorites.some(x=>x.id===f.id)){state.favorites=state.favorites.filter(x=>x.id!==f.id)}else state.favorites.unshift(f);save();favLabel()};
 $('#portion-form').onsubmit=ev=>{ev.preventDefault();const qty=amount,[unit,mult]=opts[Number($('#unit').value)];try{nutrients(f,qty,mult)}catch(err){toast(err.message);return}const item={id:e?.id??unique(),date:e?.date??date,meal:$('#meal').value,food:f,qty,mult,unit};storeEntry(item,!!e)};
 if(e){let remove=action('Remove entry',()=>{if(!confirm('Remove this food from the diary?'))return;state.entries=state.entries.filter(x=>x.id!==e.id);save();dialog.close();tab='diary';render();toast('Entry removed')},'danger wide');remove.style.marginTop='15px';body.append(remove)}
 else body.append(action('Back to food search',()=>renderSearch(),'text-button wide'));
}
function openCustom(){
 modal('Create custom food');body.innerHTML='<p class="result-note">Copy the nutrition from the package label. Leave unknown macros blank. Choose whether the label is per serving or per 100 grams.</p><form id="custom-form"><label class="form-field"><span>Food name</span><input id="custom-name" required maxlength="150" placeholder="Your food or recipe"></label><label class="form-field"><span>Nutrition basis</span><select id="basis"><option value="serving">Per serving</option><option value="100g">Per 100 g</option></select></label><label class="form-field"><span>Serving weight (g, optional)</span><input id="serving-grams" type="number" min="0.001" max="100000" step="any" inputmode="decimal" placeholder="From the package label"></label><div class="two"><label class="form-field"><span>Calories (Cal)</span><input id="n0" required type="number" min="0" max="100000" step="any" inputmode="decimal"></label><label class="form-field"><span>Protein (g)</span><input id="n1" type="number" min="0" max="100000" step="any" inputmode="decimal"></label><label class="form-field"><span>Carbs (g)</span><input id="n2" type="number" min="0" max="100000" step="any" inputmode="decimal"></label><label class="form-field"><span>Fat (g)</span><input id="n3" type="number" min="0" max="100000" step="any" inputmode="decimal"></label></div><button class="primary wide" type="submit">Save custom food</button></form>';
 $('#custom-form').onsubmit=e=>{e.preventDefault();let food={id:'custom:'+unique(),name:clean($('#custom-name').value),source:'Custom food',basis:$('#basis').value,n:LABELS.map((_,i)=>$('#n'+i).value===''?null:Number($('#n'+i).value)),portions:[]};if(!validFood(food)){toast('Check name and nutrition values.');return}if($('#serving-grams').value!==''){try{food=withServingWeight(food,Number($('#serving-grams').value))}catch(err){toast(err.message);return}}state.custom.unshift(food);save();openFood(food)};
 body.append(action('Back to food search',()=>renderSearch(),'text-button wide'));
}
function backup(){const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Food-Diary-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}
function settings(){
 modal('Settings');body.innerHTML='<div class="card"><h3>Private by design</h3><p>Diary entries, custom foods and favorites live in this browser. They never upload to a diary server. Online food lookups send only your search text to food databases. A lookup starts when you submit, or when no close local match is found after a short pause. Clearing site data can erase your diary; export backups.</p></div><div class="card"><h3>USDA branded search</h3><p>Offline search needs no key. Online branded search can use a free <a href="https://fdc.nal.usda.gov/api-guide/" target="_blank" rel="noopener">USDA API key</a> or the limited demo key. The key is saved on this device, not in backups or source code.</p><label class="form-field"><span>Personal key (optional)</span><input id="api-key" type="password" autocomplete="off" value="'+escape(apiKey()==='DEMO_KEY'?'':apiKey())+'"></label><button class="secondary wide" id="key-save">Save key locally</button></div><div class="card"><h3>Backup and restore</h3><p>Save an offline JSON backup or transfer it to another device. Restoring replaces the current diary only after confirmation.</p><div class="actions" style="margin-top:12px"><button class="secondary" id="export">Export JSON</button><button class="secondary" id="restore">Restore JSON</button></div><input type="file" accept=".json,application/json" id="import" hidden></div><div class="card"><h3>Install on iPhone</h3><p>Open the page in Safari, choose Share → Add to Home Screen → Open as Web App. Cached data is available offline after the first load on supported browsers.</p></div><div class="card"><h3>Data sources</h3><p><a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener">USDA FoodData Central</a> (CC0; SR Legacy 2018, Survey Foods 2021–23, Foundation Foods Oct 2026); <a href="https://world.openfoodfacts.org/" target="_blank" rel="noopener">Open Food Facts</a> (ODbL). Nutrition is approximate; verify packaged food on the label.</p></div>';
 $('#key-save').onclick=()=>{try{const k=$('#api-key').value.trim();if(k)localStorage.setItem(KEY_API,k);else localStorage.removeItem(KEY_API);toast('Key saved on this device')}catch{toast('This browser could not store the key.')}};
 $('#export').onclick=backup;$('#restore').onclick=()=>$('#import').click();$('#import').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.size>25e6)throw Error('Backup is too large.');const s=validateState(JSON.parse(await f.text()));if(confirm('Replace your current diary with '+s.entries.length+' entries from this backup? Export your current diary first if needed.')){state=s;saveOK=true;const ok=save();if(ok)$('#storage-warning').hidden=true;render();toast(ok?'Backup restored':'Backup opened in memory; export it again.')}}catch(err){toast(err.message||'Could not restore backup.')}finally{e.target.value=''}};
}
$('#settings-button').onclick=settings;document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render()});
render();
fetch('./foods.json').then(r=>{if(!r.ok)throw Error('Dataset unavailable');return r.json()}).then(d=>{if(!Array.isArray(d)||d.length<10000)throw Error('Incomplete dataset');rows=d;$('#data-status').textContent=rows.length.toLocaleString()+' USDA foods';if(dialog.open&&$('#search-results'))updateSearch()}).catch(()=>{$('#data-status').textContent='Offline library not loaded';warning('The USDA library could not load. Your existing diary and custom foods still work. Reload when online.')});
if('serviceWorker' in navigator&&(window.isSecureContext))navigator.serviceWorker.register('./sw.js').catch(()=>{});
