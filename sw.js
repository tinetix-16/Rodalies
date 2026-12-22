// Service worker: app sin conexión (caché), avisos push y arranque instalable.
var CACHE='rodalies-v7';
var SHELL=['./','index.html','i18n.js','config.js','vendor/supabase.js','leaflet/leaflet.js','leaflet/leaflet.css',
  'leaflet/images/layers.png','leaflet/images/layers-2x.png','leaflet/images/marker-icon.png','leaflet/images/marker-icon-2x.png','leaflet/images/marker-shadow.png',
  'icons.js','meta.json','trips.json','patterns.json','manifest.webmanifest','cobre-192.png','cobre-512.png','cobre-180.png'];
self.addEventListener('install',function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(SHELL.map(function(u){return c.add(u).catch(function(){})}));
  }).then(function(){return self.skipWaiting()}));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){return k!==CACHE}).map(function(k){return caches.delete(k)}));
  }).then(function(){return self.clients.claim()}));
});
// Red primero (siempre lo último si hay conexión; 4 s de margen) y, si falla, la copia guardada.
self.addEventListener('fetch',function(e){
  var r=e.request;
  if(r.method!=='GET')return;
  var u=new URL(r.url);
  if(u.origin!==location.origin)return; // Supabase, mapas y feed en vivo van siempre por la red
  e.respondWith(new Promise(function(resolve){
    var done=false;
    var t=setTimeout(function(){
      caches.match(r,{ignoreSearch:true}).then(function(m){if(m&&!done){done=true;resolve(m)}});
    },4000);
    fetch(r,{cache:'no-cache'}).then(function(res){
      clearTimeout(t);
      if(res&&res.ok){var cp=res.clone();caches.open(CACHE).then(function(c){c.put(r,cp)})}
      if(!done){done=true;resolve(res)}
    }).catch(function(){
      clearTimeout(t);
      caches.match(r,{ignoreSearch:true}).then(function(m){
        if(m){if(!done){done=true;resolve(m)}}
        else if(r.mode==='navigate'){caches.match('index.html').then(function(h){if(!done){done=true;resolve(h||Response.error())}})}
        else if(!done){done=true;resolve(Response.error())}
      });
    });
  }));
});
self.addEventListener('push',function(e){
  var d={};
  try{d=e.data?e.data.json():{}}catch(_){d={title:'Rodalies',body:e.data?e.data.text():''}}
  e.waitUntil(self.registration.showNotification(d.title||'Rodalies',{
    body:d.body||'',tag:d.tag||undefined,icon:'cobre-192.png',badge:'cobre-192.png',data:{url:d.url||'./'}
  }));
});
self.addEventListener('notificationclick',function(e){
  e.notification.close();
  var url=(e.notification.data&&e.notification.data.url)||'./';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(l){
    for(var i=0;i<l.length;i++){if('focus' in l[i]){var c=l[i];return c.focus().then(function(cc){(cc||c).postMessage({go:url.indexOf('#')>=0?url.slice(url.indexOf('#')):''});return cc})}}
    return self.clients.openWindow(url);
  }));
});
