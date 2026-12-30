const CACHE_NAME='penggeduier-pages-v1';
const CORE=[
 './index.html','./styles.css?v=pair31','./engine.js?v=pair31','./app.js?v=pair31',
 './manifest.webmanifest?v=pair31','./icon.png','./small.png',
 './assets/asset-01c52cc748ac.webp','./assets/asset-14951ef0fc61.webp',
 './assets/asset-3ebe4748340e.webp','./assets/asset-44767a14160c.webp',
 './assets/asset-4c700b0acea4.webp','./assets/asset-5ac290b22d92.webp',
 './assets/asset-6571f7a68c64.webp',
 './assets/asset-a173da08478b.webp','./assets/asset-aa0cd268522e.webp',
 './assets/asset-b60632489b82.webp','./assets/asset-e58bc49fc343.webp',
 './assets/asset-f0e24192d74f.webp'
];
const scope=new URL('./',self.registration.scope);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE_NAME);
 await cache.addAll(CORE.map(file=>new URL(file,scope).href));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(key=>key.startsWith('penggeduier-pages-')&&key!==CACHE_NAME).map(key=>caches.delete(key)));
 await self.clients.claim();
})()));
const shell=new URL('./index.html',scope).href;
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(scope.pathname))return;
 if(request.mode==='navigate'){
  event.respondWith((async()=>{
   try{const response=await fetch(request,{cache:'no-store'});if(response.ok)return response}
   catch{}
   return (await caches.open(CACHE_NAME)).match(shell).then(r=>r||Response.error())
  })());return
 }
 if(!CORE.some(file=>new URL(file,scope).href===url.href))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE_NAME);
  return (await cache.match(request))||fetch(request)
 })())
});
