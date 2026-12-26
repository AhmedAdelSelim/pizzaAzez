/*
 * Service worker: shows order notifications even when the site is closed,
 * and opens the right page when one is tapped. It caches nothing, so the site
 * always loads fresh from the server.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch {
        data = { title: 'بيتزا عزيز', body: event.data ? event.data.text() : '' };
    }
    // Only a page of this site: '/orders' yes, '//elsewhere' or 'https://…' no.
    const url = typeof data.url === 'string' && /^\/(?![\/\\])/.test(data.url) ? data.url : '/';
    event.waitUntil(
        self.registration.showNotification(data.title || 'بيتزا عزيز', {
            body: data.body || '',
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
            dir: 'rtl',
            lang: 'ar',
            tag: data.tag || undefined,
            renotify: Boolean(data.tag),
            vibrate: [120, 60, 120],
            data: { url },
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    let url = new URL(event.notification.data?.url || '/', self.location.origin);
    if (url.origin !== self.location.origin) url = new URL('/', self.location.origin);
    url = url.href;
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
            // Reuse an open tab of the site if there is one.
            for (const win of windows) {
                if (new URL(win.url).origin === self.location.origin && 'focus' in win) {
                    win.navigate(url).catch(() => {});
                    return win.focus();
                }
            }
            return self.clients.openWindow(url);
        })
    );
});
