const CACHE_NAME = 'nexo-cache-v21';
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/style.css',
  '/js/app.js',
  '/js/boot-guard.js',
  '/js/store/store.js',
  '/js/firebase/config.js',
  '/js/firebase/db.js',
  '/js/firebase/auth.js',
  '/js/utils/engine.js',
  '/js/utils/escape-html.js',
  '/js/utils/grades.js',
  '/js/utils/schedule.js',
  '/js/utils/backup.js',
  '/js/utils/storage.js',
  '/js/utils/auth-policy.js',
  '/js/utils/sync-policy.js',
  '/js/components/bottom-nav.js',
  '/js/components/editor.js',
  '/js/components/global-search.js',
  '/js/components/header.js',
  '/js/components/knowledge-map.js',
  '/js/components/auth-screen.js',
  '/js/components/quick-capture.js',
  '/js/components/sidebar.js',
  '/js/components/ui-elements.js',
  '/js/pages/bitacora.js',
  '/js/pages/calendario.js',
  '/js/pages/clase.js',
  '/js/pages/configuracion.js',
  '/js/pages/estado-actual.js',
  '/js/pages/evaluaciones.js',
  '/js/pages/hilos.js',
  '/js/pages/hoy.js',
  '/js/pages/materias.js',
  '/js/pages/notas.js',
  '/js/pages/semestres.js',
  '/js/pages/tareas.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => Promise.all(ASSETS.map(async asset => {
    const response = await fetch(asset, { cache: 'reload' });
    if (!response.ok) throw new Error(`No se pudo precargar ${asset}`);
    return cache.put(asset, response);
  }))));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
  );
  self.clients.claim();
});

async function updateCache(request) {
  const response = await fetch(request);
  if (response?.ok && response.type === 'basic') {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  }
  return response;
}

function isCodeRequest(request) {
  return ['script', 'style'].includes(request.destination);
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.location.origin)) return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.pathname.startsWith('/__/auth/') || requestUrl.pathname.startsWith('/__/firebase/')) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(updateCache(event.request).catch(() => caches.match('/index.html')));
    return;
  }

  // Code is network-first so one page load never mixes modules from different
  // releases. The complete shell remains cached for reliable offline launch.
  if (isCodeRequest(event.request)) {
    event.respondWith(updateCache(event.request).catch(() => caches.match(event.request)));
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cached => {
      const network = updateCache(event.request).catch(() => cached || new Response('', { status: 504, statusText: 'Offline' }));
      if (cached) {
        event.waitUntil(network);
        return cached;
      }
      return network;
    })
  );
});
