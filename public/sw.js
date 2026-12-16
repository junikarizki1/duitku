const STATIC_CACHE = 'duitku-static-v2';
const PAGES_CACHE = 'duitku-pages-v2';
const RSC_CACHE = 'duitku-rsc-v2';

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

// Router state tree for navigating inside the (app) layout segment
const APP_ROUTER_STATE_TREE = encodeURIComponent(
  JSON.stringify([
    '',
    {
      children: ['(app)', { children: ['__PAGE__', {}] }],
    },
  ])
);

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

function extractStaticAssetPaths(text) {
  const normalized = text
    .replace(/\\u002[fF]/g, '/')
    .replace(/\\\//g, '/');
  const matches = normalized.match(
    /(?:\/_next\/)?static\/(?:chunks|css|media)\/[^"'\s<>\\]+/g
  );
  if (!matches) return [];
  const paths = new Set();
  for (const raw of matches) {
    const clean = raw.replace(/[),.;]+$/, '');
    if (clean.startsWith('/_next/')) {
      paths.add(clean);
    } else if (clean.startsWith('static/')) {
      paths.add(`/_next/${clean}`);
    }
  }
  return Array.from(paths);
}

async function cacheStaticAssetsFromText(staticCache, text) {
  const uniqueUrls = extractStaticAssetPaths(text);
  if (uniqueUrls.length === 0) return;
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
        // Ignore offline/network errors
      }
    })
  );
}

async function precacheSingleRoute(route, pagesCache, rscCache, staticCache) {
  try {
    const [htmlRes, rscRes] = await Promise.all([
      fetch(route, {
        credentials: 'include',
        headers: { Accept: 'text/html' },
      }),
      fetch(route, {
        credentials: 'include',
        headers: {
          RSC: '1',
          'Next-Router-State-Tree': APP_ROUTER_STATE_TREE,
        },
      }),
    ]);

    if (htmlRes.ok && !isAuthRedirect(htmlRes)) {
      const htmlText = await htmlRes.clone().text();
      await cacheStaticAssetsFromText(staticCache, htmlText);
      await pagesCache.put(route, htmlRes);
    }

    if (rscRes.ok && !isAuthRedirect(rscRes)) {
      const rscText = await rscRes.clone().text();
      await cacheStaticAssetsFromText(staticCache, rscText);
      const rscKey = `${self.location.origin}${route}?__sw_rsc=1`;
      await rscCache.put(rscKey, rscRes);
    }
  } catch {
    // Ignore offline/network errors during precache
  }
}

let precacheInFlight = null;

async function precacheAppRoutes() {
  if (precacheInFlight) return precacheInFlight;
  precacheInFlight = (async () => {
    const [pagesCache, rscCache, staticCache] = await Promise.all([
      caches.open(PAGES_CACHE),
      caches.open(RSC_CACHE),
      caches.open(STATIC_CACHE),
    ]);

    // Process in small batches of 3 to balance speed and server load
    for (let i = 0; i < APP_ROUTES.length; i += 3) {
      const batch = APP_ROUTES.slice(i, i + 3);
      await Promise.allSettled(
        batch.map((route) =>
          precacheSingleRoute(route, pagesCache, rscCache, staticCache)
        )
      );
    }
  })().finally(() => {
    precacheInFlight = null;
  });
  return precacheInFlight;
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

  // 1. Static assets: Stale-while-revalidate (instant offline, fresh when online)
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((networkRes) => {
            if (networkRes.ok) {
              cache.put(request, networkRes.clone());
            }
            return networkRes;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const networkRes = await networkPromise;
        return networkRes ?? new Response('', { status: 504 });
      })
    );
    return;
  }

  // 2. Next.js App Router RSC flight requests
  const isRsc =
    request.headers.get('RSC') === '1' || url.searchParams.has('_rsc');
  if (isRsc && APP_ROUTE_SET.has(url.pathname)) {
    const isPrefetch = request.headers.get('Next-Router-Prefetch') === '1';
    const rscKey = `${url.origin}${url.pathname}?__sw_rsc=1`;

    event.respondWith(
      caches.open(RSC_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(request);
          // Never overwrite full RSC cache with partial Next-Router-Prefetch skeleton responses
          if (!isPrefetch && networkRes.ok && !isAuthRedirect(networkRes)) {
            const text = await networkRes.clone().text();
            caches
              .open(STATIC_CACHE)
              .then((sc) => cacheStaticAssetsFromText(sc, text))
              .catch(() => undefined);
            cache.put(rscKey, networkRes.clone());
          }
          return networkRes;
        } catch {
          if (isPrefetch) {
            return new Response('', { status: 204 });
          }
          const cached = await cache.match(rscKey);
          if (cached) return cached;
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
            const htmlText = await networkRes.clone().text();
            caches
              .open(STATIC_CACHE)
              .then((sc) => cacheStaticAssetsFromText(sc, htmlText))
              .catch(() => undefined);
            cache.put(url.pathname, networkRes.clone());
          }
          return networkRes;
        } catch {
          const exact = await cache.match(url.pathname);
          if (exact) return exact;
          return new Response(
            '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DuitKu Offline</title></head><body style="font-family:sans-serif;padding:2rem;text-align:center"><h1>Sedang Offline</h1><p>Halaman ini belum tersimpan di cache perangkat. Silakan hubungkan internet sekali agar halaman ini tersedia offline.</p><button onclick="history.back()" style="margin-top:1rem;padding:0.6rem 1.2rem;border-radius:0.5rem;border:1px solid #ccc;background:#fff;cursor:pointer">Kembali</button></body></html>',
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
