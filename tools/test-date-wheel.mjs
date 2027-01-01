import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {calendarDays,calendarJump,wheelDate} from '../core.mjs';

const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const src=app.slice(app.indexOf('const WHEEL_ROW='),app.indexOf('function renderDiary()'));
function picker(initial){
 const elements=new Map();
 function element(id){
  if(!elements.has(id))elements.set(id,{id,children:[],scrollTop:0,setAttribute(){},replaceChildren(fragment){this.children=fragment.children}});
  return elements.get(id);
 }
 let selected=null,closed=false;
 const ctx=vm.createContext({
  $:element,document:{createDocumentFragment:()=>({children:[],append(child){this.children.push(child)}})},
  action:(label,onclick)=>({label,onclick,setAttribute(){}}),
  calendarDays,calendarJump,wheelDate,dateText:d=>d,today:()=> '2027-01-01',
  calendarDialog:{showModal(){},close(){closed=true}},placeWarning(){},initial,
  onSelect:d=>{selected=d}
 });
 vm.runInContext(src+'\nopenDatePicker(initial,onSelect)',ctx);
 function scroll(which,index,notify=true){
  const e=element('#wheel-'+which);
  e.scrollTop=index*44;
  if(notify)e.onscroll();
 }
 return {element,scroll,done(){element('#calendar-done').onclick();return selected},cancel(){element('#calendar-cancel').onclick();return {selected,closed}}};
}
// Preserve the intended day when February clamps it, even if Done runs
// before a pending March scroll notification.
let p=picker('2027-01-31');
p.scroll('month',1);
assert.equal(p.element('#wheel-preview').textContent,'2027-02-28');
p.scroll('month',2,false);
assert.equal(p.done(),'2027-03-31');
// A pending explicit day change must take precedence over the old preference.
p=picker('2027-01-31');
p.scroll('month',1);
p.scroll('day',19,false);
p.scroll('month',2);
assert.equal(p.done(),'2027-03-20');
// Done samples all three wheels, including a pending year/day event.
p=picker('2027-02-28');
p.scroll('day',9,false);
p.scroll('month',2,false);
const year=p.element('#wheel-year');
p.scroll('year',year.children.findIndex(b=>b.label==='2028'),false);
assert.equal(p.done(),'2028-03-10');
p=picker('2028-02-29');
const yw=p.element('#wheel-year');
p.scroll('year',yw.children.findIndex(b=>b.label==='2027'),false);
assert.equal(p.done(),'2027-02-28');
p=picker('2027-01-31');
p.scroll('month',1);
assert.deepEqual(p.cancel(),{selected:null,closed:true});
console.log('Date wheel tests passed: clamped-day preference, pending scroll events, leap years, cancel.');
