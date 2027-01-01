import assert from 'node:assert/strict';
import fs from 'node:fs';
import {calendarDays,calendarJump,wheelDate,swipeIntent,swipeCommit,restoreTab,isSlice,sliceable,cupReferences,foodFromRow,validFood,nutrients,options,totals,validateState,blank,rankResults,foodHistory,searchLocal,fromFdc,fromOFF,shiftDay,matchBranded,needsBrandedLookup,editDistance,suggestSearch,scoreName,canonicalQuery,portionView,withServingWeight,validDisplayUnit,makeWeight,validWeight,weightGraph,weightValue,weightId,saveWeight,weightRangeStart,filterWeights,weightHistory,weightCurve} from '../core.mjs';
{
 const a={...fromFdc(JSON.parse(fs.readFileSync('tools/usda-red-vines-fixture.json'))[0]),name:'Test twists'};
 const b={...a,id:'off:12345670',barcode:'12345670'};
 const {counts,foods}=foodHistory([{food:b},{food:b},{food:a}]);
 assert.deepEqual(searchLocal([],foods,'test twists',5,counts),[b,a]);
 assert.deepEqual(searchLocal([],foods,'0'+a.barcode),[a]);
 assert.deepEqual(searchLocal([],foods,'12345671'),[]);
 assert.deepEqual(searchLocal([],[a,{...a,id:'other',barcode:'0'+a.barcode}],'test twists'),[a]);
 const plain={...a,barcode:undefined};
 assert.equal(searchLocal([],[plain,{...plain,id:'same'},{...plain,id:'different',portions:[]}],'test twists').length,2);
}
{
 const base=fromFdc(JSON.parse(fs.readFileSync('tools/usda-red-vines-fixture.json'))[0]);
 const exact={...base,id:'exact',name:'Twists',brand:'Other'};
 const regular={...base,id:'regular',name:'Twists, cherry',brand:'Example'};
 const familiar={...regular,id:'familiar',name:'Twists, lemon'};
 const other={...familiar,id:'other',brand:'Other'};
 const history=foodHistory([{food:regular},{food:regular}]);
 assert.deepEqual(rankResults([other,familiar,regular,exact],'twists',history),[exact,regular,familiar,other]);
 assert.equal(searchLocal([],[regular],'example')[0].id,'regular');
 assert.equal(rankResults([{...regular,name:'Apple chips'},{...exact,name:'Apple, raw'}],'apple',history)[0].id,'exact');
}
// Once intent is left, motion and release use horizontal travel only.
assert.equal(swipeIntent(3,4),'pending');
assert.equal(swipeIntent(18,6),'left');
assert.equal(swipeIntent(10,18),'native');
assert.equal(swipeIntent(-30,0),'native');
assert.equal(swipeCommit(160,160,400,0),true);
assert.equal(swipeCommit(84,84,400,.9),true);
assert.equal(swipeCommit(84,84,400,0),false);
assert.equal(swipeCommit(160,180,400,1),false);
assert.equal(swipeCommit(70,70,280,0),false);
assert.equal(calendarJump('2024','2'),'2024-02-01');
assert.equal(calendarJump(2045,12),'2045-12-01');
for(const [year,month] of [[999,1],[10000,1],[2024,0],[2024,13],['foo',1],[2024.5,9]])assert.equal(calendarJump(year,month),null);
assert.equal(calendarDays(2024,2),29);
assert.equal(calendarDays(2025,2),28);
assert.equal(calendarDays(2026,12),31);
assert.equal(wheelDate(2024,2,31),'2024-02-29');
assert.equal(wheelDate(2025,2,31),'2025-02-28');
assert.equal(wheelDate(2026,12,1),'2026-12-01');
for(const tab of ['diary','history','foods'])assert.equal(restoreTab(tab,'diary'),tab);
assert.equal(restoreTab('weight','diary'),'history');
assert.equal(restoreTab('invalid','weight'),'history');
assert.equal(restoreTab(null,undefined),'diary');
const rows=JSON.parse(fs.readFileSync('foods.json','utf8'));
assert.equal(rows.length,13588);
assert.ok(rows.every(r=>validFood(foodFromRow(r))));
const banana=foodFromRow(rows.find(r=>r[0]===173944));assert.equal(banana.n[0],89);assert.equal(nutrients(banana,118,1)[0],105.02);
const medium=options(banana).find(o=>o[0].startsWith('1 medium'));assert.equal(medium[1],118);assert.equal(nutrients(banana,1,medium[1])[0],105.02);
const custom={id:'custom:x',name:'Test label',source:'Custom food',basis:'serving',n:[120,4,20,null],portions:[]};
assert.deepEqual(nutrients(custom,2,1),[240,8,40,null]);
const entry={id:'a',date:'2026-12-29',meal:'Breakfast',food:custom,qty:2,mult:1,unit:'Serving'};
const state={...blank(),entries:[entry],favorites:[banana],custom:[custom]};
assert.deepEqual(validateState(JSON.parse(JSON.stringify(state))),state);assert.deepEqual(totals(state.entries),{out:[240,8,40,0],incomplete:[false,false,false,true]});
assert.throws(()=>validateState({...state,entries:[{...entry,qty:-1}]}));
assert.throws(()=>validateState({...state,entries:[{...entry,date:'2026-02-31'}]}));assert.throws(()=>nutrients(custom,0,1));
// Old backups migrate without losing the food diary.
const oldBackup={version:1,entries:[entry],favorites:[banana],custom:[custom]};
assert.deepEqual(validateState(oldBackup),state);
const w1=makeWeight('2026-12-01',150,'lb'),w2=makeWeight('2026-12-03',151,'lb'),w3=makeWeight('2026-12-09',70,'kg');
assert.equal(w1.id,weightId(w1.date));
assert.equal(w1.kg,150*0.45359237);
assert.ok(Math.abs(weightValue(w1.kg,'lb')-150)<1e-9);
assert.equal(weightValue(w3.kg,'kg'),70);
assert.ok(validWeight(w1));
assert.throws(()=>makeWeight('2026-02-31',150,'lb'));
assert.throws(()=>makeWeight('2026-12-09',-1,'kg'));
assert.throws(()=>makeWeight('2026-12-09',NaN,'kg'));
assert.throws(()=>makeWeight('2026-12-09',150,'invalid'));
// Regression: start with a current weigh-in, open Add, and save an older
// date. The current reading must survive unchanged.
assert.deepEqual(saveWeight([w3],w1),[w3,w1]);
assert.throws(()=>saveWeight([w3],{...w3,kg:71}));
assert.deepEqual(saveWeight([w3,w1],{...w3,kg:71},{replace:true}),[w1,{...w3,kg:71}]);
assert.deepEqual(saveWeight([w3,w1],{...w3,kg:71},{editId:w3.id}),[w1,{...w3,kg:71}]);
assert.throws(()=>saveWeight([w3],w1,{editId:w3.id}));
assert.deepEqual(saveWeight([w3],w1,{editId:w3.id,move:true}),[w1]);
assert.throws(()=>saveWeight([w3,w1],w1,{editId:w3.id,move:true}));
assert.deepEqual(saveWeight([w3,w1],w1,{editId:w3.id,move:true,replace:true}),[w1]);
const weighted={...state,weights:[w1,w2,w3]};
assert.deepEqual(validateState(JSON.parse(JSON.stringify(weighted))),weighted);
assert.throws(()=>validateState({...weighted,weights:[w1,w1]}));
assert.throws(()=>validateState({...weighted,weights:[{...w1,kg:0}]}));
assert.equal(weightGraph([]),null);
const solo=weightGraph([w1]);assert.equal(solo.points[0].x,.5);assert.ok(Number.isFinite(solo.points[0].y));
const graph=weightGraph([w3,w1,w2]);
assert.deepEqual(graph.series.map(w=>w.date),[w1.date,w2.date,w3.date]);
assert.deepEqual(graph.points.map(p=>p.x),[0,.25,1]);
assert.ok(graph.points.every(p=>p.y>=0&&p.y<=1));
// Time-range changes never change saved measurements or the history list.
const rangeWeights=['2025-11-01','2026-04-01','2026-07-01','2026-10-01','2026-12-31'].map((d,i)=>makeWeight(d,150+i,'lb'));
assert.equal(weightRangeStart('3m','2026-12-31'),'2026-09-30');
assert.equal(weightRangeStart('6m','2026-12-31'),'2026-06-30');
assert.equal(weightRangeStart('year','2024-02-29'),'2023-02-28');
assert.deepEqual(['3m','6m','year','all'].map(r=>filterWeights(rangeWeights,r,'2026-12-31').length),[2,3,4,5]);
assert.deepEqual(weightHistory(rangeWeights).map(w=>w.date),['2026-12-31','2026-10-01','2026-07-01']);
assert.equal(weightHistory(rangeWeights,'lb',true).length,5);
const zigzag=[{x:0,y:0.3},{x:.1,y:.8},{x:.55,y:.6},{x:1,y:.1}];
const segments=weightCurve(zigzag);assert.equal(segments.length,3);
for(const [i,seg] of segments.entries()){
 assert.deepEqual(seg.start,zigzag[i]);assert.deepEqual(seg.end,zigzag[i+1]);
 for(const p of [seg.c1,seg.c2]){
  assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y));
  assert.ok(p.x>=seg.start.x&&p.x<=seg.end.x);
  assert.ok(p.y>=Math.min(seg.start.y,seg.end.y)&&p.y<=Math.max(seg.start.y,seg.end.y));
 }
}
assert.deepEqual(weightCurve([]),[]);

