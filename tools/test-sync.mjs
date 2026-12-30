import assert from 'node:assert/strict';
import {blank,foodFromRow} from '../core.mjs';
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
import {credentials,seal,unseal} from '../sync.mjs';
const {key}=await credentials('a'.repeat(64));
const encrypted=await seal({...both,apiKey:'excluded'},key);
assert.deepEqual(await unseal(encrypted,key),both);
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
 const phone=await run(config,diary(a));
 const pc=await run(config,diary(b));
 const refreshed=await run(phone.config,phone.diary);
 assert.deepEqual(refreshed.diary,pc.diary);
 assert.equal(revision,2);
 const writes=await Promise.allSettled([run(pc.config,diary(a)),run(refreshed.config,diary(b))]);
 assert.equal(writes.filter(w=>w.status==='fulfilled').length,1);
 assert.match(writes.find(w=>w.status==='rejected').reason.message,/Another device/);
}finally{globalThis.fetch=realFetch}
console.log('Encrypted sync, merge and concurrent write tests passed.');
