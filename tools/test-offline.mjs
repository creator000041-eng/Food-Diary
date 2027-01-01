import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const version=source.match(/const CACHE='([^']+)'/)[1];
const scope='https://example.test/Food-Diary/';
function fixture({status=200,fail=false,cached=true,cacheFails=false}={}){
 const listeners=new Map(),matches=[],requests=[];
 const offlineShell={status:200,kind:'cached shell'},network={status,kind:'network',ok:status>=200&&status<300};
 vm.runInNewContext(source,{
  URL,self:{location:{origin:new URL(scope).origin},registration:{scope},addEventListener:(type,fn)=>listeners.set(type,fn)},
  caches:{match:async(req,opts)=>{matches.push([typeof req==='string'?req:req.url,opts?.cacheName]);if(cacheFails)throw Error('cache unavailable');return cached?offlineShell:undefined}},
  fetch:async(req)=>{requests.push(req.url);if(fail)throw Error('offline');return network}
 });
 const request=(url=scope,mode='navigate',method='GET')=>{
  let response;
  listeners.get('fetch')({request:{url,mode,method},respondWith:p=>response=p});
  return response;
 };
 return {request,matches,requests,offlineShell,network};
}
{
 const f=fixture({status:503});
 assert.equal(await f.request(),f.offlineShell,'temporary server outage should use installed shell');
 assert.deepEqual(f.matches,[[scope+'index.html',version]]);
}
{
 const f=fixture({fail:true});
 assert.equal(await f.request(scope+'?refresh=1'),f.offlineShell);
 assert.deepEqual(f.matches,[[scope+'index.html',version]]);
}
for(const status of [200,404,401,403]){
 const f=fixture({status});
 assert.equal(await f.request(scope+'index.html'),f.network);
 assert.equal(f.matches.length,0);
}
for(const failures of [{cached:false},{cacheFails:true}]){
 const f=fixture({status:502,...failures});assert.equal(await f.request(),f.network);
 const g=fixture({fail:true,...failures});await assert.rejects(g.request(),/offline/);
}
{
 const f=fixture({fail:true});
 assert.equal(f.request(scope+'missing.html'),undefined,'unrelated navigations must not receive diary shell');
 assert.equal(f.request('https://example.test/other/'),undefined);
 assert.equal(f.request('https://other.test/', 'navigate'),undefined);
 assert.equal(f.request(scope,'navigate','POST'),undefined);
 assert.equal(f.requests.length,0);
}
{
 const f=fixture();
 assert.equal(await f.request(scope+'foods.json','cors'),f.offlineShell);
 assert.deepEqual(f.matches,[[scope+'foods.json',version]]);
 assert.equal(f.requests.length,0);
}
console.log('Offline shell tests passed: network failures, temporary server errors, active cache isolation, and navigation scope.');
