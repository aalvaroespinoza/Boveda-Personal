/* Service worker de Bóveda Personal: guarda el panel para abrirlo sin conexión. */
const VERSION = 'boveda-personal-v13';
const SHELL = [
  '/',
  '/boveda-adapter.css',
  '/boveda-inter.woff2',
  '/boveda-mono.woff2',
  '/boveda-tailwind.js',
  '/boveda-lucide.js',
  '/boveda-workspace.js',
  '/boveda-data.js',
  '/boveda-sections.js',
  '/boveda-calendar.js',
  '/boveda-motion.js',
  '/boveda-pwa.js',
  '/anime.umd.min.js',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map((url) => cache.add(url).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Primero la red (el panel siempre muestra la última versión) y, sin conexión, la copia guardada.
  const key = request.mode === 'navigate' ? '/' : request;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(VERSION);
        cache.put(key, response.clone());
      }
      return response;
    } catch (error) {
      const cached = await caches.match(key);
      return cached || Response.error();
    }
  })());
});
