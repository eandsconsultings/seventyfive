// Newest version when there is signal, the saved copy when there is not.
// The release step stamps VERSION, which is what makes phones pick up an update.
const VERSION='dev',CACHE='seventyfive-'+VERSION;
const FILES=['./','manifest.webmanifest','archivo.woff2','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('seventyfive-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(e.request.mode==='navigate'){
    const net=fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put('./',c))}return r.ok?r:Promise.reject()});
    const slow=new Promise((_,no)=>setTimeout(no,3000));
    e.respondWith(Promise.race([net,slow]).catch(()=>caches.match('./').then(r=>r||net)));
    e.waitUntil(net.catch(()=>{}));return;
  }
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});
