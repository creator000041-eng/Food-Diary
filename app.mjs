import {exchange,endpoint,credentials,newCode} from './sync.mjs?v=51';
import {calendarDays,calendarJump,wheelDate,swipeIntent,swipeCommit,restoreTab,MEALS,LABELS,today,shiftDay,validDate,clean,finite,foodFromRow,validFood,options,estimateCup,isCup,isSlice,sliceable,nutrients,totals,validateState,recoveryDiary,blank,rankResults,foodKey,foodHistory,searchLocal,fromFdc,fromOFF,matchBranded,normalizeBarcode,lookupCatalog,needsBrandedLookup,suggestSearch,canonicalQuery,scoreName,DISPLAY_UNITS,validDisplayUnit,portionView,withServingWeight,weightValue,makeWeight,weightSeries,weightGraph,saveWeight,WEIGHT_RANGES,filterWeights,weightHistory,weightCurve} from './core.mjs?v=51';
const $=sel=>document.querySelector(sel), main=$('#main'),dialog=$('#modal'),body=$('#modal-body'),title=$('#modal-title'),calendarDialog=$('#calendar-dialog');
const modalOpen=()=>dialog.open||calendarDialog.open;
const KEY='food-diary:v1',KEY_API='food-diary:fdc-key',KEY_DISPLAY='food-diary:display-unit',KEY_WEIGHT_UNIT='food-diary:weight-unit',KEY_WEIGHT_RANGE='food-diary:weight-range';
let weightRange='3m',showAllWeights=false;try{const saved=localStorage.getItem(KEY_WEIGHT_RANGE);if(WEIGHT_RANGES.some(([key])=>key===saved))weightRange=saved}catch{}
let weightUnit='lb';try{if(localStorage.getItem(KEY_WEIGHT_UNIT)==='kg')weightUnit='kg'}catch{}
let displayUnit='serving';try{const saved=localStorage.getItem(KEY_DISPLAY);if(validDisplayUnit(saved))displayUnit=saved}catch{}
const unique=()=>crypto.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const KEY_TAB='food-diary:active-tab',KEY_RECOVERY='food-diary:before-restore',KEY_RAW_RECOVERY='food-diary:before-restore-unreadable',KEY_LAST_EXPORT='food-diary:last-export';
function savedTab(){let current,last;try{current=sessionStorage.getItem(KEY_TAB)}catch{}try{last=localStorage.getItem(KEY_TAB)}catch{}return restoreTab(current,last)}
let rememberedTab=null;
function rememberTab(value){if(rememberedTab===value)return;rememberedTab=value;try{sessionStorage.setItem(KEY_TAB,value)}catch{}try{localStorage.setItem(KEY_TAB,value)}catch{}}
let state=blank(),rows=[],tab=savedTab(),date=today(),selected=null,editing=null,searchText='',onlineResults=[],searchEpoch=0,saveOK=true,toastTimer=0,requestTimes={fdc:[],off:[]},onlineBusy=false,searchTimer=0,searchStatus='',searchCache=new Map();
const fmt=(n,d=0)=>n===null?'—':new Intl.NumberFormat(undefined,{maximumFractionDigits:d}).format(n), escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function setDisplayUnit(mode){if(!validDisplayUnit(mode))return;displayUnit=mode;try{localStorage.setItem(KEY_DISPLAY,mode)}catch{}}
function displaySelector(id){return '<label class="display-basis" for="'+id+'"><span>Cal per</span><select id="'+id+'">'+DISPLAY_UNITS.map(([key,label])=>'<option value="'+key+'" '+(key===displayUnit?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'}
function foodDisplay(f){
 const p=portionView(f,displayUnit),n=nutrients(f,p.qty,p.mult)[0];
 const digits=p.label==='g'?2:p.label==='oz'?1:0;
 return {value:fmt(n,digits)+' Cal / '+p.label,detail:p.detail,fallback:p.fallback,calories:fmt(n,digits)+' Cal'};
}
let diaryWarning='',catalogWarning='';
// The main page is inert behind a native dialog. Keep the same alert in
// the frontmost layer, including an independently opened date picker.
function placeWarning(){
 const notice=$('#storage-warning');
 const anchor=calendarDialog.open?$('#calendar-dialog .wheel-header'):dialog.open?$('#modal .modal-top'):$('.shell header');
 if(notice.previousElementSibling!==anchor)anchor.after(notice);
}
function updateWarning(){
 const notice=$('#storage-warning'),message=diaryWarning||catalogWarning;
 placeWarning();
 notice.hidden=!message;
 if(notice.textContent!==message)notice.textContent=message;
}
function warning(msg,kind='diary'){
 if(kind==='catalog')catalogWarning=msg;else diaryWarning=msg;
 updateWarning();
}
function clearWarning(){diaryWarning='';updateWarning()}
dialog.addEventListener('close',placeWarning);
calendarDialog.addEventListener('close',placeWarning);
let link=null,stored=null,controller=null,syncTimer,statusText='Waiting to sync';
function syncIndicator(mode=''){
 const button=$('#settings-button');
 button.dataset.sync=mode;
 button.setAttribute('aria-label','Settings'+(mode==='pending'?', sync pending':mode==='error'?', sync needs attention':''));
}
function status(message){
 if(message.startsWith('Synced at'))syncIndicator();
 else if(message==='Waiting to sync'||message==='Syncing…'){
  if(link?.pending)syncIndicator('pending');
 }else if(link)syncIndicator('error');
 statusText=message;
 const label=$('#sync-status');
 if(label)label.textContent=message;
}
function persist(diary,config){
 const checked=validateState(diary);
 const raw=JSON.stringify(config?{...checked,sync:config}:checked);
 if(localStorage.getItem(KEY)!==stored)throw Error('Diary changed in another tab. Reload first.');
 try{localStorage.setItem(KEY,raw)}catch(err){
  if(err.name!=='QuotaExceededError')throw err;
  localStorage.removeItem(productKey);localStorage.setItem(KEY,raw);
 }
 stored=raw;
}
function scheduleSync(){
 clearTimeout(syncTimer);
 if(link)syncTimer=setTimeout(()=>syncDiary(),1000);
}
async function syncDiary(manual=false){
 if(!link||!saveOK||controller||(!manual&&(document.hidden||modalOpen()||document.querySelector('.diary-card.dragging'))))return;
 if(!navigator.onLine){status('Offline · saved locally');return}
 let config=link,snapshot=stored;
 try{if(localStorage.getItem(KEY)!==stored){status('Diary changed in another tab. Reload first.');return}
 if(!snapshot||JSON.stringify(state)!==JSON.stringify(validateState(JSON.parse(snapshot)))){
  status('Save or export local changes before syncing.');return;
 }}catch{status('Could not verify local storage. Export a backup before syncing.');return}
 const active=()=>config===link&&snapshot===stored&&localStorage.getItem(KEY)===snapshot&&
  (manual?!!$('#sync-status'):!modalOpen())&&!controller.signal.aborted;
 controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),20000);
 status('Syncing…');
 try{
  const result=await exchange(config,JSON.parse(JSON.stringify(state)),active,controller.signal,conflicts=>{
   if(!manual)return;
   const names=conflicts.slice(0,3).join(', ');
   const pick=prompt('Conflicting edits ('+conflicts.length+'): '+names+'. Type local or cloud to choose which version to keep for all conflicts. Cancel to leave both copies untouched.');
   return ['local','cloud'].includes(pick)?pick:null;
  },staged=>{
   if(!active())return false;
   const changed=JSON.stringify(state)!==JSON.stringify(staged.diary);
   // Commit a recoverable local snapshot before the server can accept PUT.
   persist(staged.diary,staged.config);
   state=staged.diary;link=config=staged.config;snapshot=stored;
   syncIndicator('pending');
   if(changed){matchCache=null;render()}
   return true;
  });
  if(!result||!active()){if(link)status('Waiting to sync');return}
  const changed=JSON.stringify(state)!==JSON.stringify(result.diary);
  if(changed||config!==result.config||config.pending){
   if(config.pending)result.config={...result.config,pending:false};
   persist(result.diary,result.config);
   state=result.diary;link=result.config;
   if(changed){matchCache=null;render()}
  }
  status('Synced at '+new Date().toLocaleTimeString());
 }catch(err){
  if(config===link)status(err.name==='Error'?err.message:'Sync paused. Check connection and device storage.');
 }finally{
  clearTimeout(timer);controller=null;
  if(link&&link!==config&&link.pending)scheduleSync();
 }
}
function syncSettings(){
 const panel=document.createElement('section');
 panel.className='card';
 panel.innerHTML='<h3>Device sync</h3>';
 body.prepend(panel);
 if(link){
  const label=document.createElement('p');label.id='sync-status';label.role='status';
  label.textContent=statusText;
  const buttons=document.createElement('div');buttons.className='actions';
  buttons.append(action('Sync now',()=>syncDiary(true)),action('Disconnect',()=>{
   if(!confirm('Stop syncing here? Your local diary and encrypted cloud copy will remain.'))return;
   try{persist(state,null)}catch{status('Could not disconnect. Reload and try again.');return}
   link=null;syncIndicator();controller?.abort();settings();
  }));
  panel.append(label,buttons);
  return;
 }
 panel.innerHTML+='<p>Off · saved on this device</p><details class="source-info"><summary>Set up encrypted sync</summary><p>Connect both devices to your own <a href="https://github.com/creator000041-eng/Food-Diary/blob/main/cloud/README.md" target="_blank" rel="noopener noreferrer">free Cloudflare Worker</a>. Sync combines entries, favorites, custom foods and weight logs. Edits and deletions sync too. Back up both devices first. Keep your pairing code private.</p><details><summary>First device setup</summary><button type="button" id="generate" class="secondary wide">Generate pairing code</button><div id="pair-info" hidden><p>Save the pairing code below in a password manager. Enter only the server token as ACCESS_TOKEN in Cloudflare.</p><label class="form-field"><span>Server token</span><input readonly id="server-token"></label><a href="https://deploy.workers.cloudflare.com/?url=https://github.com/creator000041-eng/Food-Diary" target="_blank" rel="noopener noreferrer">Deploy to Cloudflare</a></div></details><label class="form-field"><span>Worker URL</span><input type="url" id="sync-url" placeholder="https://…workers.dev" autocomplete="off"></label><label class="form-field"><span>Pairing code</span><input id="sync-code" type="password" autocomplete="off"></label><button class="primary wide" id="connect">Enable encrypted sync</button><p role="alert" id="sync-error"></p></details>';
 $('#generate').onclick=async()=>{
  const field=$('#sync-code');
  if(field.value&&!confirm('Replace the code in this form? This will not unlock an existing diary.'))return;
  const code=newCode();
  field.type='text';field.value=code;
  $('#server-token').value=(await credentials(code)).token;
  $('#pair-info').hidden=false;
  $('#generate').hidden=true;
  field.readOnly=true;
 };
 $('#connect').onclick=async()=>{
  const code=$('#sync-code').value.trim(),error=$('#sync-error');
  try{
   const url=endpoint($('#sync-url').value);
   if(!saveOK)throw Error('Restore your local diary first.');
   await credentials(code);
   if(!panel.isConnected||!confirm('Merge this diary with the encrypted cloud copy and automatically sync future changes?'))return;
   const config={url,code};
   persist(state,config);link=config;settings();syncDiary(true);
  }catch(e){error.textContent=e.name==='Error'?e.message:'Check the Worker URL and available device storage.'}
 };
}

try{
 stored=localStorage.getItem(KEY);
 if(stored){
  const raw=JSON.parse(stored);
  state=validateState(raw);
  link=raw.sync??null;
  if(link?.pending)syncIndicator('pending');
 }
}catch(e){saveOK=false;warning('Stored diary could not be opened. Export any existing data before resetting. New edits are not being saved.')}
function save(){if(!saveOK)return false;try{
 const next=link?{...link,pending:true}:null;
 persist(state,next);link=next;
 if(link)status('Waiting to sync');
 scheduleSync();return true}catch(e){warning('This device could not save changes. Export a backup now; your current entries are still visible.');return false}}
function toast(msg){let n=$('#toast');(dialog.open?dialog:document.body).append(n);n.textContent=msg;n.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.hidden=true,2800)}
// Follow the local day only while the user is on Today. A deliberate
// historical selection and an in-progress editor never change at midnight.
const KEY_DIARY_DAY='food-diary:active-day';
let followToday=true,seenToday=today();
// Session-only: a new browsing session starts today, while refresh on an
// explicitly chosen date keeps the target. A literal Today marker survives
// midnight without persisting yesterday as an accidental historical choice.
try{
 const saved=sessionStorage.getItem(KEY_DIARY_DAY);
 if(validDate(saved)){date=saved;followToday=false}
}catch{}
function selectDiaryDate(d){
 if(!validDate(d))return;
 date=d;followToday=d===today();
 try{sessionStorage.setItem(KEY_DIARY_DAY,followToday?'today':d)}catch{}
}
function refreshDiaryDay(){
 const now=today();
 if(now===seenToday||document.hidden||modalOpen()||document.querySelector('.diary-card.dragging'))return false;
 seenToday=now;
 if(followToday)date=now;
 render();
 return true;
}
function dayEntries(d=date){return state.entries.filter(e=>e.date===d)}
function labelDate(d){if(d===today())return 'Today';if(d===shiftDay(today(),-1))return 'Yesterday';return new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',weekday:'short'})}
function action(label,fn,cls='secondary'){let b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.onclick=fn;return b}
function entryLabel(e){
 // Catalog portions already contain a count: e.g. 12 fl oz, 1.0 Banana
 // Peeled, or 1/2 breast. Show one such portion without a second count;
 // for multiple/fractional portions make the multiplication explicit.
 const quantity=fmt(e.qty,3);
 const counted=/^[\d¼½¾⅓⅔⅛⅜⅝⅞]/.test(e.unit.trim());
 const label=isCup(e.unit)?quantity+' cup'+(e.qty===1?'':'s')+e.unit.slice(5):
  counted?(e.qty===1?e.unit:quantity+' × '+e.unit):quantity+' '+e.unit;
 return label+(e.food.basis==='100g'&&e.unit!=='Grams'?' · '+fmt(e.qty*e.mult,1)+' g':'');
}
function itemRow(food,sub,value,fn){let b=document.createElement('button');b.type='button';b.className='food-row';let detail=document.createElement('div'),n=document.createElement('div'),s=document.createElement('div'),v=document.createElement('div');n.className='name';n.textContent=food.name;s.className='amount';s.textContent=sub;v.className='value';v.textContent=value;detail.append(n,s);b.append(detail,v);b.onclick=fn;return b}
function render(){
 rememberTab(tab);
 document.querySelectorAll('.tabs [data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false')});
 if(tab==='diary')renderDiary();if(tab==='history')renderHistory();if(tab==='foods')renderFoods();
}
// Version 1 backups require a legacy meal value even for ungrouped entries.
const legacyMeal=MEALS[0];
function removeCard(entry){
 const index=state.entries.findIndex(x=>x.id===entry.id);
 if(index<0)return;
 entry=state.entries[index];
 state.entries.splice(index,1);
 if(!save()){
  state.entries.splice(index,0,entry);
  render();toast('Could not delete entry');return;
 }
 render();
 toast('Entry deleted');
 const notice=$('#toast');
 const undo=action('Undo',()=>{
  if(undo.disabled)return;
  undo.disabled=true;
  // Another sync may already have restored this ID. Never overwrite its
  // newer portion or remove it as a side effect of a rejected duplicate.
  if(state.entries.some(x=>x.id===entry.id)){render();toast('Entry already restored');return}
  const before=state.entries;
  const at=Math.min(index,before.length);
  state.entries=[...before.slice(0,at),entry,...before.slice(at)];
  if(!save()){
   state.entries=before;
   render();toast('Could not restore yet');
   undo.disabled=false;notice.append(undo);
   clearTimeout(toastTimer);toastTimer=setTimeout(()=>notice.hidden=true,7000);
   return;
  }
  render();toast('Entry restored');
 },'undo');
 // A browser may suppress the synthetic click immediately after a swipe.
 undo.ontouchend=ev=>{
  const point=ev.changedTouches[0];
  if(!ev.touches.length&&document.elementFromPoint(point.clientX,point.clientY)===undo){
   ev.preventDefault();
   undo.click();
  }
 };
 notice.append(undo);
 clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>notice.hidden=true,7000);
 return true;
}

