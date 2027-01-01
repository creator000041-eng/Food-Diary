import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {normalizeBarcode,barcodeLookupTerms,canonicalQuery,fromFdc,fromOFF,matchBranded,searchLocal,suggestSearch,lookupCatalog} from '../core.mjs';

const rows=JSON.parse(fs.readFileSync(new URL('../foods.json',import.meta.url)));
const products=JSON.parse(fs.readFileSync(new URL('./usda-red-vines-fixture.json',import.meta.url))).map(fromFdc);
const red=matchBranded(products,'red vines')[0];
assert.equal(red.barcode,'041364162829');
for(const q of ['041364162829','0 41364 16282 9','041364-162829','0041364162829','00041364162829']){
 assert.equal(matchBranded(products,q)[0].id,red.id,q);
 assert.equal(searchLocal([],products,q)[0].id,red.id,q);
}
assert.equal(normalizeBarcode('vitamin B-12'),'');
assert.equal(normalizeBarcode('0 41364 16282 9'),'041364162829');
assert.deepEqual(barcodeLookupTerms('00041364162829','fdc'),['041364162829','00041364162829']);
assert.deepEqual(barcodeLookupTerms('0041364162829','off'),['0041364162829','041364162829']);
assert.deepEqual(barcodeLookupTerms('10413641628294','fdc'),['10413641628294']);
assert.deepEqual(barcodeLookupTerms('12345670','fdc'),['12345670']);
assert.deepEqual(barcodeLookupTerms('00000000','off'),[]);
assert.deepEqual(matchBranded([{...red,barcode:undefined}],'00000000'),[]);
assert.deepEqual(matchBranded(products,'041364162828'),[]);
for(const typed of ['red vines','red vens','coke zero','oreos'])assert.equal(searchLocal(rows,[],typed).length,0,typed);
assert.equal(suggestSearch('red vines',searchLocal(rows,[],'red vines')),'red vines');
assert.equal(suggestSearch('red vens',searchLocal(rows,[],'red vens')),'red vines');
assert.equal(suggestSearch('red wine',searchLocal(rows,[],'red wine')),'red wine');
assert.ok(searchLocal(rows,[],'cheerios').length);
assert.ok(!/dry mix/.test(searchLocal(rows,[],'blueberry muffin')[0].name));
assert.ok(!/omelet|sandwich/.test(searchLocal(rows,[],'egg whites')[0].name));

const off=fromOFF({code:'049000042566',product_name:'Coke Zero',brands:'Coca-Cola',nutriments:{'energy-kcal_100g':0,proteins_100g:0,carbohydrates_100g:0,fat_100g:0}});
assert.equal(matchBranded([off],'coke zero')[0].id,off.id);
const split={...red,id:'synthetic:split',barcode:undefined,name:'Original Red Twists',brand:'Red Vines'};
assert.ok(matchBranded([red,split],'red vines original red twists').some(x=>x.id===split.id));
const nos={...red,id:'synthetic:nos',barcode:undefined,name:'NOS Zero energy drink',brand:'The Coca-Cola Company'};
assert.deepEqual(matchBranded([nos],'coke zero'),[]);

// Try an equivalent padding only after a real miss; don't retry a transport failure.
{
 const calls=[],lookup=async(source,term,query)=>{calls.push([source,term,query]);return term==='0041364162829'?[red]:[]};
 assert.deepEqual(await lookupCatalog('fdc','0041364162829','0041364162829',false,lookup),[red]);
 assert.deepEqual(calls,[['fdc','041364162829','0041364162829'],['fdc','0041364162829','0041364162829']]);
 let count=0;
 await assert.rejects(lookupCatalog('fdc','0041364162829','0041364162829',false,async()=>{count++;throw Error('rate limit')}),/rate limit/);
 assert.equal(count,1);
}
{
 const attempts=[];
 await lookupCatalog('fdc','other brand','othr brand',true,async(source,term,query)=>{attempts.push([term,query]);return []});
 assert.deepEqual(attempts,[['other brand','other brand'],['othr brand','othr brand']]);
}

// Test real app coordinator without real network or private data.
const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const search=app.slice(app.indexOf('async function searchOnline(all=true){'),app.indexOf('function openFood(f,e=null,last=null){'));
async function simulate(q,mode,all=false){
 const calls=[];
 const context={clearTimeout(){},searchTimer:0,resolvedSearch:()=>q,onlineBusy:false,navigator:{onLine:true},searchStatus:'',normalizeBarcode,
 searchEpoch:0,searchText:q,updateSearch(){},onlineResults:[],canonicalQuery,rememberProducts(){},matchBranded,localMatches:()=>[],cachedProducts:()=>[],
 lookup(){},lookupCatalog:async(source)=>{calls.push(source);if(source==='fdc'&&mode==='fail')throw Error('unavailable');if(source==='fdc'&&mode==='hit'||source==='off')return [red];return []}};
 vm.createContext(context);
 await vm.runInContext(search+'\nsearchOnline('+all+')',context);
 return {calls,results:context.onlineResults,status:context.searchStatus};
}
assert.deepEqual((await simulate('red vines','miss')).calls,['fdc','off']);
assert.deepEqual((await simulate('red vines','fail')).calls,['fdc','off']);
assert.equal((await simulate('red vines','fail')).results[0].id,red.id);
assert.deepEqual((await simulate('red vines','hit')).calls,['fdc']);
assert.deepEqual((await simulate('041364162829','hit')).calls,['fdc','off']);
assert.deepEqual((await simulate('red vines','hit',true)).calls,['fdc','off']);
assert.deepEqual((await simulate('00000000','hit')).calls,[]);
console.log('Search reliability tests passed: exact formatted barcodes, branded product safeguards, provider fallback and retry behavior.');
