const CACHE='food-diary-static-v49';
const urls=['./','./index.html','./style.css?v=49','./sync.mjs?v=49','./core.mjs?v=49','./app.mjs?v=49','./decoder.mjs?v=49','./foods.json','./manifest.webmanifest?v=49','./icon-192.png?v=49','./icon-512.png?v=49','./icon.svg?v=49','./apple-touch-icon.png?v=49'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(urls.map(url=>new Request(url,{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('food-diary-static-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// A host outage may produce a real HTTP 5xx response, not a rejected fetch.
// Prefer the installed, matching-version shell in either case, while
// leaving access denials, missing pages, and unrelated navigation alone.
async function navigationResponse(request,index){
 const fallback=()=>caches.match(index,{cacheName:CACHE}).catch(()=>undefined);
 let response;
 try{response=await fetch(request)}
 catch(error){const cached=await fallback();if(cached)return cached;throw error}
 if(response.status>=500&&response.status<600)return await fallback()??response;
 return response;
}
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 const root=new URL('./',self.registration.scope),index=new URL('./index.html',root);
 if(request.mode==='navigate'){
  if(url.pathname!==root.pathname&&url.pathname!==index.pathname)return;
  event.respondWith(navigationResponse(request,index.href));return;
 }
 const allowed=new Set(urls.map(u=>new URL(u,root).href));
 if(!allowed.has(url.href))return;
 event.respondWith(caches.match(request,{cacheName:CACHE}).catch(()=>undefined).then(r=>r||fetch(request).then(response=>{
  if(response.ok)caches.open(CACHE).then(c=>c.put(request,response.clone())).catch(()=>{});
  return response;
 })));
});
self.addEventListener('message',event=>{
 if(event.data==='version')event.source?.postMessage({foodDiaryVersion:Number(CACHE.split('-v').pop())});
});
