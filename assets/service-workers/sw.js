// Smahiz app-shell service worker
// Caches static shell (html/css/js/assets) so the app opens offline.
// AI chat and any live Firestore reads still require network — not cached here.

const CACHE_NAME = "smahiz-shell-v1";

// TODO: as more pages/scripts get added, list them here (or switch to a
// build step that auto-generates this list).
const SHELL_FILES = [
    "/public_pages/home.html",
    "/public_pages/about.html",
    "/public_pages/classes.html",
    "/public_pages/updates.html",
    "/public_pages/collm.html",
    "/public_pages/notifications.html",
    "/public_pages/class-detail.html",
    "/styles/main.css",
    "/styles/home.css",
    "/styles/about.css",
    "/styles/classes.css",
    "/styles/updates.css",
    "/styles/collmAi.css",
    "/styles/auth.css",
    "/styles/admin.css",
    "/styles/class-detail.css",
    "/scripts/pub/script.js",
    "/scripts/pub/classes.js",
    "/scripts/pub/updates.js",
    "/scripts/pub/collmAi.js",
    "/scripts/pub/notifications.js",
    "/scripts/pub/class-detail.js",
    "/assets/operating_files/gsap.min.js",
    "/assets/operating_files/ScrollTrigger.min.js",
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            // addAll fails hard if any single file 404s, so cache best-effort
            return Promise.all(
                SHELL_FILES.map((url) =>
                    cache.add(url).catch((err) => console.warn("SW cache skip:", url, err))
                )
            );
        })
    );
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
            )
        )
    );
    self.clients.claim();
});

self.addEventListener("fetch", (event) => {
    const url = new URL(event.request.url);

    // Never cache/intercept AI calls or any future API/Firestore calls —
    // those must always hit the network.
    if (url.pathname.includes("/ai/") || url.hostname !== self.location.hostname) {
        return;
    }

    event.respondWith(
        caches.match(event.request).then((cached) => {
            return (
                cached ||
                fetch(event.request).then((response) => {
                    // opportunistically cache newly-visited shell pages
                    if (event.request.method === "GET" && response.ok) {
                        const clone = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                    }
                    return response;
                })
            );
        })
    );
});
