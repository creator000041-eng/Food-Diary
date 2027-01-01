import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {blank,validateState,makeWeight} from '../core.mjs';

const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const source=app.slice(app.indexOf("window.addEventListener('storage',ev=>{"),app.indexOf("document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDiaryDay()"));
const entry={id:'synthetic-entry',date:'2026-12-30',meal:'Breakfast',qty:1,mult:100,unit:'100 g',
 food:{id:'synthetic-food',name:'Synthetic test food',source:'Test fixture',basis:'100g',n:[100,1,2,3],portions:[]}};
const local={...blank(),entries:[entry]};
const remote={...blank(),weights:[makeWeight('2026-12-31',71,'kg')]};
function fixture(state=blank(),stored=null,{open=false,saveOK=true}={}){
 let listener,rendered=0,warningText='';
 const ctx=vm.createContext({
  window:{addEventListener:(type,fn)=>{assert.equal(type,'storage');listener=fn}},
  KEY:'diary',state,stored,saveOK,blank,validateState,link:null,controller:null,
  modalOpen:()=>open,warning:text=>warningText=text,matchCache:null,syncIndicator(){},render:()=>rendered++
 });
 vm.runInContext(source,ctx);
 const change=()=>listener({key:'diary',newValue:JSON.stringify(remote)});
 return {ctx,change,rendered:()=>rendered,warning:()=>warningText};
}
{
 // First local save can fail, leaving a nonempty in-memory diary with
 // no previous storage snapshot. An event must never replace it.
 const f=fixture(local,null);f.change();
 assert.equal(f.ctx.state,local,'unsaved first record must survive another tab writing');
 assert.equal(f.ctx.stored,null);
 assert.equal(f.rendered(),0);
 assert.match(f.warning(),/Export a backup before reloading/);
}
{
 const f=fixture();f.change();
 assert.equal(JSON.stringify(f.ctx.state),JSON.stringify(remote));
 assert.equal(f.rendered(),1);
}
{
 const f=fixture(local,JSON.stringify(blank()));f.change();
 assert.equal(f.ctx.state,local);assert.equal(f.rendered(),0);assert.match(f.warning(),/Export a backup/);
}
{
 const f=fixture(local,JSON.stringify(local));f.change();
 assert.equal(JSON.stringify(f.ctx.state),JSON.stringify(remote));assert.equal(f.rendered(),1);
}
{
 const f=fixture(local,JSON.stringify(local),{open:true});f.change();
 assert.equal(f.ctx.state,local);assert.equal(f.rendered(),0);
}
console.log('Cross-tab storage tests passed: first-write failure, clean adoption and open-editor protection.');
