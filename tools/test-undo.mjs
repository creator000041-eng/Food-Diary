import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const source=app.slice(app.indexOf('function removeCard('),app.indexOf('function diaryCard('));
const a={id:'a',qty:1},b={id:'b',qty:1};
function fixture(){
 const state={entries:[a,b]},notice={children:[],hidden:false,append(n){this.children.push(n)}};
 let saves=0,allowSave=true;
 const remove=vm.runInNewContext(source+'\nremoveCard',{
  state,save:()=>{saves++;return allowSave&&new Set(state.entries.map(e=>e.id)).size===state.entries.length},
  render(){},toast(msg){notice.textContent=msg;notice.children=[];notice.hidden=false},
  $:()=>notice,action:(text,fn)=>({text,disabled:false,click:fn}),clearTimeout(){},setTimeout:()=>1,toastTimer:0,
  document:{elementFromPoint:()=>null}
 });
 assert.equal(remove(a),true);
 return {state,notice,saves:()=>saves,setSave:v=>allowSave=v};
}
{
 const {state,notice,saves}=fixture();
 // Sync can bring an ID back while the Undo button is still visible.
 const restored={id:'a',qty:3};state.entries=[restored,b];
 notice.children[0].click();
 assert.deepEqual(state.entries,[restored,b]);
 assert.equal(saves(),1,'no duplicate insert or unnecessary save');
}
{
 const {state,notice,setSave}=fixture();
 setSave(false);notice.children[0].click();
 assert.deepEqual(state.entries,[b],'failed undo must not alter current state');
 assert.equal(notice.children.length,1,'undo remains available after failed save');
 assert.equal(notice.children[0].disabled,false);
 setSave(true);notice.children[0].click();
 assert.equal(state.entries.length,2);
 assert.equal(state.entries[0],a);assert.equal(state.entries[1],b);
}
console.log('Undo tests passed: synced duplicate safety and retry after local save failure.');