assert.equal(shiftDay('2026-12-31',1),'2027-01-01');
for(const q of ['banana','chicken breast','peanut butter','yogurt','white rice','cheerios','scrambled egg']){const started=performance.now(),hits=searchLocal(rows,[],q);assert.ok(hits.length>0,q);console.log(q,'→',hits[0].name,'('+Math.round(performance.now()-started)+'ms)')}
const sample=JSON.parse(fs.readFileSync('tools/usda-branded-fixture.json','utf8'));const fdc=fromFdc(sample);assert.ok(validFood(fdc));assert.equal(fdc.n[0],359);assert.equal(fdc.n[1],12.8);
assert.equal(fromOFF({code:'123456789',product_name:'Test label',nutriments:{'energy-kcal_100g':200,proteins_100g:5,carbohydrates_100g:25,fat_100g:7}}).n[0],200);
assert.equal(fromOFF({code:'123',product_name:'No nutrition',nutriments:{}}),null);
assert.equal(needsBrandedLookup(searchLocal(rows,[],'red vines'),'red vines'),true);
assert.equal(needsBrandedLookup(searchLocal(rows,[],'banana'),'banana'),false);
const redVines=JSON.parse(fs.readFileSync('tools/usda-red-vines-fixture.json','utf8')).map(fromFdc);
const matches=matchBranded(redVines,'red vines');
assert.equal(matches.length,4);
assert.equal(matches[0].id,'usda:2047069');
assert.equal(matches[0].portions[0][0],'1 serving (4 TWISTS)');
assert.equal(nutrients(matches[0],1,40)[0],140);
assert.equal(matchBranded([matches[0],{...matches[0],id:'off:test',barcode:'0'+matches[0].barcode}], 'red vines').length,1);
assert.equal(matchBranded(matches,'041364162829').length,1);
assert.equal(fromOFF({code:'123',product_name:'Invalid candy',nutriments:{'energy-kcal_100g':1111}}),null);