function diaryCard(entry){
 const card=document.createElement('div');
 card.className='diary-card';
 const row=itemRow(entry.food,entryLabel(entry),fmt(nutrients(entry.food,entry.qty,entry.mult)[0])+' Cal',()=>openFood(entry.food,entry));
 const remove=document.createElement('span');
 remove.className='swipe-delete';remove.textContent='Delete';remove.setAttribute('aria-hidden','true');
 card.append(remove,row);
 let start=null,dragged=false,settling;
 const reduced=()=>!row.animate||matchMedia('(prefers-reduced-motion: reduce)').matches;
 function reset(){
  if(!start)return;
  start=null;
  card.classList.remove('ready');
  const from=row.style.transform;
  row.style.removeProperty('transform');
  if(!from||reduced()){card.classList.remove('dragging');return}
  settling=row.animate([{transform:from},{transform:'translateX(0)'}],
   {duration:185,easing:'cubic-bezier(.18,.8,.25,1)'});
  settling.onfinish=()=>card.classList.remove('dragging');
 }
 function begin(id,kind,x,y,time){
  settling?.cancel();
  card.classList.remove('dragging','ready');
  row.style.removeProperty('transform');
  dragged=false;
  start={id,kind,x,y,width:card.clientWidth,peak:0,samples:[[time,0]]};
 }
 function motion(x,time){
  const dx=start.x-x,{samples,width}=start;
  // Only recent horizontal travel counts as a flick. A pause clears momentum.
  samples.push([time,dx]);
  while(samples.length>1&&time-samples[0][0]>90)samples.shift();
  const [first,position]=samples[0];
  const speed=(dx-position)/Math.max(16,time-first);
  start.peak=Math.max(start.peak,dx);
  return {dx,speed,commit:swipeCommit(dx,start.peak,width,speed)};
 }
 function move(x,y,time,touchEvent=null){
  if(!dragged){
   const intent=swipeIntent(start.x-x,y-start.y);
   if(intent==='pending')return;
   if(intent==='native'){reset();return}
   // iOS can give a vertical pan to the browser if only Pointer Events
   // are used. Claim this touch before its default scroll starts.
   if(touchEvent&&!touchEvent.cancelable){reset();return}
   dragged=true;
   card.classList.add('dragging');
  }
  if(touchEvent){
   if(!touchEvent.cancelable){reset();return}
   touchEvent.preventDefault();
  }
  const {dx,commit}=motion(x,time);
  row.style.transform='translateX(-'+Math.max(0,dx)+'px)';
  card.classList.toggle('ready',commit);
 }
 function finish(x,time){
  const {dx,speed,commit}=motion(x,time);
  if(!dragged||!commit||card.isConnected===false||!card.parentNode){reset();return}
  const {width}=start;
  start=null;
  const height=card.offsetHeight;
  const index=Array.from(card.parentNode.querySelectorAll('.diary-card:not(.departing)')).indexOf(card);
  // Save immediately, then animate a non-interactive placeholder in the new list.
  if(!removeCard(entry)||reduced())return;
  const log=$('#food-log');
  card.inert=true;
  card.classList.add('ready');
  card.classList.add('departing');
  log.insertBefore(card,log.children[index]??null);
  const duration=Math.max(95,Math.min(175,(width-dx)/Math.max(1.2,speed)));
  row.animate([{transform:'translateX(-'+dx+'px)'},{transform:'translateX(-100%)'}],
   {duration,easing:'cubic-bezier(.25,.5,.65,1)',fill:'forwards'});
  const collapse=card.animate([{height:height+'px',opacity:1,marginBottom:'0px'},
   {height:'0px',opacity:0,marginBottom:'-8px'}],
   {delay:duration*.45,duration:155,easing:'ease-out',fill:'forwards'});
  collapse.onfinish=()=>card.remove();
 };
 // Touch Events are used only for fingers, so preventDefault can keep the
 // gesture locked on Safari without disabling ordinary vertical scrolling.
 row.addEventListener('touchstart',ev=>{
  if(ev.touches.length!==1){reset();return}
  const p=ev.changedTouches[0];
  begin(p.identifier,'touch',p.clientX,p.clientY,ev.timeStamp);
 },{passive:true});
 row.addEventListener('touchmove',ev=>{
  if(start?.kind!=='touch')return;
  if(ev.touches.length!==1){reset();return}
  const p=Array.from(ev.touches).find(p=>p.identifier===start.id);
  if(p)move(p.clientX,p.clientY,ev.timeStamp,ev);
 },{passive:false});
 row.addEventListener('touchend',ev=>{
  if(start?.kind!=='touch')return;
  const p=Array.from(ev.changedTouches).find(p=>p.identifier===start.id);
  if(!p)return;
  if(dragged&&ev.cancelable)ev.preventDefault();
  if(ev.touches.length){reset();return}
  finish(p.clientX,ev.timeStamp);
 },{passive:false});
 row.addEventListener('touchcancel',()=>{if(start?.kind==='touch')reset()},{passive:true});
 row.onpointerdown=ev=>{
  if(ev.pointerType==='touch'||!ev.isPrimary||ev.button!==0)return;
  begin(ev.pointerId,'pointer',ev.clientX,ev.clientY,ev.timeStamp);
  row.setPointerCapture(ev.pointerId);
 };
 row.onpointermove=ev=>{if(start?.kind==='pointer'&&ev.pointerId===start.id)move(ev.clientX,ev.clientY,ev.timeStamp)};
 row.onpointerup=ev=>{if(start?.kind==='pointer'&&ev.pointerId===start.id)finish(ev.clientX,ev.timeStamp)};
 row.onpointercancel=row.onlostpointercapture=ev=>{if(start?.kind==='pointer'&&start.id===ev.pointerId)reset()};
 row.addEventListener('click',ev=>{
  if(dragged&&ev.detail){ev.stopImmediatePropagation();ev.preventDefault()}
 },true);
 return card;
}

