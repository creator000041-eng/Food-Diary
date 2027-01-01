import assert from 'node:assert/strict';
import fs from 'node:fs';
import {credentials,seal,unseal} from '../sync.mjs';
import {blank,makeWeight} from '../core.mjs';

// Run the actual Worker request handlers with an in-memory SQLite facade.
// No real Worker, pairing code, token, diary or external request is used.
const path=new URL('../cloud/worker.mjs',import.meta.url);
const source=fs.readFileSync(path,'utf8').replace(
 "import {DurableObject} from 'cloudflare:workers';",
 'class DurableObject { constructor(){} }'
);
const {default:worker,Diary}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
let row;
const db={exec(sql,...args){
 if(sql.startsWith('CREATE TABLE'))return [];
 if(sql.startsWith('SELECT revision'))return row?[row]:[];
 if(sql.startsWith('INSERT OR REPLACE')){
  row={revision:args[0],data:args[1].slice(0)};
  return [];
 }
 throw Error('Unexpected SQL in test: '+sql);
}};
const durable=new Diary({storage:{sql:db}},{});
const env={ACCESS_TOKEN:'synthetic-test-token',STORE:{getByName:name=>{assert.equal(name,'personal');return durable}}};
const url='https://example.workers.dev/diary';
const req=(method='GET',{token=env.ACCESS_TOKEN,tag,body,endpoint=url}={})=>worker.fetch(new Request(endpoint,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(tag!==undefined?{'If-Match':tag}:{})},body}),env);
assert.equal((await req('GET',{token:null})).status,401);
assert.equal((await req('GET',{token:'wrong'})).status,401);
assert.equal((await req('GET',{endpoint:'https://example.workers.dev/not-diary'})).status,404);
const cors=await req('OPTIONS',{token:null});
assert.equal(cors.status,204);
assert.match(cors.headers.get('Access-Control-Expose-Headers'),/ETag/i);
const empty=await req();
assert.equal(empty.status,204);
assert.equal(empty.headers.get('ETag'),'"empty"');
assert.equal((await req('PUT',{tag:'"empty"',body:new Uint8Array(27)})).status,413);
assert.equal((await req('PUT',{tag:'"empty"',body:new Uint8Array(1900001)})).status,413);
const {key}=await credentials('a'.repeat(64));
const d1={...blank(),weights:[makeWeight('2026-12-29',150,'lb')]};
const d2={...blank(),weights:[makeWeight('2026-12-30',151,'lb')]};
const payload1=await seal(d1,key),payload2=await seal(d2,key);
// Competing writes with the same revision: exactly one wins.
const writes=await Promise.all([
 req('PUT',{tag:'"empty"',body:payload1}),
 req('PUT',{tag:'"empty"',body:payload2})
]);
assert.deepEqual(writes.map(r=>r.status).sort(),[204,412]);
const first=await req();
assert.equal(first.status,200);assert.notEqual(first.headers.get('ETag'),'"empty"');
const winner=await unseal(await first.arrayBuffer(),key);
assert.deepEqual(winner,writes[0].status===204?d1:d2);
assert.equal((await req('PUT',{tag:'"empty"',body:payload2})).status,412);
const revised=await req('PUT',{tag:first.headers.get('ETag'),body:payload2});
assert.equal(revised.status,204);
const latest=await req();
assert.notEqual(latest.headers.get('ETag'),first.headers.get('ETag'));
assert.deepEqual(await unseal(await latest.arrayBuffer(),key),d2);
assert.equal((await req('GET',{token:null})).status,401);
console.log('Worker handler tests passed: authorization, size limits, CORS, encrypted roundtrip and atomic compare-and-swap.');
