import path from 'node:path';

/** @type {import('next').NextConfig} */
const nextConfig = {
    // The RN app one level up has its own lockfile; pin the root to this app.
    turbopack: {
        root: path.dirname(new URL(import.meta.url).pathname),
    },
    env: {
        // The version this bundle was built from; /version reports the live
        // one, and open pages offer a refresh when they differ.
        NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA || 'dev',
    },
    async headers() {
        return [
            {
                // The service worker must always be fetched fresh, or a phone
                // keeps running an old copy.
                source: '/sw.js',
                headers: [
                    { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
                    { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
                    { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
                ],
            },
        ];
    },
};

export default nextConfig;
