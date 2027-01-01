import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const source=app.slice(app.indexOf("let diaryWarning=''"),app.indexOf('let link=null'));
const shell={},editor={},calendar={};
const notice={hidden:true,textContent:'',previousElementSibling:null,parentElement:shell};
const anchors={};
for(const [selector,parent] of [['.shell header',shell],['#modal .modal-top',editor],['#calendar-dialog .wheel-header',calendar]]){
 const node={after(w){w.previousElementSibling=this;w.parentElement=parent}};
 anchors[selector]=node;
}
const ctx=vm.createContext({
 $:sel=>sel==='#storage-warning'?notice:anchors[sel],
 dialog:{open:false,addEventListener(){}},calendarDialog:{open:false,addEventListener(){}}
});
vm.runInContext(source,ctx);
ctx.dialog.open=true;
vm.runInContext("warning('Diary changed in another tab.')",ctx);
assert.equal(notice.parentElement,editor,'storage warning must be inside the active modal, not behind it');
assert.equal(notice.hidden,false);
ctx.calendarDialog.open=true;
vm.runInContext("warning('Save failed. Export a backup.')",ctx);
assert.equal(notice.parentElement,calendar,'nested date wheel is the frontmost dialog');
ctx.calendarDialog.open=false;
vm.runInContext('placeWarning()',ctx);
assert.equal(notice.parentElement,editor);
ctx.dialog.open=false;
vm.runInContext('placeWarning()',ctx);
assert.equal(notice.parentElement,shell);
assert.equal(notice.textContent,'Save failed. Export a backup.');
vm.runInContext("warning('Offline library unavailable.','catalog')",ctx);
assert.equal(notice.textContent,'Save failed. Export a backup.','catalog error must not replace storage safety warning');
vm.runInContext('clearWarning()',ctx);
assert.equal(notice.hidden,false,'catalog warning remains after clearing storage warning');
assert.equal(notice.textContent,'Offline library unavailable.');
assert.ok(app.includes('calendarDialog.showModal();placeWarning();'));
assert.ok(app.includes('syncViewport();placeWarning()}'));
console.log('Storage warning routing tests passed: modal, nested date picker, closure and error priority.');