function copyFoods(){
 const days=[...new Set(state.entries.map(e=>e.date).filter(d=>d<date))].sort().reverse();
 if(!days.length){toast('No earlier foods to copy.');return}
 modal('Copy foods',false,date);
 body.innerHTML='<label class="form-field"><span>From</span><select id="copy-from"></select></label><button class="text-button" id="toggle-copy"></button><div id="copy-list"></div><button class="primary wide" id="copy-selected"></button>';
 const from=$('#copy-from'),list=$('#copy-list'),toggle=$('#toggle-copy'),submit=$('#copy-selected');
 for(const day of days)from.add(new Option(new Date(day+'T12:00:00').toLocaleDateString(undefined,{dateStyle:'full'}),day));
 let items;
 const checked=()=>items.filter((_,i)=>list.children[i].firstChild.checked);
 function update(){
  const count=checked().length;
  toggle.textContent=count===items.length?'Clear selection':'Select all';
  submit.disabled=!count;
  submit.textContent='Copy '+count+' to '+labelDate(date);
 }
 function populate(){
  items=dayEntries(from.value);
  list.replaceChildren(...items.map(e=>{
   const row=document.createElement('label');
   row.innerHTML='<input type="checkbox" checked><span>'+escape(searchName(e.food))+'<small>'+escape(entryLabel(e))+'</small></span>';
   return row;
  }));
  update();
 }
 toggle.onclick=()=>{
  const select=checked().length!==items.length;
  for(const box of list.querySelectorAll('input'))box.checked=select;
  update();
 };
 list.onchange=update;from.onchange=populate;populate();
 submit.onclick=()=>{
  const copies=checked().map(e=>({...e,date,id:unique()}));
  if(!copies.length)return;
  if(state.entries.length+copies.length>50000){alert('Diary entry limit reached.');return}
  state.entries.push(...copies);
  if(!save()){state.entries.splice(-copies.length);alert('Could not save copied foods.');return}
  dialog.close();render();toast(copies.length===1?'Food copied':'Foods copied');
 };
}
const dateText=(d,opts={weekday:'long',month:'long',day:'numeric',year:'numeric'})=>new Date(d+'T12:00:00').toLocaleDateString(undefined,opts);
// Native-feeling inertial wheels: scroll-snap keeps the center row selected.
const WHEEL_ROW=44;
function makeDateWheel(element,notify){
 let values=[],current=0;
 const nearest=()=>Math.max(0,Math.min(values.length-1,Math.round(element.scrollTop/WHEEL_ROW)));
 function mark(index){
  const previous=element.children[current],next=element.children[index];
  previous?.setAttribute('aria-selected','false');
  current=index;
  next?.setAttribute('aria-selected','true');
  if(next)element.setAttribute('aria-activedescendant',next.id);
 }
 function select(index,move=true){
  index=Math.max(0,Math.min(values.length-1,index));
  const changed=index!==current;
  if(changed)mark(index);
  if(move)element.scrollTop=index*WHEEL_ROW;
  if(changed)notify(values[index].value);
 }
 function set(items,value){
  values=items;
  const fragment=document.createDocumentFragment();
  for(const [index,item] of items.entries()){
   const option=action(item.label,()=>select(index),'wheel-option');
   option.id=element.id+'-'+index;option.setAttribute('role','option');option.setAttribute('aria-selected','false');option.tabIndex=-1;
   fragment.append(option);
  }
  element.replaceChildren(fragment);
  mark(Math.max(0,items.findIndex(item=>item.value===value)));
  element.scrollTop=current*WHEEL_ROW;
 }
 element.onscroll=()=>{if(values.length)select(nearest(),false)};
 element.onkeydown=ev=>{
  const steps={ArrowUp:-1,ArrowDown:1,PageUp:-5,PageDown:5};
  if(ev.key in steps||ev.key==='Home'||ev.key==='End'){
   ev.preventDefault();
   select(ev.key==='Home'?0:ev.key==='End'?values.length-1:current+steps[ev.key]);
  }
 };
 return {set,value:()=>values[nearest()]?.value??values[current]?.value};
}
function openDatePicker(selected,onSelect){
 let [year,month,day]=selected.split('-').map(Number),preferredDay=day,dayCount=0;
 const choose=d=>{calendarDialog.close();onSelect(d)};
 const numbers=(min,max)=>Array.from({length:max-min+1},(_,i)=>({value:min+i,label:String(min+i)}));
 let monthWheel,dayWheel,yearWheel;
 const updatePreview=()=>{$('#wheel-preview').textContent=dateText(wheelDate(year,month,preferredDay))};
 function intendedDay(){
  // A scroll position can change before its event is delivered. A clamped
  // day that has not moved retains the user's original day preference.
  const visible=dayWheel.value();
  return visible!=null&&visible!==day?visible:preferredDay;
 }
 function adjustDay(){
  preferredDay=intendedDay();
  const count=calendarDays(year,month),clamped=Math.min(preferredDay,count);
  if(count!==dayCount||day!==clamped){
   dayCount=count;day=clamped;dayWheel.set(numbers(1,count),day);
  }
  updatePreview();
 }
 monthWheel=makeDateWheel($('#wheel-month'),v=>{month=v;adjustDay()});
 dayWheel=makeDateWheel($('#wheel-day'),v=>{day=preferredDay=v;updatePreview()});
 yearWheel=makeDateWheel($('#wheel-year'),v=>{year=v;adjustDay()});
 $('#calendar-cancel').onclick=()=>calendarDialog.close();
 $('#calendar-today').onclick=()=>choose(today());
 $('#calendar-done').onclick=()=>{
  // Sample the center rows at the moment Done is pressed, even if a wheel is still coasting.
  const selectedDate=wheelDate(yearWheel.value(),monthWheel.value(),intendedDay());
  if(selectedDate)choose(selectedDate);
 };
 calendarDialog.showModal();placeWarning();
 monthWheel.set(numbers(1,12).map(item=>({...item,label:dateText(calendarJump(2000,item.value),{month:'long'})})),month);
 dayCount=calendarDays(year,month);dayWheel.set(numbers(1,dayCount),day);
 // Practical year range, extended around unusual existing dates without rendering millennia of rows.
 const present=Number(today().slice(0,4)),years=new Set(numbers(Math.min(1900,present-100),Math.max(2100,present+30)).map(item=>item.value));
 for(let y=Math.max(1000,year-10);y<=Math.min(9999,year+10);y++)years.add(y);
 yearWheel.set([...years].sort((a,b)=>a-b).map(v=>({value:v,label:String(v)})),year);
 updatePreview();
}
function renderDiary(){
 const entries=dayEntries(),{out,incomplete}=totals(entries);
 main.innerHTML='<div class="datebar"><button class="icon-button" id="previous" aria-label="Previous day">‹</button><button class="date-trigger" id="date" aria-label="Choose diary date: '+escape(dateText(date))+'"><span>'+escape(labelDate(date))+'</span><span aria-hidden="true">▾</span></button><button class="icon-button" id="next-day" aria-label="Next day">›</button></div>'+
 '<section class="hero" aria-label="Daily nutrition"><p class="kicker">Total logged</p><div class="cal">'+fmt(out[0])+'<span class="unit">Cal</span></div><div class="macros">'+LABELS.slice(1).map((l,i)=>'<div class="macro"><label>'+l+'</label><strong>'+fmt(out[i+1],1)+(incomplete[i+1]?'+':'')+' <span style="font-size:14px;font-weight:500">g</span></strong></div>').join('')+'</div></section>'+
 '<div class="section-title"><h2>Food log</h2><button class="text-button" id="copy-day">Copy foods</button></div><div class="food-list" id="food-log"></div>';
 if(incomplete.some(Boolean)){const n=document.createElement('p');n.className='result-note';n.textContent='“+” indicates a partial macro total; some food labels did not supply that nutrient.';$('.hero').after(n)}
 $('#previous').onclick=()=>{refreshDiaryDay();selectDiaryDate(shiftDay(date,-1));render()};$('#next-day').onclick=()=>{refreshDiaryDay();selectDiaryDate(shiftDay(date,1));render()};$('#date').onclick=()=>{refreshDiaryDay();openDatePicker(date,d=>{selectDiaryDate(d);render()})};

 $('#copy-day').onclick=copyFoods;
 const log=$('#food-log');
 for(const e of entries.slice().reverse()){
  log.append(diaryCard(e));
 }
 if(!entries.length)log.innerHTML='<p class="empty">No foods logged</p>';
}
function renderHistory(){
 const days=Array.from({length:7},(_,i)=>shiftDay(date,i-6)).map(d=>({d,a:dayEntries(d)}));const active=days.filter(d=>d.a.length);const sums=active.map(d=>totals(d.a));const average=sums.length?sums.reduce((a,b)=>a+b.out[0],0)/sums.length:0;
 main.innerHTML='<section id="weight-section" aria-label="Weight tracking"></section><div class="section-title calorie-history-title"><h2>Calorie history</h2><span class="pill">'+active.length+'/7 logged</span></div><section class="card"><h3>'+fmt(average)+' Cal</h3><p>Last 7 days: average across days with entries, not unlogged days.</p></section><div class="card" id="history-days"></div><div class="card"><h3>Jump to a date</h3><button class="secondary wide date-field-button" id="history-date" aria-label="Choose diary date">'+escape(dateText(date))+' <span aria-hidden="true">▾</span></button></div>';
 const max=Math.max(1,...days.map(d=>totals(d.a).out[0]));
 for(const {d,a} of days){const kcal=totals(a).out[0],b=document.createElement('button');b.className='hist-row';b.innerHTML='<span>'+escape(labelDate(d))+'</span><span class="hist-bars"><i style="width:'+Math.max(0,kcal/max*100)+'%"></i></span><strong>'+ (a.length?fmt(kcal):'—')+'</strong>';b.onclick=()=>{selectDiaryDate(d);tab='diary';render()};$('#history-days').append(b)}
 $('#history-date').onclick=()=>{refreshDiaryDay();openDatePicker(date,d=>{selectDiaryDate(d);tab='diary';render()})};
 renderWeight();
}
// Weight is independent of calorie goals. One weigh-in per local calendar
// day, stored in kg and displayed in the user's chosen unit.
function renderWeight(){
 const region=$('#weight-section');
 if(!region)return;
 const series=weightSeries(state.weights,weightUnit),latest=series.at(-1);
 region.innerHTML='<div class="section-title weight-title"><h2>Weight</h2><label class="weight-unit"><span>Unit</span><select id="weight-unit" aria-label="Weight unit"><option value="lb">lb</option><option value="kg">kg</option></select></label></div>'+
 '<section class="card weight-overview"><p class="kicker">Latest weight</p><div class="weight-number">'+(latest?fmt(latest.value,2)+' <span>'+weightUnit+'</span>':'—')+'</div><p>'+(latest?escape(labelDate(latest.date)):'Record a weigh-in to get started.')+'</p><button class="primary wide" id="log-weight">+ Log weight</button></section>'+
 '<section class="card weight-graph"><h3>Weight over time</h3><div id="weight-chart"></div><div class="weight-ranges" role="group" aria-label="Weight graph time range">'+WEIGHT_RANGES.map(([key,label])=>'<button type="button" data-range="'+key+'" aria-pressed="'+(weightRange===key)+'">'+label+'</button>').join('')+'</div></section><div class="section-title"><h2>Weigh-ins</h2><span class="pill">'+series.length+'</span></div><div class="food-list" id="weight-log"></div><button type="button" class="secondary wide weight-show-all" id="weight-show-all" aria-controls="weight-log" aria-expanded="false" hidden>Show all</button>';
 $('#weight-unit').value=weightUnit;
 $('#weight-unit').onchange=e=>{weightUnit=e.target.value;try{localStorage.setItem(KEY_WEIGHT_UNIT,weightUnit)}catch{}renderWeight()};
 $('#log-weight').onclick=()=>openWeight();
 region.querySelectorAll('[data-range]').forEach(b=>b.onclick=()=>{
  weightRange=b.dataset.range;try{localStorage.setItem(KEY_WEIGHT_RANGE,weightRange)}catch{}
  region.querySelectorAll('[data-range]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.range===weightRange)));
  drawWeightChart();
 });
 $('#weight-show-all').onclick=()=>{showAllWeights=!showAllWeights;renderWeightHistory()};
 drawWeightChart();renderWeightHistory();
}
function drawWeightChart(){
 const graph=weightGraph(filterWeights(state.weights,weightRange),weightUnit),chart=$('#weight-chart');
 if(!graph){chart.innerHTML='<p class="empty">'+(state.weights.length?'No weigh-ins in this range. Choose All time to see earlier records.':'Your graph will appear after your first weigh-in.')+'</p>';return}
 const x1=52,x2=345,y1=18,y2=178;
 const dots=graph.points.map(p=>({x:x1+p.x*(x2-x1),y:y1+p.y*(y2-y1)}));
 const coord=p=>p.x.toFixed(2)+','+p.y.toFixed(2);
 const path='M'+coord(dots[0])+weightCurve(dots).map(seg=>' C'+coord(seg.c1)+' '+coord(seg.c2)+' '+coord(seg.end)).join('');
 const tickLines=Array.from({length:4},(_,i)=>{
  const y=y1+i*(y2-y1)/3,value=graph.hi-i*(graph.hi-graph.lo)/3;
  return '<line x1="'+x1+'" x2="'+x2+'" y1="'+y+'" y2="'+y+'" class="weight-grid"/><text x="'+(x1-7)+'" y="'+(y+4)+'" text-anchor="end">'+escape(fmt(value,1))+'</text>';
 }).join('');
 const latest=graph.series.at(-1),first=graph.series[0].date,last=latest.date,short=d=>new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',...(first.slice(0,4)!==last.slice(0,4)?{year:'2-digit'}:{})});
 const dateLabels=first===last?'<text x="'+((x1+x2)/2)+'" y="204" text-anchor="middle">'+escape(short(first))+'</text>':'<text x="'+x1+'" y="204">'+escape(short(first))+'</text><text x="'+x2+'" y="204" text-anchor="end">'+escape(short(last))+'</text>';
 chart.innerHTML='<svg class="weight-line-chart" viewBox="0 0 360 216" role="img" aria-label="Weight in '+weightUnit+' from '+first+' to '+last+'; latest '+fmt(latest.value,2)+' '+weightUnit+'"><g class="weight-labels">'+tickLines+dateLabels+'</g>'+(dots.length>1?'<path class="weight-line" d="'+path+'"/>':'')+dots.map(p=>'<circle class="weight-point" cx="'+p.x.toFixed(2)+'" cy="'+p.y.toFixed(2)+'" r="'+(dots.length>100?1.7:3)+'"/>').join('')+'</svg>';
}
function renderWeightHistory(){
 const list=$('#weight-log'),toggle=$('#weight-show-all'),count=state.weights.length;
 if(count<=3)showAllWeights=false;
 list.replaceChildren();
 for(const w of weightHistory(state.weights,weightUnit,showAllWeights)){
  const row=itemRow({name:labelDate(w.date)},w.date,fmt(w.value,2)+' '+weightUnit,()=>openWeight(w));
  row.setAttribute('aria-label','Edit weight on '+w.date+', '+fmt(w.value,2)+' '+weightUnit);
  list.append(row);
 }
 if(!count)list.innerHTML='<p class="empty">No weigh-ins logged</p>';
 toggle.hidden=count<=3;
 toggle.textContent=showAllWeights?'Show less':'Show all ('+count+')';
 toggle.setAttribute('aria-expanded',String(showAllWeights));
}
function openWeight(original=null){
 modal(original?'Edit weight':'Log weight');
 body.innerHTML='<form id="weight-form"><div class="form-field"><span>Date</span><input type="hidden" id="weight-date" value="'+(original?.date??today())+'"><button type="button" class="secondary wide date-field-button" id="weight-date-button" aria-label="Choose weigh-in date">'+escape(dateText(original?.date??today()))+' <span aria-hidden="true">▾</span></button></div><label class="form-field"><span>Weight ('+weightUnit+')</span><input id="weight-amount" type="number" inputmode="decimal" min="0.001" step="any" required placeholder="Enter weight" value="'+(original?Number(weightValue(original.kg,weightUnit).toFixed(2)):'')+'"></label><p class="result-note">One weigh-in per date. Adding a different date keeps your other weigh-ins. '+(link?'Saved with your encrypted diary.':'Saved on this device.')+'</p><button class="primary wide" type="submit">Save weight</button></form>';
 const dateField=$('#weight-date'),amount=$('#weight-amount'),dateButton=$('#weight-date-button');
 dateButton.onclick=()=>{
  amount.blur();
  openDatePicker(dateField.value,d=>{
   dateField.value=d;
   dateButton.textContent=dateText(d)+' ▾';
  });
 };
 $('#weight-form').onsubmit=ev=>{
  ev.preventDefault();
  try{
   const w=makeWeight(dateField.value,Number(amount.value),weightUnit);
   const existing=state.weights.find(x=>x.id===w.id);
   const moving=!!original&&original.id!==w.id;
   const replacing=!!existing&&existing.id!==original?.id;
   if(moving&&!confirm('Move this weigh-in from '+original.date+' to '+w.date+(replacing?', replacing the existing weigh-in for that date':'')+'?'))return;
   if(replacing&&!moving&&!confirm('Replace the existing weigh-in for '+w.date+'?'))return;
   // Preserve the precise stored value if the rounded edit field is unchanged.
   if(original&&Number(amount.value)===Number(weightValue(original.kg,weightUnit).toFixed(2)))w.kg=original.kg;
   const before=state.weights;
   state.weights=saveWeight(before,w,{editId:original?.id??null,replace:replacing,move:moving});
   if(!save()){state.weights=before;toast('Could not save weight. Try again after reloading.');return}
   dialog.close();render();toast('Weight saved');
  }catch(err){toast(err.message||'Enter a valid weight.')}
 };
 if(original){
  const del=action('Remove weigh-in',()=>{
   if(!confirm('Remove this weigh-in?'))return;
   const before=state.weights;state.weights=before.filter(w=>w.id!==original.id);
   if(!save()){state.weights=before;toast('Could not remove weigh-in');return}
   dialog.close();render();toast('Weigh-in removed');
  },'danger wide');del.style.marginTop='12px';body.append(del)
 }
}
function renderFoods(){
 main.innerHTML='<div class="section-title"><h2>Favorites</h2><button class="text-button" id="custom-food">+ Custom food</button></div><p class="result-note">Logging for '+escape(dateText(date,{month:'short',day:'numeric',year:'numeric'}))+'</p>'+displaySelector('my-display-unit')+'<div class="food-list" id="favorites"></div><div class="section-title"><h2>Custom foods</h2></div><div class="food-list" id="custom-list"></div>';
 $('#my-display-unit').onchange=e=>{setDisplayUnit(e.target.value);renderFoods()};
 const last=lastPortions();
 for(const [key,list] of [['favorites',state.favorites],['custom-list',state.custom]]){
  const el=$('#'+key);if(!list.length){let p=document.createElement('p');p.className='empty';p.textContent=key==='favorites'?'Save frequently logged foods to find them quickly.':'Add a food using its nutrition label.';el.append(p)}
  for(const f of list){const d=foodDisplay(f);const row=itemRow(f,f.source+(d.detail?' · '+d.detail:''),d.value,()=>openFood(f,null,last.get(f.id)));el.append(key==='favorites'?quickRow(row,f,last.get(f.id)):row)}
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
// A food-add session stays open until the user explicitly finishes it.
let searchSession=null;
function modal(t,search=false,targetDate=null){title.textContent=t;dialog.classList.toggle('search-mode',search);
 const context=$('#modal-context');
 context.hidden=!targetDate;
 context.textContent=targetDate?'Date: '+dateText(targetDate,{month:'short',day:'numeric',year:'numeric'}):'';
 if(targetDate)dialog.setAttribute('aria-describedby','modal-context');else dialog.removeAttribute('aria-describedby');
 const close=$('#close-modal'),back=!!searchSession&&!search;
 close.textContent=search?'Done':back?'‹':'×';
 close.setAttribute('aria-label',search?'Done adding foods':back?'Back to search':'Close');
 close.classList.toggle('modal-done',search);
 title.toggleAttribute('autofocus',search);if(!dialog.open)dialog.showModal();else if(search)title.focus({preventScroll:true});else $('#close-modal').focus({preventScroll:true});dialog.scrollTop=0;syncViewport();placeWarning()}
function dismissModal(){
 if(searchSession&&!dialog.classList.contains('search-mode')){
  stopCamera();returnToSearch();
 }else dialog.close();
}
$('#close-modal').onclick=dismissModal;
dialog.addEventListener('cancel',e=>{if(searchSession&&!dialog.classList.contains('search-mode')){e.preventDefault();dismissModal()}});
dialog.addEventListener('close',()=>{
 resetSearchRequest();selected=null;editing=null;searchSession=null;
 const notice=$('#toast');if(dialog.contains(notice))document.body.append(notice);
});
function storeEntry(item,editing=false){
 if(editing)state.entries=state.entries.map(x=>x.id===item.id?item:x);
 else state.entries.push(item);
 const ok=save();
 if(!editing&&searchSession&&dialog.open){
  render();returnToSearch();
 }else{
  if(dialog.open)dialog.close();
  tab='diary';render();
 }
 toast(ok?(editing?'Updated':'Food logged'):'Updated in memory; export a backup.');
}
function quickRow(row,f,last){

 const preferred=portionView(f,'serving');
 const [unit,mult]=options(f)[preferred.index];
 const portion=last??{food:f,qty:preferred.qty,unit,mult};
 const calories=nutrients(portion.food,portion.qty,portion.mult)[0];
 const group=document.createElement('div');group.className='quick-row';
 const button=action('＋ Add',()=>{
  refreshDiaryDay();
  button.disabled=true;
  storeEntry({...portion,id:unique(),date,meal:legacyMeal});
 },'quick-button');
 const total=fmt(calories,calories<10?2:0)+' Cal';
 const label=entryLabel(portion);
 const value=document.createElement('small');
 value.textContent=total;
 button.append(value);
 button.setAttribute('aria-label','Quick add '+f.name+', '+label+', '+total);
 row.querySelector('.amount').textContent=(last?'Last: ':'')+label;
 const rate=row.querySelector('.value');
 if(dialog.open)rate.remove();
 else{rate.className='amount rate';row.firstChild.append(rate)}
 group.append(row,button);
 return group;
}
function lastPortions(){
 const last=new Map(),custom=new Map(state.custom.map(f=>[f.id,f]));
 for(const e of state.entries)last.set(e.food.id,e);
 for(const [id,f] of custom){
  const e=last.get(id);
  if(!e)continue;
  if(e.food.basis===f.basis&&options(f).some(([u,m])=>u===e.unit&&m===e.mult))last.set(id,{...e,food:f});
  else last.delete(id);
 }
 return last;
}
function recent(){const custom=new Map(state.custom.map(f=>[f.id,f])),used=new Set();return state.entries.slice().reverse().flatMap(e=>{if(used.has(e.food.id))return [];used.add(e.food.id);return [custom.get(e.food.id)??e.food]}).slice(0,12)}
let stopCamera=()=>{};
dialog.addEventListener('close',()=>stopCamera());
window.addEventListener('pagehide',()=>stopCamera());
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera()});
$('#scan').onclick=async()=>{
 rememberSearchView();resetSearchRequest();
 modal('Scan barcode');
 body.innerHTML='<div class="camera"><video muted playsinline autoplay></video></div><p role="status" class="result-note">Center the barcode across the line.</p><button class="secondary wide">Enter manually</button>';
 const video=body.querySelector('video'),note=body.querySelector('p');
 let stopped=false,stream,timer;
 const release=s=>s?.getTracks().forEach(t=>t.stop());
 stopCamera=()=>{
  stopped=true;clearTimeout(timer);release(stream);video.srcObject=null;
  video.parentElement.hidden=true;note.textContent='Camera stopped. Enter the barcode manually.';
  stopCamera=()=>{};
 };
 function finish(code){
  stopCamera();searchText=code;onlineResults=[];searchStatus='';matchCache=null;
  searchSession={scrollTop:0,expanded:false};renderSearch();
  if(!code)$('#query').focus();
  else if(!localMatches().length&&!cachedProducts(code).length)searchOnline(true);
 }
 body.querySelector('button').onclick=()=>finish('');
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280}}});
  if(stopped||!dialog.open){release(stream);return}
  stream.getVideoTracks()[0].onended=()=>{if(!stopped)stopCamera()};
  video.srcObject=stream;await video.play();
  const {decode}=await import('./decoder.mjs?v=51');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  canvas.height=96;
  function read(){
   if(stopped||!dialog.open)return;
   const w=video.videoWidth,h=video.videoHeight;
   if(w&&h){
    canvas.width=Math.min(w,1080);
    const band=Math.min(h,96*w/canvas.width);
    ctx.drawImage(video,0,(h-band)/2,w,band,0,0,canvas.width,96);
    let code;
    try{code=decode(ctx.getImageData(0,0,canvas.width,96))}catch{/* No readable barcode yet. */}
    if(code){finish(code);return}
   }
   timer=setTimeout(read,165);
  }
  read();
 }catch{
  if(!stopped){stopCamera();note.textContent='Camera unavailable. Allow camera access or enter the barcode manually.'}
 }
};
let historyIndex;
let matchCache=null,typingTimer=0,paintedQuery=null,paintedSignature=null;
function localMatches(){
 if(!searchText.trim())return [];
 if(matchCache?.q===searchText&&matchCache.rows===rows)return matchCache.results;
 const results=searchLocal(rows,[...state.custom,...state.favorites,...historyIndex.foods.filter(f=>!historyIndex.customIds.has(f.id))],searchText,55,historyIndex.counts);matchCache={q:searchText,rows,results};return results;
}
function resolvedSearch(){return suggestSearch(searchText.trim(),localMatches())}
const lookupControllers=new Set();
function resetSearchRequest(){clearTimeout(searchTimer);clearTimeout(typingTimer);searchEpoch++;onlineBusy=false;for(const c of lookupControllers)c.abort();lookupControllers.clear()}
function refreshHistoryIndex(){
 historyIndex={...foodHistory(state.entries),last:lastPortions(),customIds:new Set(state.custom.map(f=>f.id))};
 matchCache=null;
}
function rememberSearchView(){
 if(!searchSession||!$('#search-results'))return;
 searchSession.scrollTop=$('#search-scroll').scrollTop;
 searchSession.expanded=$('#search-results').dataset.expanded==='true';
}
function returnToSearch(){
 if(!searchSession){openSearch();return}
 selected=null;editing=null;
 if($('#search-results')){
  refreshHistoryIndex();paintedSignature=null;updateSearch();return;
 }
 renderSearch(true);
}
function openSearch(){refreshDiaryDay();resetSearchRequest();selected=null;editing=null;searchText='';onlineResults=[];searchStatus='';searchSession={scrollTop:0,expanded:false};renderSearch()}
function renderSearch(restoring=false){
 const view=restoring?searchSession:null;
 refreshHistoryIndex();
 modal('Add food',true,date);paintedQuery=view?searchText.trim():null;paintedSignature=null;
 body.innerHTML='<form id="search-form"><label class="form-field"><input aria-label="Search" autocomplete="off" maxlength="100" enterkeyhint="search" id="query" autocapitalize="none" autocorrect="off" spellcheck="false" type="search" placeholder="Food or barcode" value="'+escape(searchText)+'"></label><button type="submit" class="primary wide" aria-label="Search all foods" id="online-search">Search</button></form>'+displaySelector('search-display-unit')+'<div id="search-scroll"><div id="search-note" class="result-note" role="status" aria-live="polite"></div><div id="search-results" class="search-results"></div></div><button class="secondary wide" id="new-custom">+ Create custom food</button>';
 // Dismiss the search keyboard on an intentional vertical drag, never on a tap.
 const scroll=$('#search-scroll'),query=$('#query');
 let startY;
 scroll.addEventListener('touchstart',e=>{startY=e.touches[0].clientY},{passive:true});
 scroll.addEventListener('touchmove',e=>{
  if(document.activeElement===query&&Math.abs(e.touches[0].clientY-startY)>16)query.blur();
 },{passive:true});
 $('#query').oninput=e=>{
  searchText=e.target.value;resetSearchRequest();onlineResults=[];searchStatus='';matchCache=null;
  // Let users finish a keystroke before computing approximate matches.
  const button=$('#online-search'),results=$('#search-results');results.inert=true;results.dataset.pending='true';results.setAttribute('aria-busy','true');button.disabled=searchText.trim().length<2;button.textContent='Search';
  typingTimer=setTimeout(()=>{
   updateSearch();
   const q=resolvedSearch();
   if(q.length>=3&&(rows.length||normalizeBarcode(q))&&!(normalizeBarcode(q)&&localMatches().length)&&!cachedProducts(q).length&&needsBrandedLookup(localMatches(),q)&&navigator.onLine)searchTimer=setTimeout(()=>searchOnline(false),620);
  },100);
 };
 $('#search-display-unit').onchange=e=>{setDisplayUnit(e.target.value);updateSearch()};
 $('#search-form').onsubmit=e=>{e.preventDefault();clearTimeout(typingTimer);$('#query').blur();searchOnline(true)};
 $('#new-custom').onclick=()=>{rememberSearchView();resetSearchRequest();openCustom(searchText.trim())};
 if(view)$('#search-results').dataset.expanded=String(view.expanded);
 updateSearch();
 if(view)scroll.scrollTop=view.scrollTop;
 else if(!searchText&&!state.entries.length&&!state.favorites.length)$('#query').focus({preventScroll:true});
}
function searchName(f){
 if(!f.id.startsWith('usda:'))return f.name;
 const parts=f.name.split(/, +/);
 const name=parts.filter((part,i)=>!i||part!==parts[i-1]).join(', ')
  .replace(/^Cereals ready-to-eat, /i,'');
 return name===name.toUpperCase()?name.replace(/[A-Z]{4,}/g,w=>w[0]+w.slice(1).toLowerCase()):name;
}
// The plus logs the displayed amount. The food name opens the editor.
function resultWithAdd(row,f){
 const {index,qty,mult}=portionView(f,displayUnit);
 const [unit]=options(f)[index];
 const group=document.createElement('div');
 group.className='result-add';
 const add=action('+',()=>{
  add.disabled=true;
  storeEntry({id:unique(),food:f,date,qty,unit,mult,meal:legacyMeal});
 },'add-result');
 add.setAttribute('aria-label','Add '+entryLabel({food:f,qty,unit,mult})+' of '+f.name);
 group.append(row,add);
 return group;
}
function updateSearch(){
 const result=$('#search-results'),note=$('#search-note'),btn=$('#online-search');if(!result)return;
 const q=searchText.trim();
 btn.disabled=q.length<2||onlineBusy;btn.textContent=onlineBusy?'…':'Search';
 const corrected=q?resolvedSearch():'';
 const correction=corrected&&corrected!==q.toLowerCase().trim()?'Search terms: “'+corrected+'”. ':'';
 const message=(correction+searchStatus).trim();
 const original=canonicalQuery(q),remote=[],seenRemote=new Set();
 if(q)for(const f of [...matchBranded(onlineResults,corrected),...matchBranded(onlineResults,original),...cachedProducts(corrected),...cachedProducts(original)]){
  const key=foodKey(f);if(seenRemote.has(key))continue;seenRemote.add(key);remote.push(f);
 }
 const last=historyIndex.last;
 $('#new-custom').textContent=normalizeBarcode(q)&&!localMatches().length&&!remote.length?'+ Add this barcode':'+ Create custom food';
 const savedIds=new Set(q?[]:state.favorites.map(f=>f.id));
 const list=q?localMatches():[...new Map([...recent(),...state.favorites.slice(0,12),...state.custom.slice(0,12)].map(f=>[f.id,f])).values()];
 const seen=new Set(list.flatMap(f=>[f.id,foodKey(f)])),products=remote.filter(f=>{
  const key=foodKey(f);
  if(seen.has(f.id)||seen.has(key))return false;
  seen.add(key);seen.add(f.id);return true;
 });
 // A refreshed label can change without changing its product ID.
 const signatureFood=f=>[f.id,f.name,f.brand,f.barcode,f.source,f.basis,f.n,f.portions];
 const scroll=$('#search-scroll'),changedQuery=paintedQuery!==q,signature=JSON.stringify([q,corrected,displayUnit,list.map(signatureFood),products.map(signatureFood),(!list.length&&!products.length)?[onlineBusy,searchStatus]:'']);
 result.inert=false;delete result.dataset.pending;result.removeAttribute('aria-busy');
 let anchor=null,offset=0;const oldTop=scroll.scrollTop;
 if(!changedQuery&&oldTop>0){const top=scroll.getBoundingClientRect().top;anchor=[...result.querySelectorAll('[data-food-id]')].find(b=>b.getBoundingClientRect().bottom>top);if(anchor)offset=anchor.getBoundingClientRect().top-top}
 if(note.textContent!==message)note.textContent=message;
 function restoreScroll(){if(changedQuery)scroll.scrollTop=0;else if(anchor){const replacement=[...result.querySelectorAll('[data-food-id]')].find(b=>b.dataset.foodId===anchor.dataset.foodId);if(replacement)scroll.scrollTop+=replacement.getBoundingClientRect().top-scroll.getBoundingClientRect().top-offset;else scroll.scrollTop=oldTop}}
 if(paintedSignature===signature){restoreScroll();return}
 const fragment=document.createDocumentFragment();
 const direct=q?list.filter(f=>scoreName(f.name,corrected)>=0):list;
 const similar=q?list.filter(f=>scoreName(f.name,corrected)<0):[];
 const merged=q&&products.length&&needsBrandedLookup(list,corrected)
  ?[...products,...direct,...similar]:[...direct,...products,...similar];
 const ordered=q?rankResults(merged,corrected,historyIndex):merged;
 const expanded=!changedQuery&&result.dataset.expanded==='true';
 const limit=expanded?ordered.length:q?5:3;
 result.dataset.expanded=String(expanded);
 for(const f of ordered.slice(0,limit)){
  const d=foodDisplay(f);
  const measure=['cup','slice'].includes(displayUnit)?d.detail:q&&displayUnit==='serving'&&!d.fallback&&d.detail
   ?d.detail.split(' · ')[0].replace(/^1 serving(?: [(](.*)[)])?$/i,'$1'):'';
  const brandLabel=f.brand&&!f.name.toLowerCase().includes(f.brand.toLowerCase())?f.brand:'';
  const detail=[measure,brandLabel,normalizeBarcode(q)&&f.barcode?'UPC '+f.barcode:'',f.source==='Open Food Facts'?f.source:''].filter(Boolean).join(' · ');
  const row=itemRow(f,detail,d.fallback?d.value:d.calories,()=>{
   rememberSearchView();resetSearchRequest();openFood(f,null,last.get(f.id));
  });
  row.querySelector('.name').textContent=searchName(f);
  row.dataset.foodId=f.id;
  if(d.detail)row.setAttribute('aria-label',[f.name,d.detail,d.value,detail].filter(Boolean).join(', '));
  if(q)fragment.append(['cup','slice'].includes(displayUnit)&&d.fallback?row:resultWithAdd(row,f));
  else fragment.append(last.has(f.id)||savedIds.has(f.id)?quickRow(row,f,last.get(f.id)):row);
 }
 const collapsedLimit=q?5:3;
 if(ordered.length>collapsedLimit){
  const toggle=action(expanded?'Show less':'Show more',()=>{
   result.dataset.expanded=String(!expanded);paintedSignature=null;updateSearch();
   if(!expanded)result.querySelectorAll('[data-food-id]')[collapsedLimit]?.focus({preventScroll:true});
  },'text-button wide');
  toggle.setAttribute('aria-expanded',String(expanded));
  fragment.append(toggle);
 }
 if(q&&!ordered.length&&!onlineBusy&&!searchStatus){
  const p=document.createElement('p');p.className='empty';p.textContent='No local match. Search both food databases or create a custom food.';fragment.append(p);
 }
 result.replaceChildren(fragment);paintedQuery=q;paintedSignature=signature;
 restoreScroll();
}
// Keep only matched public products. Never cache keys, URLs or diary records.
const productKey='food-diary:products-v1',ttl=7*86400000;
let productsCache=[];
try{
 const saved=JSON.parse(localStorage.getItem(productKey)||'[]');
 productsCache=saved.filter(x=>x.until>Date.now()&&typeof x.q==='string'&&Array.isArray(x.items)&&x.items.every(validFood)).slice(0,24);
}catch{}
function cachedProducts(q){
 const matches=productsCache.filter(x=>x.until>Date.now()&&(x.q===q||normalizeBarcode(q)));
 return matchBranded(matches.flatMap(x=>x.items).sort((a,b)=>Number(b.id.startsWith('usda:'))-Number(a.id.startsWith('usda:'))),q);
}
function rememberProducts(source,q,items){
 if(!items.length)return;
 productsCache=[{source,q,items:items.slice(0,16),until:Date.now()+ttl},
  ...productsCache.filter(x=>x.until>Date.now()&&(x.q!==q||x.source!==source))].slice(0,24);
 try{localStorage.setItem(productKey,JSON.stringify(productsCache))}catch{}
}
function apiKey(){try{return localStorage.getItem(KEY_API)||'DEMO_KEY'}catch{return 'DEMO_KEY'}}
async function lookup(source,q,matchQuery=q){
 const cacheKey=source+':'+q.toLowerCase(),cached=searchCache.get(cacheKey);
 if(cached?.until>Date.now())return matchBranded(cached.items,matchQuery);
 searchCache.delete(cacheKey);
 const now=Date.now();requestTimes[source]=requestTimes[source].filter(t=>now-t<60000);
 if(requestTimes[source].length>=6)throw Error('Search limit reached; try in a minute.');
 requestTimes[source].push(now);
 const fields='code,product_name,brands,nutriments,serving_size,serving_quantity,serving_quantity_unit';
 const code=normalizeBarcode(q);
 const url=source==='fdc'?'https://api.nal.usda.gov/fdc/v1/foods/search?'+new URLSearchParams({api_key:apiKey(),query:q,dataType:'Branded',pageSize:'50'}):code?'https://world.openfoodfacts.org/api/v2/product/'+code+'.json?fields='+fields:'https://world.openfoodfacts.org/cgi/search.pl?'+new URLSearchParams({search_terms:q,search_simple:'1',action:'process',json:'1',page_size:'40',fields});
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 lookupControllers.add(controller);
 try{
  const r=await fetch(url,{signal:controller.signal,cache:'no-store',headers:source==='off'?{'X-User-Agent':'FoodDiaryPersonal/0.2'}:{}});
  let raw=[];
  if(source==='off'&&code&&r.status===404){/* Exact barcode not found; a padded variant may work. */}
  else{
   if(!r.ok)throw Error(r.status===429?'Rate limit reached.':'Service unavailable ('+r.status+').');
   const d=await r.json();
   raw=source==='fdc'?(d.foods||[]):(d.products||[d.product].filter(Boolean));
   if(!Array.isArray(raw))throw Error('Unexpected response from food database.');
  }
  const convert=source==='fdc'?fromFdc:fromOFF;
  const list=raw.flatMap(r=>{try{const food=convert(r);return food?[food]:[]}catch{return []}});
  if(searchCache.size>=100)searchCache.delete(searchCache.keys().next().value);
  const matched=matchBranded(list,matchQuery);
  searchCache.set(cacheKey,{items:list,until:Date.now()+(matched.length?300000:15000)});
  return matched;
 }finally{clearTimeout(timeout);lookupControllers.delete(controller)}
}
async function searchOnline(all=true){
 clearTimeout(searchTimer);
 const q=resolvedSearch();if(q.length<2||onlineBusy)return;
 if(normalizeBarcode(q)&&!/[1-9]/.test(q)){searchStatus='Enter a barcode with at least one nonzero digit.';updateSearch();return}
 if(!navigator.onLine){searchStatus='Offline · saved results only.';updateSearch();return}
 onlineBusy=true;searchStatus='';const epoch=++searchEpoch,rawQuery=searchText;
 updateSearch();
 const current=()=>epoch===searchEpoch;
 const results=new Map(),failed=[];
 function paint(){
  if(!current())return;
  onlineResults=[...(results.get('fdc')||[]),...(results.get('off')||[])];
  updateSearch();
 }
 async function run(source){
  try{
   const found=await lookupCatalog(source,q,rawQuery,all,lookup,current);
   if(!current())return;
   rememberProducts(source,q,found);
   const original=canonicalQuery(rawQuery);
   if(original!==q)rememberProducts(source,original,matchBranded(found,original));
   results.set(source,found);
  }catch(e){if(current())failed.push(source)}
  paint();
 }
 // Both providers are useful for exact barcodes; for automatic text
 // search, call OFF only when USDA returns no match or fails.
 if(all||normalizeBarcode(q))await Promise.all(['fdc','off'].map(run));
 else{await run('fdc');if(current()&&!results.get('fdc')?.length)await run('off')}
 if(!current())return;
 onlineBusy=false;
 searchStatus=failed.length?(onlineResults.length?'Some food databases unavailable.':'Online search incomplete. Try Search again or add a custom food.'):!onlineResults.length&&!localMatches().length&&!cachedProducts(q).length?'No matching product found in the available databases. You can try another name or add it manually.':'';
 updateSearch();
}
function openFood(f,e=null,last=null){
 if(!validFood(f))return;refreshDiaryDay();selected=f;editing=e;modal(e?'Edit logged food':'Add to diary',false,e?.date??date);
 let opts=options(f);if(e&&!opts.some(o=>o[0]===e.unit&&o[1]===e.mult))opts.push([e.unit,e.mult]);
 if(!e&&last?.food.basis===f.basis&&f.basis==='100g'&&(isCup(last.unit)||isSlice(last.unit))&&finite(last.mult)&&last.mult>0&&!opts.some(([u,m])=>u===last.unit&&m===last.mult))opts.push([last.unit,last.mult]);
 const preferred=portionView(f,displayUnit);
 const prior=last?.food.basis===f.basis?opts.findIndex(([u,m])=>u===last.unit&&m===last.mult):-1;
 // A specific search unit overrides a different previous unit.
 const reuse=prior>=0&&(displayUnit==='serving'||(prior===preferred.index&&displayUnit!=='100g'));
 const initial=e??(reuse?last:null);
 const defaultOption=initial?opts.findIndex(([u,m])=>u===initial.unit&&m===initial.mult):preferred.index;
 // Retain the measured amount across unit switches, independent of display rounding.
 let amount=initial?.qty??preferred.qty;
 let weight=amount*opts[defaultOption][1];
 body.innerHTML='<div class="portion-heading"><h3>'+escape(f.name)+'</h3><p class="small" id="basis-summary"></p></div><form id="portion-form"><div class="two"><label class="form-field"><span>Amount</span><input required type="number" id="qty" step="any" min="0.001" max="100000" inputmode="decimal" value="'+(initial?.qty??preferred.qty)+'"></label><label class="form-field"><span>Unit</span><select id="unit">'+opts.map(([n,w],i)=>'<option value="'+i+'" '+(i===defaultOption?'selected':'')+'>'+escape(n==='Ounces'?'Ounces (weight)':n)+(f.basis==='100g'&&i>1?' ('+fmt(w,1)+' g)':'')+'</option>').join('')+'</select></label></div><div id="amount-options" role="group" aria-label="Set amount"></div><div class="mini-total" id="preview-nutrition" aria-live="polite"></div><div class="actions"><button class="primary" type="submit">'+(e?'Save changes':'Log food')+'</button><button type="button" id="favorite" class="secondary"></button></div></form><p class="result-note" id="food-details"></p>';
 $('#qty').addEventListener('focus',event=>{
  const field=event.target;
  requestAnimationFrame(()=>{if(document.activeElement===field)field.select()});
 });
 const picker=$('#unit');
 // Keep original stored indices stable while grouping the measured choices
 // and making an explicitly weighed cup or slice available if needed.
 const cups=Array.from(picker.options).filter(opt=>isCup(opts[Number(opt.value)][0]));
 const slices=Array.from(picker.options).filter(opt=>isSlice(opts[Number(opt.value)][0]));
 const anchor=Array.from(picker.options).slice(2).find(opt=>!cups.includes(opt)&&!slices.includes(opt))??null;
 for(const opt of [...cups,...slices])picker.insertBefore(opt,anchor);
 const manualFields=new Map();
 function addManualMeasure(measure,enabled){
  const index=opts.length;
  const option=new Option(enabled?'1 '+measure+' (enter weight)':'1 '+measure+' (weight unavailable)',enabled?String(index):'unavailable-'+measure);
  option.disabled=!enabled;picker.add(option,anchor);
  if(!enabled)return -1;
  opts.push(['1 '+measure,NaN]);
  const field=document.createElement('label');field.className='form-field';field.hidden=true;
  field.innerHTML='<span>Weight of 1 '+measure+' (g)</span><input id="measured-'+measure+'" type="number" min="0.001" max="100000" step="any" inputmode="decimal" placeholder="Measured grams per '+measure+'" disabled required>';
  $('#amount-options').before(field);
  manualFields.set(index,{field,input:field.lastElementChild,measure});
  return index;
 }
 const canMeasure=f.basis==='100g';
 const manualCup=(!cups.length||cups.every(opt=>opts[Number(opt.value)][0]==='1 cup (estimated)'))?addManualMeasure('cup',canMeasure):-1;
 const manualSlice=(slices.length||sliceable(f.name)||displayUnit==='slice')?addManualMeasure('slice',canMeasure):-1;
 picker.value=String(defaultOption);
 const source=document.createElement('details');
 source.className='source-info';
 source.innerHTML='<summary>Food details</summary><p>'+escape(f.source)+(f.barcode?' · UPC '+escape(f.barcode):'')+'</p>';
 body.append(source);
 if(opts.some(([name])=>name==='1 cup (estimated)')){
  const info=document.createElement('p');
  const estimate=estimateCup(f);
  info.textContent='Cup estimate based on '+(estimate?.source??'saved weight')+'.';
  source.append(info);
 }
 if(f.url&&/^https:\/\/(fdc\.nal\.usda\.gov|world\.openfoodfacts\.org)\//.test(f.url)){let l=document.createElement('a');l.href=f.url;l.target='_blank';l.rel='noopener noreferrer';l.textContent='View source';l.className='source-link';source.append(l)}
 const fav=$('#favorite');function favLabel(){fav.textContent=state.favorites.some(x=>x.id===f.id)?'★ Saved':'☆ Favorite'}
 function preview(){let q=amount,[name,mult]=opts[Number($('#unit').value)];try{const n=nutrients(f,q,mult);const single=nutrients(f,1,mult)[0],unitLabel=name==='Grams'?'gram':name==='Ounces'?'oz':name==='Serving'?'serving':name;$('#basis-summary').textContent=fmt(single,name==='Grams'?2:name==='Ounces'?1:0)+' Cal per '+unitLabel;$('#preview-nutrition').innerHTML='<strong>'+fmt(n[0],n[0]>0&&n[0]<10?2:0)+'</strong> Cal<div class="preview-macros">'+n.slice(1).map((v,i)=>LABELS[i+1]+': '+(v===null?'unknown':fmt(v,1)+' g')).join(' · ')+'</div>';$('#food-details').textContent=f.basis==='100g'?fmt(q*mult,1)+' g total':''}catch{$('#food-details').textContent='';$('#basis-summary').textContent='';$('#preview-nutrition').textContent=Number.isFinite(mult)?'Enter a valid positive amount.':'Enter grams per '+(manualFields.get(Number($('#unit').value))?.measure??'portion')+' to calculate calories.'}}
 const input=$('#qty'),unitSelect=$('#unit');
 const current=()=>opts[Number(unitSelect.value)];
 function updateAmount(){
  amount=input.valueAsNumber;
  if(Number.isFinite(current()[1]))weight=amount*current()[1];
  preview();
 }
 function presets(){
  const grams=current()[0]==='Grams';
  const fractional=isCup(current()[0])||isSlice(current()[0]);
  const amounts=grams?[25,50,100,150,200]:fractional?[0.25,0.5,0.75,1,2]:[0.5,1,1.5,2,3];
  $('#amount-options').replaceChildren(...amounts.map(n=>action(fractional?({0.25:'¼',0.5:'½',0.75:'¾'}[n]??String(n)):n+(grams?' g':''),()=>{
   input.value=n;input.blur();updateAmount();
  },'amount-option')));
 }
 input.oninput=updateAmount;
 input.onfocus=()=>input.select();
 for(const [index,{input:measureInput}] of manualFields)measureInput.oninput=()=>{
  opts[index][1]=measureInput.validity.valid?measureInput.valueAsNumber:NaN;updateAmount();
 };
 unitSelect.onchange=()=>{
  const index=Number(unitSelect.value),measure=manualFields.get(index);
  for(const [i,{field,input:measureInput}] of manualFields)field.hidden=measureInput.disabled=i!==index;
  if(measure&&!Number.isFinite(current()[1])){
   amount=1;input.value=1;presets();preview();measure.input.focus();return;
  }
  amount=weight>0?weight/current()[1]:1;
  if(!(weight>0))weight=amount*current()[1];
  input.value=Number(amount.toPrecision(7));
  presets();preview();
 };
 presets();preview();favLabel();
 if(!e&&preferred.fallback&&canMeasure){
  const manual=displayUnit==='cup'?manualCup:displayUnit==='slice'?manualSlice:-1;
  if(manual>=0){unitSelect.value=String(manual);unitSelect.onchange()}
 }
 fav.onclick=()=>{if(state.favorites.some(x=>x.id===f.id)){state.favorites=state.favorites.filter(x=>x.id!==f.id)}else state.favorites.unshift(f);save();favLabel()};
 $('#portion-form').onsubmit=ev=>{ev.preventDefault();const qty=amount,[unit,mult]=opts[Number($('#unit').value)];try{nutrients(f,qty,mult)}catch(err){toast(err.message);return}const item={id:e?.id??unique(),date:e?.date??date,meal:e?.meal??legacyMeal,food:f,qty,mult,unit};storeEntry(item,!!e)};
 if(e){let remove=action('Remove entry',()=>{if(!confirm('Remove this food from the diary?'))return;dialog.close();tab='diary';removeCard(e)},'danger wide');remove.style.marginTop='15px';body.append(remove)}
 else{
  if(state.custom.some(x=>x.id===f.id))body.append(action('Edit custom food',()=>openCustom('',f),'text-button wide'));
  body.append(action('Back to search',returnToSearch,'text-button wide'));
 }
}
function openCustom(query='',original=null){
 const code=original?.barcode||normalizeBarcode(query);
 modal(original?'Edit custom food':'Create custom food');body.innerHTML='<p class="result-note">Copy the nutrition from the package label. Leave unknown macros blank. Choose whether the label is per serving or per 100 grams.</p><form id="custom-form"><label class="form-field"><span>Food name</span><input id="custom-name" required maxlength="150" placeholder="Your food or recipe"></label><label class="form-field"><span>Nutrition basis</span><select id="basis"><option value="serving">Per serving</option><option value="100g">Per 100 g</option></select></label><label class="form-field"><span>Serving weight (g, optional)</span><input id="serving-grams" type="number" min="0.001" max="100000" step="any" inputmode="decimal" placeholder="From the package label"></label><label class="form-field"><span>Weight of 1 cup (g, optional)</span><input id="cup-grams" type="number" min="0.001" max="100000" step="any" inputmode="decimal" placeholder="Measured grams per cup"></label><label class="form-field"><span>Weight of 1 slice (g, optional)</span><input id="slice-grams" type="number" min="0.001" max="100000" step="any" inputmode="decimal" placeholder="Measured grams per slice"></label><div class="two"><label class="form-field"><span>Calories (Cal)</span><input id="n0" required type="number" min="0" max="100000" step="any" inputmode="decimal"></label><label class="form-field"><span>Protein (g)</span><input id="n1" type="number" min="0" max="100000" step="any" inputmode="decimal"></label><label class="form-field"><span>Carbs (g)</span><input id="n2" type="number" min="0" max="100000" step="any" inputmode="decimal"></label><label class="form-field"><span>Fat (g)</span><input id="n3" type="number" min="0" max="100000" step="any" inputmode="decimal"></label></div><button class="primary wide" type="submit">Save custom food</button></form>';
 if(code||original){
  const label=document.createElement('label');
  label.className='form-field';
  label.innerHTML='<span>Barcode</span><input id="custom-code" inputmode="numeric" pattern="[0-9]{8,14}" maxlength="14">';
  label.lastChild.value=code;
  $('#custom-name').parentElement.after(label);
 }
 const requireWeight=()=>{
  const field=$('#serving-grams');
  field.required=$('#basis').value==='serving'&&($('#cup-grams').value!==''||$('#slice-grams').value!=='');
  field.previousElementSibling.textContent=field.required?'Serving weight (g, required for measured portions)':'Serving weight (g, optional)';
 };
 $('#cup-grams').oninput=$('#slice-grams').oninput=$('#basis').onchange=requireWeight;
 if(original){
  $('#custom-name').value=original.name;
  $('#basis').value=original.basis;
  $('#serving-grams').value=original.portions.find(([u])=>u==='1 serving')?.[1]??'';
  $('#cup-grams').value=original.portions.find(([u])=>u==='1 cup')?.[1]??'';
  $('#slice-grams').value=original.portions.find(([u])=>u==='1 slice')?.[1]??'';
  original.n.forEach((v,i)=>$('#n'+i).value=v??'');
  $('#custom-form button').textContent='Save changes';
  body.querySelector('.result-note').textContent='Past entries stay unchanged.';
  requireWeight();
 }
 $('#custom-form').onsubmit=e=>{e.preventDefault();let food={id:original?.id??('custom:'+unique()),name:clean($('#custom-name').value),source:'Custom food',basis:$('#basis').value,n:LABELS.map((_,i)=>$('#n'+i).value===''?null:Number($('#n'+i).value)),portions:[]};if(!validFood(food)){toast('Check name and nutrition values.');return}if($('#serving-grams').value!==''){try{food=withServingWeight(food,Number($('#serving-grams').value))}catch(err){toast(err.message);return}}if($('#cup-grams').value)food.portions.push(['1 cup',Number($('#cup-grams').value)]);if($('#slice-grams').value)food.portions.push(['1 slice',Number($('#slice-grams').value)]);const barcode=$('#custom-code')?.value;
  if(barcode){
   if(!/[1-9]/.test(barcode)){toast('Enter a valid nonzero barcode.');return}
   food.barcode=barcode;
   if(state.custom.some(x=>x.id!==food.id&&foodKey(x)===foodKey(food))){alert('This barcode is already saved.');return}
  }
  if(original){
   const before=state,replace=x=>x.id===food.id?food:x;
   state={...state,custom:state.custom.map(replace),favorites:state.favorites.map(replace)};
   if(!save()){state=before;alert('Could not save custom food.');return}
   matchCache=null;render();openFood(food,null,lastPortions().get(food.id));return;
  }
  state.custom.unshift(food);
  if(!save()){state.custom.shift();alert('Could not save custom food.');return}
  matchCache=null;openFood(food)};
 body.append(original?action('Cancel',()=>openFood(original),'text-button wide'):action('Back to search',returnToSearch,'text-button wide'));
}
function downloadDiary(data,name='Food-Diary'){
 const clean=recoveryDiary(data);
 if(!clean){toast('No safely exportable diary found. Do not clear app data.');return false}
 const blob=new Blob([JSON.stringify(clean,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name+'-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
 return true;
}
function backup(){
 const data=saveOK?state:recoveryDiary(stored);
 if(downloadDiary(data,saveOK?'Food-Diary':'Food-Diary-Recovery')){
  if(saveOK){try{const now=new Date();localStorage.setItem(KEY_LAST_EXPORT,now.toISOString());const label=$('#backup-status');if(label)label.textContent='Last export requested: '+now.toLocaleString()}catch{}}
  toast(saveOK?'Backup download requested. Keep it somewhere safe.':'Recovery download requested. This file may require repair.');
 }
}
function checkpointBeforeRestore(){
 const prior=saveOK?recoveryDiary(state):recoveryDiary(stored);
 if(prior){
  if(!saveOK||['entries','favorites','custom','weights'].some(k=>prior[k]?.length)||!localStorage.getItem(KEY_RECOVERY))localStorage.setItem(KEY_RECOVERY,JSON.stringify(prior));
 }else if(stored){
  // An unreadable value might contain credentials; retain it on this device
  // only, never send it to the cloud or include it in an export.
  localStorage.setItem(KEY_RAW_RECOVERY,stored);
 }
}
function restoreDiary(next){
 if(link)throw Error('Disconnect sync before restoring a backup.');
 const verified=validateState(next);
 // Checkpoint then replace atomically. A quota error or competing tab
 // leaves the current diary and its in-memory records unchanged.
 if(localStorage.getItem(KEY)!==stored)throw Error('Diary changed in another tab. Reload first.');
 checkpointBeforeRestore();
 persist(verified,null);
 state=verified;saveOK=true;matchCache=null;
 clearWarning();
 render();settings();toast('Backup restored. Previous diary kept on this device.');
}
function settings(){
 modal('Settings');body.innerHTML='<div class="card"><h3>Private by design</h3><p>Diary entries, custom foods, favorites and weight logs live in this browser. Optional sync sends an encrypted copy to your Worker. The USDA key stays local. Online food lookups send only your search text to food databases. A lookup starts when you submit, or when no close local match is found after a short pause. Clearing site data can erase your diary; export backups.</p></div><div class="card"><h3>USDA branded search</h3><p>Offline search needs no key. Online branded search can use a free <a href="https://fdc.nal.usda.gov/api-guide/" target="_blank" rel="noopener">USDA API key</a> or the limited demo key. The key is saved on this device, not in backups or source code.</p><label class="form-field"><span>Personal key (optional)</span><input id="api-key" type="password" autocomplete="off" value="'+escape(apiKey()==='DEMO_KEY'?'':apiKey())+'"></label><button class="secondary wide" id="key-save">Save key locally</button></div><div class="card"><h3>Backup and restore</h3><p>Save an offline JSON backup or transfer it to another device. Restoring keeps a local recovery copy of the previous diary. Download backups separately; clearing app data erases local recovery too.</p><p id="backup-status"></p><div class="actions" style="margin-top:12px"><button class="secondary" id="export">Export JSON</button><button class="secondary" id="restore">Restore JSON</button></div><button class="secondary wide" id="recovery-export" hidden>Download previous diary</button><input type="file" accept=".json,application/json" id="import" hidden></div><div class="card"><h3>Install on iPhone</h3><p>Open the page in Safari, choose Share → Add to Home Screen → Open as Web App. Cached data is available offline after the first load on supported browsers.</p></div><div class="card"><h3>Data sources</h3><p><a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener">USDA FoodData Central</a> (CC0; SR Legacy 2018, Survey Foods 2021–23, Foundation Foods Oct 2026); <a href="https://world.openfoodfacts.org/" target="_blank" rel="noopener">Open Food Facts</a> (ODbL). Nutrition is approximate; verify packaged food on the label.</p></div>';
 syncSettings();
 $('#key-save').onclick=()=>{try{const k=$('#api-key').value.trim();if(k)localStorage.setItem(KEY_API,k);else localStorage.removeItem(KEY_API);searchCache.clear();requestTimes.fdc=[];toast('Key saved on this device')}catch{toast('This browser could not store the key.')}};
 const backupStatus=$('#backup-status'),recovery=$('#recovery-export');
 try{
  const date=localStorage.getItem(KEY_LAST_EXPORT);
  backupStatus.textContent=date?'Last export requested: '+new Date(date).toLocaleString():'No JSON export recorded on this device.';
  recovery.hidden=!localStorage.getItem(KEY_RECOVERY);
  if(localStorage.getItem(KEY_RAW_RECOVERY))backupStatus.textContent+=' An unreadable prior copy is retained locally for repair; it may contain pairing credentials and is not downloadable.';
 }catch{backupStatus.textContent='Device storage unavailable.'}
 recovery.onclick=()=>{try{
  if(downloadDiary(localStorage.getItem(KEY_RECOVERY),'Food-Diary-Previous'))toast('Recovery download requested.');
 }catch{toast('Could not open previous diary.') }};
 $('#export').onclick=backup;
 $('#restore').onclick=()=>link?alert('Disconnect sync before replacing the local diary.'):$('#import').click();
 $('#import').onchange=async e=>{
  const f=e.target.files?.[0];if(!f)return;
  try{
   if(f.size>25e6)throw Error('Backup is too large.');
   const s=validateState(JSON.parse(await f.text()));
   if(link)throw Error('Disconnect sync before restoring a backup.');
   if(confirm('Replace your current diary with '+s.entries.length+' food entries and '+s.weights.length+' weigh-ins from this backup? A local recovery copy will be kept.'))restoreDiary(s);
  }catch(err){toast(err.name==='QuotaExceededError'?'Not enough device storage to keep a recovery copy and restore. Current diary unchanged.':err.message||'Could not restore backup.')}
  finally{e.target.value=''}
 };
}
dialog.addEventListener('close',scheduleSync);
calendarDialog.addEventListener('close',scheduleSync);
window.addEventListener('online',scheduleSync);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleSync()});
window.addEventListener('storage',ev=>{
 if(ev.key!==KEY||!ev.newValue)return;
 try{
  const next=JSON.parse(ev.newValue);
  // A failed first write leaves stored === null, not an empty in-memory
  // diary. Compare against the same blank baseline used by pull/reload.
  const saved=stored?validateState(JSON.parse(stored)):blank();
  if(!saveOK||JSON.stringify(state)!==JSON.stringify(saved)){
   warning('Diary changed in another tab. Unsaved changes are still visible. Export a backup before reloading.');return;
  }
  if(modalOpen()){
   warning('Diary changed in another tab. Reload before editing.');return;
  }
  controller?.abort();state=validateState(next);stored=ev.newValue;link=next.sync??null;
  syncIndicator(link?.pending?'pending':'');
  matchCache=null;render();
 }catch{warning('Could not refresh this diary. Export a backup before reloading.')}
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDiaryDay()});
window.addEventListener('pageshow',refreshDiaryDay);
dialog.addEventListener('close',()=>setTimeout(refreshDiaryDay,0));
calendarDialog.addEventListener('close',()=>setTimeout(refreshDiaryDay,0));
setInterval(()=>{refreshDiaryDay();syncDiary()},60000);
scheduleSync();
$('#add-any').onclick=openSearch;
$('#settings-button').onclick=settings;document.querySelectorAll('.tabs [data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render();window.scrollTo(0,0)});
render();
fetch('./foods.json').then(r=>{if(!r.ok)throw Error('Dataset unavailable');return r.json()}).then(d=>{if(!Array.isArray(d)||d.length<10000)throw Error('Incomplete dataset');rows=d;$('.footer-note').hidden=true;if(dialog.open&&$('#search-results'))updateSearch()}).catch(()=>{$('#data-status').textContent='Offline library not loaded';warning('The USDA library could not load. Your existing diary and custom foods still work. Reload when online.','catalog')});
function reloadStateSaved(){
 try{
  const saved=stored?validateState(JSON.parse(stored)):blank();
  return saveOK&&JSON.stringify(saved)===JSON.stringify(state);
 }catch{return false}
}
if('serviceWorker' in navigator&&window.isSecureContext){
 const workers=navigator.serviceWorker;
 const version=Number(new URL(import.meta.url).searchParams.get('v'));
 let newer=false,lastCheck=Date.now(),reloadTimer;
 function applyUpdate(){
  clearTimeout(reloadTimer);
  if(!newer||document.hidden||modalOpen()||!saveOK||!navigator.onLine)return;
  if(controller||!$('#toast').hidden||document.querySelector('.diary-card.dragging')){
   reloadTimer=setTimeout(applyUpdate,1500);return;
  }
  if(!reloadStateSaved())return;
  reloadPage(()=>newer&&!document.hidden&&!modalOpen()&&navigator.onLine&&
   !controller&&$('#toast').hidden&&!document.querySelector('.diary-card.dragging')&&reloadStateSaved(),
   ()=>{reloadTimer=setTimeout(applyUpdate,1500)});
 }
 function checkVersion(){
  workers.controller?.postMessage('version');
 }
 workers.addEventListener('message',event=>{
  if(event.source===workers.controller&&event.data?.foodDiaryVersion>version){
   newer=true;applyUpdate();
  }
 });
 workers.addEventListener('controllerchange',checkVersion);
 dialog.addEventListener('close',()=>setTimeout(applyUpdate,300));
 calendarDialog.addEventListener('close',()=>setTimeout(applyUpdate,300));
 workers.register('./sw.js',{updateViaCache:'none'}).then(registration=>{
  checkVersion();
  function check(){
   if(document.hidden||!navigator.onLine)return;
   if(newer){applyUpdate();return}
   if(Date.now()-lastCheck<60000)return;
   lastCheck=Date.now();
   registration.update().catch(()=>{});
  }
  document.addEventListener('visibilitychange',check);
  window.addEventListener('online',check);
  setInterval(check,30*60000);
 }).catch(()=>{});
}

// Display confirmation only after a real reload, not on every app launch.
const RELOAD_MARKER='food-diary:reload-start';
function reloadPage(canReload,onCancel){
 const root=document.documentElement;
 if(root.classList.contains('reload-leaving'))return false;
 root.classList.remove('reload-arriving');
 root.classList.add('reload-leaving');
 setTimeout(()=>{
  // A user can open an editor or a save can fail during the fade.
  if(!canReload()){
   root.classList.remove('reload-leaving');
   onCancel();
   return;
  }
  try{sessionStorage.setItem(RELOAD_MARKER,String(Date.now()))}catch{}
  location.reload();
 },matchMedia('(prefers-reduced-motion: reduce)').matches?0:185);
 return true;
}
function showReloadFeedback(){
 let requested=false;
 try{
  const started=Number(sessionStorage.getItem(RELOAD_MARKER)||0);
  sessionStorage.removeItem(RELOAD_MARKER);
  requested=started>0&&Date.now()-started>=0&&Date.now()-started<30000;
 }catch{}
 const navigation=performance.getEntriesByType?.('navigation')?.[0];
 if(!requested&&(navigation?navigation.type!=='reload':performance.navigation?.type!==1))return;
 const notice=document.createElement('div');
 notice.id='reload-feedback';notice.setAttribute('role','status');
 notice.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l4 4L19 6"/></svg><span>Reloaded</span>';
 document.body.append(notice);
 setTimeout(()=>{notice.remove();document.documentElement?.classList.remove('reload-arriving')},1650);
}
showReloadFeedback();

// Reload the document on release. The normal startup path handles sync.
function enablePullRefresh(){
 const indicator=document.createElement('div');
 indicator.id='pull-refresh';
 indicator.role='status';
 indicator.hidden=true;
 indicator.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/></svg>';
 document.body.append(indicator);
 // Use finger travel for activation so screen height and pull speed
 // only affect the animation, never whether the gesture succeeds.
 const shell=$('.shell'),arrow=indicator.firstChild;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const threshold=110;
 let start=null,busy=false,settleTimer;
 function settle(){
  shell.classList.remove('pulling');shell.classList.add('settling');
  shell.style.removeProperty('--pull');
  indicator.classList.add('settling');
  clearTimeout(settleTimer);
  settleTimer=setTimeout(()=>{
   indicator.hidden=true;
   shell.classList.remove('settling');
   indicator.classList.remove('settling','ready');
  },reduced.matches?0:265);
 }
 function cancel(){
  if(start?.active)settle();
  start=null;
 }
 function release(){
  settle();
  if(!reloadStateSaved()){
   indicator.hidden=true;
   toast('Unsaved changes · reload skipped');
   return;
  }
  if(!navigator.onLine&&!navigator.serviceWorker?.controller){
   indicator.hidden=true;
   toast('Offline · reload unavailable');
   return;
  }
  busy=true;
  // Keep the spinner visible during navigation rather than fading it
  // immediately with the returning content.
  clearTimeout(settleTimer);
  setTimeout(()=>shell.classList.remove('settling'),reduced.matches?0:265);
  indicator.classList.remove('settling');
  indicator.classList.add('reloading');
  indicator.hidden=false;
  indicator.setAttribute('aria-label','Reloading');
  arrow.style.removeProperty('transform');
  arrow.style.opacity=1;
  const cancelReload=()=>{
   busy=false;indicator.classList.remove('reloading','ready');
   indicator.hidden=true;indicator.setAttribute('aria-label','Pull to reload');
   if(!reloadStateSaved())toast('Unsaved changes · reload skipped');
  };
  if(reloadPage(()=>!modalOpen()&&reloadStateSaved()&&
   (navigator.onLine||!!navigator.serviceWorker?.controller),cancelReload)===false)cancelReload();
 }
 document.addEventListener('touchstart',ev=>{
  cancel();
  if(busy||modalOpen()||scrollY>0||ev.touches.length!==1||window.visualViewport?.scale>1||
     ev.target.closest('input,select,textarea,.tabs,.toast'))return;
  const point=ev.touches[0];
  start={x:point.clientX,y:point.clientY,active:false,ready:false};
 },{passive:true});
 document.addEventListener('touchmove',ev=>{
  if(!start)return;
  if(ev.defaultPrevented||modalOpen()||scrollY>0||ev.touches.length!==1)return cancel();
  const point=ev.touches[0],dx=Math.abs(point.clientX-start.x),dy=point.clientY-start.y;
  if(!start.active&&Math.max(dx,Math.abs(dy))<7)return;
  if(dy<=0||dy<dx*1.05)return cancel();
  if(ev.cancelable)ev.preventDefault();
  if(!start.active){
   clearTimeout(settleTimer);
   shell.classList.remove('settling');
   indicator.classList.remove('settling');
   shell.classList.add("pulling");
   indicator.hidden=false;
   start.active=true;
  }
  // Approximate UIScrollView rubber-banding in CSS pixels.
  const height=window.innerHeight;
  const reveal=height*dy/(height*threshold/56+dy-threshold);
  const progress=Math.min(1,Math.max(0,(reveal-28)/28));
  start.ready=dy>=threshold;
  shell.style.setProperty('--pull',reveal+'px');
  indicator.style.height=reveal+'px';
  arrow.style.opacity=progress;
  arrow.style.transform='rotate('+(-90+135*progress)+'deg)';
  indicator.classList.toggle('ready',start.ready);
  indicator.setAttribute('aria-label',start.ready?'Release to reload':'Pull to reload');
 },{passive:false});
 document.addEventListener('touchcancel',cancel,{passive:true});
 document.addEventListener('touchend',ev=>{
  if(!start?.active)return cancel();
  if(ev.cancelable)ev.preventDefault();
  if(!start.ready||modalOpen()||scrollY>0)return cancel();
  start=null;
  release();
 },{passive:false});
}
enablePullRefresh();
