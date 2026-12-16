// The previous version of the site registered a caching service worker at this
// path. Browsers that still run it fetch this file on their next visit, replace
// it with this one, and this one clears the caches, removes itself and reloads
// the open tabs so they get the current page.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((clients) => Promise.all(clients.map((client) => client.navigate(client.url)))),
  );
});
