import assert from 'node:assert/strict';
import {blank,foodFromRow,makeWeight,validateState} from '../core.mjs';
import {merge} from '../sync.mjs';
import fs from 'node:fs';
const food=foodFromRow(JSON.parse(fs.readFileSync('foods.json'))[0]);
const record=(id,qty=1)=>({id,qty,date:'2026-01-10',food,meal:'Breakfast',mult:1,unit:'Grams'});
const diary=(...entries)=>({...blank(),entries});
const a=record('a'),b=record('b'),c=record('c');
const both=merge(blank(),diary(b),diary(a)).diary;
assert.deepEqual(both,diary(a,b));
assert.deepEqual(merge(both,both,both).diary,both);
assert.deepEqual(merge(both,diary(b,c),diary(a,record('b',2))).diary,diary(record('b',2),c));
assert.equal(merge(both,diary(b),diary(record('a',2),b)).conflicts.length,1);
assert.deepEqual(merge(both,diary(b),diary(record('a',2),b),'cloud').diary,diary(record('a',2),b));
const saved={...blank(),favorites:[food],custom:[food]};
assert.deepEqual(merge(blank(),saved,saved).diary,saved);
assert.deepEqual(merge(saved,saved,blank()).diary,blank());
const w1=makeWeight('2026-12-29',150,'lb'),w2=makeWeight('2026-12-30',70,'kg');
const withWeights=(...weights)=>({...blank(),weights});
const legacy={version:1,entries:[],favorites:[],custom:[]};
const mergedWeights=merge(legacy,withWeights(w1),withWeights(w2)).diary;
assert.deepEqual(mergedWeights.weights,[w1,w2]);
const revised={...w1,kg:69};
assert.deepEqual(merge(withWeights(w1),withWeights(revised),withWeights(w1)).diary.weights,[revised]);
assert.equal(merge(withWeights(w1),withWeights(),withWeights(revised)).conflicts[0],'Weight on 2026-12-29');
assert.deepEqual(merge(withWeights(w1),withWeights(),withWeights(w1)).diary.weights,[]);
assert.deepEqual(merge(legacy,legacy,legacy).diary,blank());
import {credentials,seal,unseal} from '../sync.mjs';
const {key}=await credentials('a'.repeat(64));
const encrypted=await seal({...both,apiKey:'excluded'},key);
assert.deepEqual(await unseal(encrypted,key),both);
assert.deepEqual(await unseal(await seal(mergedWeights,key),key),mergedWeights);
await assert.rejects(unseal(encrypted,(await credentials('b'.repeat(64))).key));
new Uint8Array(encrypted)[22]^=1;
await assert.rejects(unseal(encrypted,key));

// Exercise a second pull with the persisted baseline and a stale writer.
const {exchange}=await import('../sync.mjs');
const realFetch=globalThis.fetch;
let revision=0,blob;
try{
 globalThis.fetch=async(url,options)=>{
  assert.equal(url,'https://example.workers.dev/diary');
  if(options.method==='PUT'){
   if(options.headers['If-Match']!==String(revision))return new Response(null,{status:412});
   revision++;
   blob=options.body;
   return new Response(null,{status:204});
  }
  return new Response(blob,{status:blob?200:204,headers:{ETag:String(revision)}});
 };
 const config={url:'https://example.workers.dev',code:'a'.repeat(64)};
 const run=(cfg,data)=>exchange(cfg,data,()=>true,undefined,()=>null);
 const phone=await run(config,{...diary(a),weights:[w1]});
 const pc=await run(config,{...diary(b),weights:[w2]});
 const refreshed=await run(phone.config,phone.diary);
 assert.deepEqual(refreshed.diary,pc.diary);
 assert.equal(revision,2);
 assert.deepEqual(refreshed.diary.weights,[w2,w1]);
 const writes=await Promise.allSettled([run(pc.config,diary(a)),run(refreshed.config,diary(b))]);
 assert.equal(writes.filter(w=>w.status==='fulfilled').length,1);
 assert.match(writes.find(w=>w.status==='rejected').reason.message,/Another device/);
}finally{globalThis.fetch=realFetch}
console.log('Encrypted sync, merge and concurrent write tests passed.');

// A lost PUT acknowledgement must not resurrect a subsequently deleted
// food or weigh-in. The exact staged ciphertext identifies the commit.
{
 let revision=0,blob,lost=true,staged;
 try{
  globalThis.fetch=async(url,options)=>{
   if(options.method==='PUT'){
    assert.ok(staged?.config.flight,'Persist staged proposal before sending');
    if(options.headers['If-Match']!==String(revision))return new Response(null,{status:412});
    blob=options.body;revision++;
    if(lost){lost=false;throw Error('Connection interrupted after write')}
    return new Response(null,{status:204});
   }
   return new Response(blob,{status:blob?200:204,headers:{ETag:String(revision)}});
  };
  const config={url:'https://example.workers.dev',code:'a'.repeat(64)};
  const run=(cfg,data,resolve=()=>null)=>exchange(cfg,data,()=>true,undefined,resolve,s=>{staged=s;return true});
  await assert.rejects(run(config,{...diary(a),weights:[w1]}),/interrupted/);
  assert.equal(revision,1);
  // Local device deletes a and w1 while the request outcome is unknown.
  const retry=await run(staged.config,{...diary(b),weights:[w2]});
  assert.deepEqual(retry.diary,{...diary(b),weights:[w2]});
  assert.deepEqual(await unseal(blob,key),retry.diary);
  assert.equal(retry.config.flight,undefined);
  assert.equal(revision,2);
 }finally{globalThis.fetch=realFetch}
}
// When the server advances beyond an unacknowledged write, only merge
// automatically if both possible baselines agree. A deletion cannot be
// silently undone by selecting one outcome on behalf of the user.
{
 const base=blank(),proposal={...diary(a),weights:[w1]};
 const local={...diary(b),weights:[w2]},cloud={...diary(a,c),weights:[w1]};
 const merged=merge(base,local,cloud,undefined,proposal);
 assert.equal(merged.conflicts.length,2);
 assert.deepEqual(merge(base,local,cloud,'local',proposal).diary,{...diary(c,b),weights:[w2]});
 const kept=merge(base,local,cloud,'cloud',proposal).diary;
 assert.deepEqual(kept.entries,[a,c,b]);assert.deepEqual(kept.weights,[w2,w1]);
}
console.log('Interrupted-write recovery and ambiguous baseline tests passed.');
// No cloud write is allowed if the local journal cannot be saved.
{
 let puts=0;
 try{
  globalThis.fetch=async(url,options)=>{
   if(options.method==='PUT'){puts++;return new Response(null,{status:204})}
   return new Response(null,{status:204,headers:{ETag:'empty'}});
  };
  const config={url:'https://example.workers.dev',code:'a'.repeat(64)};
  await assert.rejects(exchange(config,diary(a),()=>true,undefined,()=>null,()=>{throw Error('Quota exceeded')}),/Quota exceeded/);
  await exchange(config,diary(a),()=>true,undefined,()=>null,()=>false);
  assert.equal(puts,0);
 }finally{globalThis.fetch=realFetch}
}
console.log('Local staging failure prevents cloud writes.');
