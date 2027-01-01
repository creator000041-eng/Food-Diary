import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {validDate} from '../core.mjs';

const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const src=app.slice(app.indexOf('// Follow the local day only'),app.indexOf('function dayEntries(d=date)'));
let current='2026-12-31',open=false,rendered=0;
const session=new Map(),storage={getItem:key=>session.get(key)??null,setItem:(key,v)=>session.set(key,v)};
const context=vm.createContext({date:current,today:()=>current,validDate,
 sessionStorage:storage,document:{hidden:false,querySelector:()=>null},modalOpen:()=>open,render:()=>rendered++});
vm.runInContext(src,context);
const selected=()=>vm.runInContext('date',context);
const refresh=()=>vm.runInContext('refreshDiaryDay()',context);
assert.equal(refresh(),false);
open=true;current='2027-01-01';
assert.equal(refresh(),false);assert.equal(selected(),'2026-12-31');
open=false;assert.equal(refresh(),true);assert.equal(selected(),'2027-01-01');
vm.runInContext("selectDiaryDate('2026-12-30')",context);
current='2027-01-02';assert.equal(refresh(),true);assert.equal(selected(),'2026-12-30');
vm.runInContext("selectDiaryDate('2027-01-02')",context);
context.document.hidden=true;current='2027-01-03';assert.equal(refresh(),false);
context.document.hidden=false;assert.equal(refresh(),true);assert.equal(selected(),'2027-01-03');
assert.equal(rendered,3);
function reload(storage=undefined){
 const ctx=vm.createContext({date:current,today:()=>current,validDate,sessionStorage:storage??{getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}}});
 vm.runInContext(src,ctx);
 return ctx;
}
vm.runInContext("selectDiaryDate('2026-12-30')",context);
let next=reload(storage);
assert.equal(vm.runInContext('date',next),'2026-12-30','reload must preserve explicitly selected historical date');
vm.runInContext("selectDiaryDate('2027-01-03')",next);
current='2027-01-04';
next=reload(storage);
assert.equal(vm.runInContext('date',next),current,'reload after midnight should follow Today');
assert.equal(vm.runInContext('date',reload()),current,'blocked session storage must not prevent startup');
assert.equal(vm.runInContext('date',reload({getItem:()=>null})),current,'new session starts Today');
assert.equal(vm.runInContext('date',reload({getItem:()=> '2026-02-30'})),current,'invalid stored date is ignored');

assert.ok(app.includes("modal('Add food',true,date)"));
assert.ok(app.includes("modal(e?'Edit logged food':'Add to diary',false,e?.date??date)"));
assert.ok(app.includes("modal('Copy foods',false,date)"));
console.log('Date context, session reload and local rollover tests passed: Today follows midnight; historical/open editor selection stays put.');
