import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const src=app.slice(app.indexOf('const RELOAD_MARKER='),app.indexOf('// Reload the document on release.'));
function load(type,marker=0,{legacy,blocked=false}={}){
 const notices=[];let timer=null,consumed=0;
 vm.runInNewContext(src,{
  Date:{now:()=>100000},
  performance:{getEntriesByType:()=>type?[{type}]:[],navigation:{type:legacy}},
  sessionStorage:{getItem(){if(blocked)throw Error('Unavailable');return marker},removeItem(){consumed++}},
  document:{createElement:()=>({setAttribute(){},remove(){notices.pop()}}),body:{append:n=>notices.push(n)}},
  setTimeout(fn,ms){assert.equal(ms,1650);timer=fn}
 });
 return {notices,consumed,timer};
}
assert.equal(load('navigate').notices.length,0);
assert.equal(load('back_forward').notices.length,0);
assert.equal(load('navigate',50000).notices.length,0);
assert.equal(load('navigate',110000).notices.length,0);
for(const result of [load('reload'),load('navigate',99000),load(undefined,0,{legacy:1}),load('reload',0,{blocked:true})]){
 assert.equal(result.notices.length,1);
 assert.equal(result.notices[0].id,'reload-feedback');
 assert.match(result.notices[0].innerHTML,/Reloaded/);
 result.timer();
 assert.equal(result.notices.length,0);
}
assert.equal(load('navigate',99000).consumed,1);
console.log('Reload feedback tests passed: real refresh, pull fallback, normal navigation and cleanup.');
