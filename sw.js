const CACHE='food-diary-static-v42';
const urls=['./','./index.html','./style.css?v=42','./sync.mjs?v=42','./core.mjs?v=42','./app.mjs?v=42','./decoder.mjs?v=42','./foods.json','./manifest.webmanifest?v=42','./icon-192.png?v=42','./icon-512.png?v=42','./icon.svg?v=42','./apple-touch-icon.png?v=42'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(urls.map(url=>new Request(url,{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('food-diary-static-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
 const allowed=new Set(urls.map(u=>new URL(u,self.registration.scope).href));if(!allowed.has(event.request.url)&&event.request.mode!=='navigate')return;
 if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match(new URL('./index.html',self.registration.scope).href)));return}
 event.respondWith(caches.match(event.request).then(r=>r||fetch(event.request).then(response=>{if(response.ok)caches.open(CACHE).then(c=>c.put(event.request,response.clone()));return response})));
});
self.addEventListener('message',event=>{
 if(event.data==='version')event.source?.postMessage({foodDiaryVersion:Number(CACHE.split('-v').pop())});
});
