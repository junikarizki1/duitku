const STATIC_CACHE = 'duitku-static-v1';
const PAGES_CACHE = 'duitku-pages-v1';
const RSC_CACHE = 'duitku-rsc-v1';

const APP_ROUTES = [
  '/',
  '/transaksi',
  '/laporan',
  '/anggaran',
  '/berulang',
  '/dompet',
  '/kategori',
  '/pengaturan',
  '/lainnya',
];

const APP_ROUTE_SET = new Set(APP_ROUTES);

const PRECACHE_STATIC = [
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_STATIC).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([STATIC_CACHE, PAGES_CACHE, RSC_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => !validCaches.has(k))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isAuthRedirect(response) {
  if (!response.redirected || !response.url) return false;
  try {
    const redirectedPath = new URL(response.url).pathname;
    return (
      redirectedPath.startsWith('/masuk') ||
      redirectedPath.startsWith('/daftar') ||
      redirectedPath.startsWith('/login') ||
      redirectedPath.startsWith('/register')
    );
  } catch {
    return false;
  }
}

async function cacheStaticAssetsFromText(staticCache, text) {
  const matches = text.match(/\/_next\/static\/[^"'\s<>\\]+/g);
  if (!matches) return;
  const uniqueUrls = Array.from(new Set(matches));
  await Promise.allSettled(
    uniqueUrls.map(async (assetPath) => {
      try {
        const existing = await staticCache.match(assetPath);
        if (existing) return;
        const assetRes = await fetch(assetPath);
        if (assetRes.ok) {
          await staticCache.put(assetPath, assetRes);
        }
      } catch {
        // Ignore
      }
    })
  );
}

async function precacheAppRoutes() {
  const [pagesCache, rscCache, staticCache] = await Promise.all([
    caches.open(PAGES_CACHE),
    caches.open(RSC_CACHE),
    caches.open(STATIC_CACHE),
  ]);

  for (const route of APP_ROUTES) {
    try {
      const htmlRes = await fetch(route, {
        credentials: 'include',
        headers: { Accept: 'text/html' },
      });
      if (htmlRes.ok && !isAuthRedirect(htmlRes)) {
        const htmlText = await htmlRes.clone().text();
        await cacheStaticAssetsFromText(staticCache, htmlText);
        await pagesCache.put(route, htmlRes.clone());
      }

      const rscRes = await fetch(route, {
        credentials: 'include',
        headers: { RSC: '1' },
      });
      if (rscRes.ok && !isAuthRedirect(rscRes)) {
        const rscText = await rscRes.clone().text();
        await cacheStaticAssetsFromText(staticCache, rscText);
        const rscKey = `${self.location.origin}${route}?__sw_rsc=1`;
        await rscCache.put(rscKey, rscRes.clone());
      }
    } catch {
      // Ignore offline/network errors during precache
    }
  }
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'PRECACHE_ROUTES') {
    event.waitUntil(precacheAppRoutes());
  } else if (data.type === 'CLEAR_USER_CACHES') {
    event.waitUntil(
      Promise.all([caches.delete(PAGES_CACHE), caches.delete(RSC_CACHE)])
    );
  }
});

function isStaticAsset(pathname) {
  return (
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/_next/image') ||
    pathname.startsWith('/icons/') ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/favicon.ico' ||
    /\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|ttf|css|js)$/i.test(pathname)
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API routes or sw.js itself
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') {
    return;
  }

  // 1. Static assets: Cache-first with background/network fill
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const networkRes = await fetch(request);
          if (networkRes.ok) {
            cache.put(request, networkRes.clone());
          }
          return networkRes;
        } catch {
          return new Response('', { status: 504 });
        }
      })
    );
    return;
  }

  // 2. Next.js App Router RSC flight requests
  const isRsc =
    request.headers.get('RSC') === '1' || url.searchParams.has('_rsc');
  if (isRsc && APP_ROUTE_SET.has(url.pathname)) {
    const rscKey = `${url.origin}${url.pathname}?__sw_rsc=1`;
    event.respondWith(
      caches.open(RSC_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(request);
          if (networkRes.ok && !isAuthRedirect(networkRes)) {
            cache.put(rscKey, networkRes.clone());
          }
          return networkRes;
        } catch {
          const cached = await cache.match(rscKey);
          if (cached) return cached;
          const htmlFallback = await caches
            .open(PAGES_CACHE)
            .then((p) => p.match(url.pathname));
          if (htmlFallback) return htmlFallback;
          return new Response('', { status: 503 });
        }
      })
    );
    return;
  }

  // 3. HTML Navigation requests for protected app routes
  if (request.mode === 'navigate' && APP_ROUTE_SET.has(url.pathname)) {
    event.respondWith(
      caches.open(PAGES_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(request);
          if (networkRes.ok && !isAuthRedirect(networkRes)) {
            cache.put(url.pathname, networkRes.clone());
          }
          return networkRes;
        } catch {
          const exact = await cache.match(url.pathname);
          if (exact) return exact;
          const home = await cache.match('/');
          if (home) return home;
          return new Response(
            '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DuitKu Offline</title></head><body style="font-family:sans-serif;padding:2rem;text-align:center"><h1>Sedang Offline</h1><p>Halaman ini belum tersimpan di cache perangkat. Silakan hubungkan internet sekali untuk menyimpan halaman ini.</p></body></html>',
            {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            }
          );
        }
      })
    );
  }
});
