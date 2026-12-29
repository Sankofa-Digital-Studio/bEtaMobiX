// Only the static guide and script. No evidence, APKs, invite URLs or API calls.
const name='bm-nova10-2a6832f8-v2';
const files=['index.html','phone.js'].map(f=>new URL(f,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(name);
 for(const url of files){
  const res=await fetch(url,{cache:'reload',redirect:'error',credentials:'same-origin'});
  if(!res.ok||!(await res.clone().text()).includes(url===files[0]?'Repo Pulse RC6 • Phone acceptance':'2a6832f8385a2047'))throw Error('Guide unavailable');
  await cache.put(url,res);
 }
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('bm-nova10-')&&k!==name)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method==='GET'&&files.includes(r.url)&&!r.headers.has('authorization')&&!r.headers.has('range'))
  e.respondWith((async()=>await (await caches.open(name)).match(r.url)||fetch(r))());
});
