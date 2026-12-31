/* Marks the page as isolated, which a browser requires before it lets the runtime use several cores.
   GitHub Pages cannot send these two headers itself.
   Nothing is stored and nothing leaves the site: same files, two headers more. Registered by lib/reseau/isole.js. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const q = e.request;
  if (
    q.method !== 'GET' ||
    new URL(q.url).origin !== location.origin ||
    !['document', 'worker', 'script'].includes(q.destination)
  )
    return;
  e.respondWith(
    fetch(q).then(r => {
      if (!r.ok || r.type === 'opaqueredirect') return r;
      const h = new Headers(r.headers);
      h.set('Cross-Origin-Opener-Policy', 'same-origin');
      h.set('Cross-Origin-Embedder-Policy', 'require-corp');
      h.set('Cross-Origin-Resource-Policy', 'same-origin');
      return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
    }),
  );
});
