const CACHE='fqp-shell-v75';
const FILES=['./index.html','./manifest.webmanifest','./logo.svg','./icon-180.png','./icon-192.png','./icon-512.png','./ads-config.js','./ads.js','./v17.js?v=21.2.4'];

self.addEventListener('install', event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(FILES);
    const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    // Activate immediately only on a fresh installation. Updates wait for the user's choice.
    if(clients.length===0) await self.skipWaiting();
  })());
});

self.addEventListener('message', event=>{
  if(event.data && event.data.type==='SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('fqp-shell-') && key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event=>{
  const request=event.request;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin || request.method!=='GET' || url.pathname.startsWith('/api/') || url.pathname.endsWith('/admin.html')) return;

  if(request.mode==='navigate' || url.pathname.endsWith('/index.html')){
    event.respondWith((async()=>{
      try{
        const networkRequest=new Request(request,{cache:'no-store'});
        const response=await fetch(networkRequest);
        if(response.ok){const cache=await caches.open(CACHE); await cache.put('./index.html',response.clone());}
        return response;
      }catch(error){
        return (await caches.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  if(['v16.js','.svg','.png','.webmanifest'].some(ext=>url.pathname.endsWith(ext))){
    event.respondWith((async()=>{
      const cached=await caches.match(request);
      if(cached)return cached;
      return fetch(request);
    })());
  }
});
