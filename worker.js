const cacheName='boardplan-BUILD_ID'
const paths=['./','./index.html','./app.webmanifest','./mark.svg','./icon.png']
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  await cache.addAll(paths.map(path=>new Request(path,{cache:'reload'})))
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('boardplan-')&&key!==cacheName) await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||!event.request.url.startsWith(self.registration.scope))return
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    const page=event.request.mode==='navigate'
    const fallback=await cache.match(page?'./':event.request,{ignoreSearch:true})
    if(!page && fallback)return fallback
    try {
      const response=await fetch(event.request)
      if(response.ok)return response
      return fallback??response
    }catch(error){if(fallback)return fallback;throw error}
  })())
})