assert.equal(editDistance('chikcen','chicken',1),1); // swapped letters
assert.equal(editDistance('bannana','banana',1),1); // insertion
for(const [typed,expected] of [['peenut butter','peanut butter'],['cherrios','cheerios'],['bannana','banana'],['chikcen breast','chicken breast'],['peanutbutter','peanut butter'],['ice crem','ice cream'],['doritto nacho','doritos nacho']]){
 const hits=searchLocal(rows,[],typed);assert.ok(hits.length,typed);
 assert.equal(suggestSearch(typed,hits),expected,typed);
 assert.ok(hits.slice(0,3).some(f=>scoreName(f.name,expected)>=0),typed);
 console.log('Typo',typed,'→',expected,'→',hits[0].name);
}
assert.equal(suggestSearch('red vines',searchLocal(rows,[],'red vines')),'red vines');
assert.equal(suggestSearch('red vens',searchLocal(rows,[],'red vens')),'red vines');
assert.equal(suggestSearch('redvins',searchLocal(rows,[],'redvins')),'red vines');
assert.equal(suggestSearch('red wine',searchLocal(rows,[],'red wine')),'red wine');
assert.equal(canonicalQuery('coke zero'),'coca cola zero sugar');
assert.equal(canonicalQuery("Coke Zero Sugar Cherry"),"coca cola zero sugar cherry");
assert.equal(canonicalQuery("Reese’s cups"),"reeses cups");
assert.equal(suggestSearch("redvins twists"),"red vines twists");
assert.equal(suggestSearch("red vines twists"),"red vines twists");
assert.equal(canonicalQuery("mtn dew zero"),"mountain dew zero");
assert.equal(matchBranded([...matches].reverse(),"red vines original red twists")[0].id,"usda:2047069");
assert.equal(needsBrandedLookup(searchLocal(rows,[],'coke zero'),'coke zero'),true);
assert.equal(needsBrandedLookup(searchLocal(rows,[],'banana'),'banana'),false);
assert.equal(searchLocal(rows,[],'zzzzqq').length,0);
assert.equal(searchLocal(rows,[],'041364162829').length,0);
assert.equal(matchBranded(matches,'red vinees').some(f=>f.id==='usda:2047069'),true);
assert.equal(matchBranded(matches,'041364162828').length,0); // never correct a barcode

