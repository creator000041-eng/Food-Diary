import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const src=app.slice(app.indexOf('let followToday=true,seenToday=date;'),app.indexOf('function dayEntries(d=date)'));
let current='2026-12-31',open=false,rendered=0;
const context=vm.createContext({date:current,today:()=>current,validDate:()=>true,
 document:{hidden:false,querySelector:()=>null},modalOpen:()=>open,render:()=>rendered++});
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
assert.ok(app.includes("modal('Add food',true,date)"));
assert.ok(app.includes("modal(e?'Edit logged food':'Add to diary',false,e?.date??date)"));
console.log('Date context and local rollover tests passed: Today follows midnight; historical/open editor selection stays put.');
