// Kinh Thanh Logos - Clean self-unregistering Service Worker (Scripture Reverence Policy)
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.registration.unregister().then(() => self.clients.claim())
  );
});
