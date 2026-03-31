const CACHE_NAME = 'fox-cinema-v1';
const VIDEO_CACHE = 'fox-videos-v1';


const PRE_CACHE = ['/', '/index.html', '/css/style.css', '/js/main.js'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(PRE_CACHE))
    );
});

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

  
    if (url.pathname.startsWith('/api/stream/')) {
        event.respondWith(
            caches.open(VIDEO_CACHE).then((cache) => {
                return cache.match(event.request).then((response) => {
                 
                    if (response) return response;

                    
                    return fetch(event.request).then((networkResponse) => {
                        cache.put(event.request, networkResponse.clone());
                        return networkResponse;
                    });
                });
            })
        );
    } else {
        event.respondWith(
            caches.match(event.request).then((res) => {
                return res || fetch(event.request).then((netRes) => {
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, netRes.clone()));
                    return netRes;
                });
            })
        );
    }
});