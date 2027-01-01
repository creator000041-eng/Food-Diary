import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {foodFromRow,portionView,options,isCup,nutrients} from '../core.mjs';

const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const source=app.slice(app.indexOf('function entryLabel('),app.indexOf('function itemRow('));
const fmt=(n,d=0)=>new Intl.NumberFormat('en-US',{maximumFractionDigits:d}).format(n);
const label=vm.runInNewContext(source+'\nentryLabel',{isCup,fmt});
const food={basis:'100g'};
const entry=(unit,qty,mult)=>({food,unit,qty,mult});
assert.equal(label(entry('1.0 Banana Peeled',1,110)),'1.0 Banana Peeled · 110 g');
assert.equal(label(entry('12 fl oz',1,354)),'12 fl oz · 354 g');
assert.equal(label(entry('12 fl oz',2,354)),'2 × 12 fl oz · 708 g');
assert.equal(label(entry('1/2 chicken breast with sauce',2,128)),'2 × 1/2 chicken breast with sauce · 256 g');
assert.equal(label(entry('0.5 cup',1,114)),'0.5 cup · 114 g');
assert.equal(label(entry('¼ cup',2,57)),'2 × ¼ cup · 114 g');
assert.equal(label(entry('1 cup, mashed',2,225)),'2 cups, mashed · 450 g');
assert.equal(label(entry('1 slice',.5,80)),'0.5 × 1 slice · 40 g');
assert.equal(label(entry('Grams',100,1)),'100 Grams');
assert.equal(label({...entry('Serving',2,1),food:{basis:'serving'}}),'2 Serving');

// Count the actual default serving labels implicated, not invented foods.
const rows=JSON.parse(fs.readFileSync(new URL('../foods.json',import.meta.url),'utf8'));
let count=0;
for(const row of rows){
 const f=foodFromRow(row),p=portionView(f),[unit,mult]=options(f)[p.index];
 if(!/^\d/.test(unit)||unit.startsWith('1 '))continue;
 count++;
 const text=label({food:f,unit,qty:p.qty,mult});
 assert.equal(text,unit+' · '+fmt(p.qty*mult,1)+' g');
 assert.ok(Number.isFinite(nutrients(f,p.qty,mult)[0]));
}
assert.ok(count>1000);
console.log('Portion labels passed: '+count+' actual count-bearing default portions plus fractional/multiple servings.');
