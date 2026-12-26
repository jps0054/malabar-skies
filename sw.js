// Stores the whole game on the device. Change VERSION whenever any file changes, so players get the update.
const VERSION='malabar-7143ade143';
const FILES=[
 "data/bridges.json",
 "data/buildings.json",
 "data/clt_c.jpg",
 "data/clt_h.png",
 "data/cnn_c.jpg",
 "data/cnn_h.png",
 "data/core_c.jpg",
 "data/core_m.png",
 "data/kochi_c.jpg",
 "data/kochi_h.png",
 "data/meta.json",
 "data/region_c.jpg",
 "data/region_h.png",
 "data/runways.json",
 "fonts/cond-800.woff2",
 "fonts/semi-400.woff2",
 "fonts/semi-500.woff2",
 "fonts/semi-600.woff2",
 "fonts/semi-700.woff2",
 "icons/icon-180.png",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "index.html",
 "js/combat.js",
 "js/flight.js",
 "js/main.js",
 "js/models.js",
 "js/three.module.js",
 "js/world.js",
 "manifest.webmanifest"
];
self.addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(async c=>{for(const f of FILES){const r=await fetch(f,{cache:'no-cache'});if(!r.ok)throw Error(f);await c.put(f,r)}}).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('malabar-')&&x!==VERSION).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  e.respondWith(caches.open(VERSION).then(async c=>(await c.match(e.request.mode==='navigate'?'index.html':e.request,{ignoreSearch:true}))||fetch(e.request)))});
