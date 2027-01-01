import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const start=app.indexOf('const RELOAD_MARKER=');
const src=app.slice(start,app.indexOf('function showReloadFeedback()',start));
function fixture(reduced=false){
 const classes=new Set(),storage=new Map();
 let scheduled,reloads=0,cancels=0,allowed=true;
 const ctx=vm.createContext({
  document:{documentElement:{classList:{contains:k=>classes.has(k),add:k=>classes.add(k),remove:k=>classes.delete(k)}}},
  sessionStorage:{setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  setTimeout:(fn,ms)=>{scheduled={fn,ms}},
  matchMedia:()=>({matches:reduced}),location:{reload(){reloads++}},
  canReload:()=>allowed,onCancel:()=>cancels++
 });
 vm.runInContext(src,ctx);
 return {start:()=>vm.runInContext('reloadPage(canReload,onCancel)',ctx),disallow:()=>{allowed=false},allow:()=>{allowed=true},finish:()=>scheduled.fn(),reads:()=>({reloads,cancels,leaving:classes.has('reload-leaving'),marker:storage.size,delay:scheduled.ms})};
}
let f=fixture();
f.start();
f.disallow(); // editor opens or local data changes during fade
f.finish();
assert.deepEqual(f.reads(),{reloads:0,cancels:1,leaving:false,marker:0,delay:185});
f.allow();f.start();f.finish();
assert.deepEqual(f.reads(),{reloads:1,cancels:1,leaving:true,marker:1,delay:185});
f=fixture(true);
f.start();f.finish();
assert.deepEqual(f.reads(),{reloads:1,cancels:0,leaving:true,marker:1,delay:0});
f=fixture();
assert.equal(f.start(),true);
assert.equal(f.start(),false);
f.finish();
assert.equal(f.reads().reloads,1);
console.log('Reload race tests passed: delayed guard, cancellation, retry, one reload, reduced motion.');
