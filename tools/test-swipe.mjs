import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {swipeIntent,swipeCommit} from '../core.mjs';

// Exercise the actual card's registered touch handlers without a device.
const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const source=app.slice(app.indexOf('function diaryCard('),app.indexOf('function copyFoods('));
function node(){
 const classes=new Set(),listeners=new Map();
 return {children:[],listeners,clientWidth:400,offsetHeight:70,
  classList:{add:(...names)=>names.forEach(n=>classes.add(n)),remove:(...names)=>names.forEach(n=>classes.delete(n)),
   contains:n=>classes.has(n),toggle:(n,v)=>v?classes.add(n):classes.delete(n)},
  style:{transform:'',removeProperty(k){this[k]=''}},
  append(...children){this.children.push(...children)},
  setAttribute(){},setPointerCapture(){},addEventListener(type,fn,options){listeners.set(type,{fn,options})}
 };
}
function fixture(){
 const row=node(),entry={food:{name:'Synthetic'},qty:1,mult:1};
 let removed=0;
 const make=vm.runInNewContext(source+'\ndiaryCard',{document:{createElement:node},itemRow:()=>row,
  entryLabel:()=>'',fmt:String,nutrients:()=>[1],swipeIntent,swipeCommit,
  removeCard:()=>{removed++;return true}});
 const card=make(entry);card.parentNode={querySelectorAll:()=>[card]};
 function touch(type,x,y,time,{cancelable=true,multi=false}={}){
  const p={identifier:9,clientX:x,clientY:y};
  const touches=type==='touchend'||type==='touchcancel'?[]:multi?[p,{identifier:10}]:[p];
  const ev={touches,changedTouches:[p],timeStamp:time,cancelable,defaultPrevented:false,
   preventDefault(){assert.equal(cancelable,true);this.defaultPrevented=true}};
  row.listeners.get(type).fn(ev);return ev;
 }
 assert.equal(row.listeners.get('touchmove').options.passive,false);
 return {row,card,touch,removed:()=>removed};
}
{
 const {row,card,touch,removed}=fixture();
 touch('touchstart',300,100,0);
 assert.equal(touch('touchmove',280,102,30).defaultPrevented,true);
 assert.equal(touch('touchmove',130,104,250).defaultPrevented,true);
 assert.equal(card.classList.contains('ready'),true);
 for(const [i,y] of [270,40,410].entries()){
  assert.equal(touch('touchmove',130,y,500+i*100).defaultPrevented,true);
  assert.equal(row.style.transform,'translateX(-170px)');
  assert.equal(card.classList.contains('ready'),true);
 }
 assert.equal(touch('touchend',130,410,1100).defaultPrevented,true);
 assert.equal(removed(),1);
}
{
 const {row,touch,removed}=fixture();
 touch('touchstart',300,100,0);
 assert.equal(touch('touchmove',298,130,40).defaultPrevented,false);
 assert.equal(touch('touchmove',100,180,160).defaultPrevented,false);
 touch('touchend',100,180,200);
 assert.equal(row.style.transform,'');assert.equal(removed(),0);
}
{
 const {row,card,touch,removed}=fixture();
 touch('touchstart',300,100,0);touch('touchmove',130,102,250);
 touch('touchmove',165,220,400);
 assert.equal(row.style.transform,'translateX(-135px)');
 assert.equal(card.classList.contains('ready'),false);
 touch('touchend',165,220,500);
 assert.equal(removed(),0);assert.equal(row.style.transform,'');
}
{
 const {row,touch,removed}=fixture();
 touch('touchstart',300,100,0);touch('touchmove',130,102,250);
 touch('touchcancel',130,102,300);
 assert.equal(row.style.transform,'');assert.equal(removed(),0);
}
{
 const {row,touch,removed}=fixture();
 touch('touchstart',300,100,0);
 assert.equal(touch('touchmove',130,102,250,{cancelable:false}).defaultPrevented,false);
 touch('touchend',130,102,300);
 assert.equal(row.style.transform,'');assert.equal(removed(),0);
}
// An asynchronous render can detach the row before the release event.
{
 const {row,card,touch,removed}=fixture();
 touch('touchstart',300,100,0);touch('touchmove',130,102,250);
 card.isConnected=false;card.parentNode=null;
 touch('touchend',130,102,300);
 assert.equal(row.style.transform,'');assert.equal(removed(),0);
}
{
 const {row,touch,removed}=fixture();
 touch('touchstart',300,100,0);touch('touchmove',130,102,250);
 touch('touchmove',130,102,300,{multi:true});touch('touchend',130,102,350);
 assert.equal(row.style.transform,'');assert.equal(removed(),0);
}
console.log('Swipe gesture tests passed: horizontal lock, vertical scroll, reversal, cancellation, detachment and multi-touch.');
