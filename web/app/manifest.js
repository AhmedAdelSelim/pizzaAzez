/**
 * Lets customers (and the admin tablet) add the site to the home screen and
 * open it full screen like an app. Served at /manifest.webmanifest.
 */
export default function manifest() {
    return {
        name: 'بيتزا عزيز',
        short_name: 'بيتزا عزيز',
        description: 'اطلب بيتزا وفطير من بيتزا عزيز بالزرقا وتابع طلبك لحد باب البيت',
        lang: 'ar',
        dir: 'rtl',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1A1A2E',
        theme_color: '#1A1A2E',
        icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
    };
}