const red=matches[0];
for(const [mode,expected,label] of [['serving',140,'serving'],['g',3.5,'g'],['oz',99.2233309375,'oz'],['100g',350,'100 g']]){
 const p=portionView(red,mode);assert.equal(p.label,label);
 assert.ok(Math.abs(nutrients(red,p.qty,p.mult)[0]-expected)<1e-8,mode);
 assert.equal(options(red)[p.index][1],p.mult);
}
assert.equal(portionView(banana).mult,118);
assert.equal(portionView({...banana,portions:[]},'serving').label,'100 g');
assert.equal(portionView(custom,'oz').fallback,true);
assert.equal(portionView(custom,'oz').label,'serving');
const measured=withServingWeight(custom,40);
assert.deepEqual(nutrients(measured,1,40),custom.n);
assert.equal(nutrients(measured,1,1)[0],3);
assert.equal(portionView(measured,'serving').label,'serving');
assert.throws(()=>withServingWeight(custom,0));
assert.equal(validDisplayUnit('bad'),false);
assert.ok(validDisplayUnit('cup'));
for(const [,id,g] of cupReferences){
 const record=rows.find(r=>r[0]===id);
 assert.ok(record[7].some(([n,w])=>n.startsWith('1 cup')&&w===g),'Check cup reference '+id);
}
const noPortions=name=>({...banana,name,portions:[]});
const cooked=noPortions('Cooked white rice');
assert.equal(portionView(cooked,'cup').mult,158);
assert.match(portionView(cooked,'cup').detail,/estimated/);
assert.equal(portionView(cooked,'serving').label,'100 g');
assert.equal(portionView(noPortions('dry white rice'),'cup').mult,185);
assert.equal(portionView(noPortions('peanut butter'),'cup').mult,258);
assert.equal(portionView(noPortions('peanut butter cookies'),'cup').fallback,true);
assert.equal(portionView({...custom,name:'Milk'},'cup').fallback,true);
const spoonFood=foodFromRow(rows.find(r=>r[1]==='Agave liquid sweetener'));
assert.equal(portionView(spoonFood,'cup').mult,320);
assert.equal(portionView({...spoonFood,portions:[['1 serving (1 tablespoon)',20]]},'cup').mult,320);
assert.equal(portionView({...spoonFood,portions:[['1 oz',28]]},'cup').fallback,true);
assert.doesNotMatch(portionView({...banana,name:'Milk'},'cup').detail,/estimated/);
assert.equal(portionView(red,'cup').fallback,true);
assert.equal(portionView(custom,'cup').fallback,true);
assert.equal(portionView(measured,'cup').fallback,true);
assert.equal(portionView(banana,'cup').mult,225);
assert.ok(options(banana).some(([name,g])=>name==='1 cup, sliced'&&g===150));
const halfCup=foodFromRow(rows.find(r=>r[1]==='Abiyuch, raw'));
assert.equal(portionView(halfCup,'cup').mult,228);
assert.equal(portionView(halfCup,'serving').mult,114);
for(const label of ['1/2 cup','½ cup','0.5 cup (114 g)']){
 const labelled={...halfCup,portions:[['1 serving ('+label+')',114]]};
 assert.equal(portionView(labelled,'cup').mult,228);
}
for(const label of ['0 cup','1 package 2 cups','1 cup, dry, yields','1 serving (makes 1 cup)']){
 assert.ok(portionView({...halfCup,portions:[[label,114]]},'cup').fallback);
}
for(const r of rows){
 const f=foodFromRow(r),view=portionView(f,'cup');
 if(!view.fallback){
  assert.equal(options(f)[view.index][1],view.mult);
  assert.ok(view.mult>0&&Number.isFinite(nutrients(f,1,view.mult)[0]));
 }
}
// Slices use only the food's own recorded weight, not a guessed recipe.
const applePie=foodFromRow(rows.find(r=>r[0]===2707995));
const appleRecipe=foodFromRow(rows.find(r=>r[0]===175012));
assert.equal(searchLocal(rows,[],'apple pie')[0].id,applePie.id);
assert.equal(searchLocal(rows,[],'pumpkin pie')[0].id,'usda:2708011');
assert.match(searchLocal(rows,[],'pie filling')[0].name,/filling/i);
assert.equal(portionView(applePie,'slice').mult,150);
assert.equal(portionView(applePie,'serving').mult,150);
assert.equal(portionView(appleRecipe,'slice').mult,155);
assert.ok(options(appleRecipe).some(([name,g])=>isSlice(name)&&g===155));
assert.equal(portionView({...applePie,portions:[['1 serving (2 slices)',100]]},'slice').mult,50);
assert.equal(portionView({...applePie,portions:[]},'slice').fallback,true);
assert.equal(portionView(custom,'slice').fallback,true);
assert.ok(!sliceable('Apple pie filling'));
assert.ok(portionView(foodFromRow(rows.find(r=>r[0]===171845)),'slice').fallback);
for(const r of rows){const f=foodFromRow(r),p=portionView(f,'slice');if(!p.fallback){assert.equal(options(f)[p.index][1],p.mult);assert.ok(p.mult>0&&isSlice(options(f)[p.index][0]))}}
for(const path of ['index.html','style.css','core.mjs','app.mjs','foods.json','manifest.webmanifest','sw.js','icon-192.png','icon-512.png'])assert.ok(fs.statSync(path).size>0);
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('style.css','utf8'),worker=fs.readFileSync('sw.js','utf8'),app=fs.readFileSync('app.mjs','utf8');
assert.ok(css.includes('color-scheme:dark'));
assert.ok(css.includes('dialog.search-mode[open]'));
assert.ok(css.includes('#search-scroll{flex:1 1 0;min-height:0;overflow-y:auto'));
assert.ok(app.includes('visualViewport'));
assert.ok(app.includes('tab=savedTab()'));
assert.ok(app.includes('rememberTab(tab)'));
assert.ok(!html.includes('data-tab="weight"'));
assert.ok(app.indexOf('id="weight-section"')<app.indexOf('Calorie history'));

