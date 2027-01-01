import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {blank,makeWeight,validateState,recoveryDiary} from '../core.mjs';
const w=makeWeight('2026-12-30',70,'kg');
const diary={...blank(),weights:[w]};
const withSecrets={...diary,sync:{code:'private',base:'encrypted',flight:{}},apiKey:'private'};
assert.deepEqual(recoveryDiary(JSON.stringify(withSecrets)),diary);
assert.equal(recoveryDiary('broken raw data'),null);
assert.deepEqual(recoveryDiary({...withSecrets,version:99}),{...diary,version:99});
assert.throws(()=>validateState({...diary,weights:[w,w]}),/invalid weight/);

const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const source=app.slice(app.indexOf('function checkpointBeforeRestore(){'),app.indexOf('function settings(){',app.indexOf('function checkpointBeforeRestore(){')));
function fixture({raw=JSON.stringify(diary),loaded=diary,saveOK=true,fail=false,changed=false,checkpointFails=false}={}){
 const values=new Map([['main',raw]]);
 const localStorage={getItem:k=>changed&&k==='main'?'concurrent tab':values.get(k)??null,
  setItem:(k,v)=>{if(checkpointFails)throw Error('quota');values.set(k,v)}};
 const context={state:loaded,stored:raw,saveOK,link:null,matchCache:null,recoveryDiary,validateState,localStorage,
  KEY:'main',KEY_RECOVERY:'previous',KEY_RAW_RECOVERY:'raw',render(){},settings(){},toast(){},clearWarning(){},$:()=>({hidden:false}),
  persist(next){if(fail)throw Error('storage full');values.set('main',JSON.stringify(next))}};
 vm.createContext(context);vm.runInContext(source,context);
 return {context,values,restore:()=>context.restoreDiary(blank())};
}
{
 const f=fixture();f.restore();
 assert.deepEqual(f.context.state,blank());assert.deepEqual(JSON.parse(f.values.get('previous')),diary);
}
for(const options of [{fail:true},{checkpointFails:true},{changed:true}]){
 const f=fixture(options);
 assert.throws(f.restore);
 assert.equal(f.context.state,diary);
 assert.equal(f.values.get('main'),JSON.stringify(diary));
}
{
 const raw='invalid; may contain credentials';
 const f=fixture({raw,loaded:blank(),saveOK:false});
 f.restore();assert.equal(f.values.get('raw'),raw);assert.equal(f.values.has('previous'),false);
}
console.log('Backup restore, recovery and credential-exclusion tests passed.');
