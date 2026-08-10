/* Service worker: permite instalar la app y usarla sin conexión */

const CACHE = 'llamados-v1';

const BASICOS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/estilos.css',
  'js/app.js',
  'js/config.js',
  'js/utils.js',
  'js/store.js',
  'js/dominio.js',
  'js/vistas.js',
  'js/pdf.js',
  'iconos/favicon.svg',
  'iconos/icono-192.png',
  'iconos/icono-512.png',
  'iconos/icono-maskable-512.png'
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(BASICOS))
      .then(() => self.skipWaiting())
      .catch(err => console.warn('Precarga incompleta:', err))
  );
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      .then(claves => Promise.all(claves.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Nunca interceptar las llamadas a Firebase (necesitan la red en vivo)
  if (/firestore|googleapis|firebaseio|gstatic\.com\/firebasejs/.test(url.href)) return;

  // Navegación: red primero, caché como respaldo
  if (req.mode === 'navigate') {
    ev.respondWith(
      fetch(req).catch(() => caches.match('index.html', { ignoreSearch: true }))
    );
    return;
  }

  // Recursos: caché primero y actualización en segundo plano
  ev.respondWith(
    caches.match(req, { ignoreSearch: true }).then(guardado => {
      const red = fetch(req).then(resp => {
        if (resp && resp.status === 200 && (resp.type === 'basic' || resp.type === 'cors')) {
          const copia = resp.clone();
          caches.open(CACHE).then(c => c.put(req, copia)).catch(() => {});
        }
        return resp;
      }).catch(() => guardado);
      return guardado || red;
    })
  );
});