assert.ok(app.includes("$('#log-weight').onclick=()=>openWeight();"));
assert.ok(app.includes('search-display-unit'));
assert.ok(!/['\x22>]\s*kcal\b/i.test(app));
for(const asset of ['app.mjs','style.css','manifest.webmanifest']){const path=html.match(new RegExp('(?:src|href)="(\\./'+asset.replace('.','\\.')+'\\?v=\\d+)"'))?.[1];assert.ok(path&&worker.includes(path),asset)}
// The header, installed app and manifest share versioned artwork.
const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8'));
for(const icon of manifest.icons){
 const file=icon.src.split('?')[0],png=fs.readFileSync(file);
 const [width,height]=icon.sizes.split('x').map(Number);
 assert.equal(png.readUInt32BE(16),width);assert.equal(png.readUInt32BE(20),height);
 assert.ok(worker.includes(icon.src),icon.src);
}
const touchIcon=fs.readFileSync('apple-touch-icon.png');
assert.equal(touchIcon.readUInt32BE(16),180);assert.equal(touchIcon.readUInt32BE(20),180);
const touchPath=html.match(/href="(\.\/apple-touch-icon\.png\?v=\d+)"/)?.[1];assert.ok(touchPath&&worker.includes(touchPath));
const markPath=html.match(/src="(\.\/icon\.svg\?v=\d+)"/)?.[1];assert.ok(markPath&&worker.includes(markPath));
console.log('All nutrition scaling, data validation, database search, verified USDA duplicate handling and packaging tests passed.');
await import('./test-sync.mjs');

await import('./test-swipe.mjs');

await import('./test-reload.mjs');

await import('./test-pull.mjs');

await import('./test-backup.mjs');

await import('./test-worker.mjs');
await import('./test-scanner.mjs');

await import('./test-search.mjs');

await import('./test-date-rollover.mjs');

await import('./test-undo.mjs');

await import('./test-storage-event.mjs');

await import('./test-warnings.mjs');

await import('./test-portion-labels.mjs');

await import('./test-offline.mjs');

await import('./test-date-wheel.mjs');

await import('./test-reload-race.mjs');
