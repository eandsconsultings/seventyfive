// Newest version when there is signal, the saved copy when there is not.
// The release step stamps VERSION, which is what makes phones pick up an update.
const VERSION='dev',CACHE='seventyfive-'+VERSION;
const FILES=['./','manifest.webmanifest','display.woff2','barlow-400.woff2','barlow-500.woff2','barlow-600.woff2','runner-m.webp','runner-f.webp','win-m.webp','win-f.webp','check.webp','line-m.webp','line-f.webp','reader.js','reader.bin','icon-180.png','icon-192.png','icon-512.png','icon-mask.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('seventyfive-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
  if(e.request.mode==='navigate'){
    const net=fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put('./',c))}return r.ok?r:Promise.reject()});
    const slow=new Promise((_,no)=>setTimeout(no,3000));
    e.respondWith(Promise.race([net,slow]).catch(()=>caches.match('./').then(r=>r||net)));
    e.waitUntil(net.catch(()=>{}));return;
  }
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)));
});

self.addEventListener('push',e=>{let m={};try{m=e.data.json()}catch{}
  e.waitUntil(self.registration.showNotification(m.title||'Seventyfive',{body:m.body||'Something is still open today.',tag:m.tag||'s75',renotify:true,icon:'icon-192.png',badge:'icon-192.png'}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(w=>w.length?w[0].focus():self.clients.openWindow('./')))});
