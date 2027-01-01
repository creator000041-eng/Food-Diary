import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const source=app.slice(app.indexOf('function enablePullRefresh(){'));
function surface(){
 const classes=new Set(),attrs=new Map();
 return {attrs,classList:{add:(...keys)=>keys.forEach(k=>classes.add(k)),remove:(...keys)=>keys.forEach(k=>classes.delete(k)),toggle:(k,on)=>on?classes.add(k):classes.delete(k),contains:k=>classes.has(k)},
  style:{setProperty(){},removeProperty(){}},setAttribute(k,v){attrs.set(k,v)}};
}
function fixture(){
 const indicator=surface(),shell=surface(),listeners=new Map();
 indicator.firstChild=surface();let reloads=0;
 vm.runInNewContext(source,{
  document:{createElement:()=>indicator,body:{append(){}},addEventListener:(type,fn)=>listeners.set(type,fn)},
  $:()=>shell,matchMedia:()=>({matches:false}),modalOpen:()=>false,
  scrollY:0,window:{innerHeight:800,visualViewport:{scale:1}},
  navigator:{onLine:true},saveOK:true,stored:null,state:{},blank:()=>({}),
  reloadPage:()=>reloads++,toast:()=>{},setTimeout:()=>1,clearTimeout:()=>{}
 });
 function touch(type,x,y,claimed=false){
  const point={clientX:x,clientY:y};
  const ev={touches:type==='touchend'?[]:[point],target:{closest:()=>null},cancelable:true,defaultPrevented:claimed,preventDefault(){this.defaultPrevented=true}};
  listeners.get(type)(ev);
 }
 return {indicator,touch,reloads:()=>reloads};
}
for(const [distance,expected] of [[76,0],[109,0],[110,1],[150,1]]){
 const {indicator,touch,reloads}=fixture();
 touch('touchstart',100,100);touch('touchmove',100,100+distance);
 assert.equal(indicator.classList.contains('ready'),Boolean(expected));
 assert.equal(indicator.attrs.get('aria-label'),expected?'Release to reload':'Pull to reload');
 touch('touchend',100,100+distance);
 assert.equal(reloads(),expected);
}
{
 const {touch,reloads}=fixture();
 touch('touchstart',100,100);touch('touchmove',100,230);touch('touchmove',100,200);touch('touchend',100,200);
 assert.equal(reloads(),0);
}
// A row swipe claims the touch before the document sees vertical drift.
{
 const {touch,reloads}=fixture();
 touch('touchstart',100,100);touch('touchmove',70,105,true);
 touch('touchmove',70,270,true);touch('touchend',70,270,true);
 assert.equal(reloads(),0);
}
{
 const {touch,reloads}=fixture();
 touch('touchstart',100,100);touch('touchmove',100,240);
 touch('touchcancel',100,240);touch('touchend',100,240);
 assert.equal(reloads(),0);
}
console.log('Pull-refresh tests passed: 110px activation, short pulls, reversal, swipe ownership and cancellation.');
