const CACHE='my-finances-lime-shell-v4';
const SHELL=['/','/manifest.webmanifest','/moneycrm-icon.svg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('moneycrm-shell-')||k.startsWith('my-finances-'))&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request, url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 if(req.mode==='navigate')event.respondWith(fetch(req).then(res=>{if(res.ok&&url.pathname==='/'){const copy=res.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put('/',copy)));}return res;}).catch(()=>caches.match('/')));
 else if(SHELL.includes(url.pathname))event.respondWith(fetch(req).catch(()=>caches.match(req)));
});
