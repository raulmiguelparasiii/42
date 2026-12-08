const CACHE_NAME = 'structure-of-judgment-complete-offline-v6';
const CACHE_PREFIXES = [
  'structure-of-judgment-complete-offline-',
  'epistemic-octahedron-complete-offline-'
];

const PRECACHE = [
  './',
  './index.html',
  './pwa.html',
  './pwa.webmanifest',
  './script.mp3'
];

async function refreshPrecache() {
  const cache = await caches.open(CACHE_NAME);
  const requests = PRECACHE.map(url => new Request(url, { cache: 'reload' }));
  await cache.addAll(requests);
}

self.addEventListener('install', event => {
  event.waitUntil(refreshPrecache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter(name => CACHE_PREFIXES.some(prefix => name.startsWith(prefix)) && name !== CACHE_NAME)
        .map(name => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

async function serveAudioRange(cached, range) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if (!match || (!match[1] && !match[2])) return cached;

  const blob = await cached.blob();
  const size = blob.size;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;

  const headers = new Headers(cached.headers);
  headers.delete('Content-Encoding');
  headers.set('Accept-Ranges', 'bytes');

  if (start >= size || end < start) {
    headers.set('Content-Range', `bytes */${size}`);
    headers.set('Content-Length', '0');
    return new Response(null, { status: 416, headers });
  }

  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(blob.slice(start, end + 1), { status: 206, headers });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const path = new URL(request.url).pathname;
  if (path === '/api/comments' || path.startsWith('/api/comments/')) return;
  if (request.method !== 'GET') return;

  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) {
      const audioUrl = new URL('./script.mp3', self.location.href);
      const url = new URL(request.url);
      const range = request.headers.get('Range');
      if (range && cached.status === 200 &&
          url.origin === audioUrl.origin && url.pathname === audioUrl.pathname) {
        return serveAudioRange(cached, range);
      }
      return cached;
    }

    try {
      const response = await fetch(request);
      if (response && response.ok && response.status !== 206 && new URL(request.url).origin === self.location.origin) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (error) {
      if (request.mode === 'navigate') {
        return (await caches.match('./index.html')) || (await caches.match('./pwa.html'));
      }
      throw error;
    }
  })());
});

self.addEventListener('message', event => {
  if (!event.data || event.data.type !== 'UPDATE_CACHE') return;

  event.waitUntil((async () => {
    try {
      await refreshPrecache();
      if (event.ports && event.ports[0]) event.ports[0].postMessage({ ok: true });
    } catch (error) {
      if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({ ok: false, message: String(error && error.message || error) });
      }
    }
  })());
});
