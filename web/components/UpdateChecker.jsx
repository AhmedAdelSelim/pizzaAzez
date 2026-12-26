'use client';

import { useEffect, useState } from 'react';
import Icon from './Icon';

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID || 'dev';
const CHECK_EVERY_MS = 2 * 60 * 1000;
const CHUNK_ERROR = /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

/**
 * After a new version goes live, a page left open (like the admin tablet)
 * still runs the old one and can get stuck loading. This notices: it asks
 * /version every couple of minutes and when the page comes back into view.
 * - If the page is in the background, it refreshes itself on return.
 * - If it's in use, it shows a small "new version" bar to tap.
 * - If the old version fails to load a piece of the site, it refreshes once.
 */
export default function UpdateChecker() {
    const [stale, setStale] = useState(false);

    useEffect(() => {
        if (BUILD === 'dev') return undefined;
        let isStale = false;
        let hiddenSinceStale = false;

        const check = async () => {
            if (isStale) return;
            try {
                const res = await fetch('/version', { cache: 'no-store' });
                const { version } = await res.json();
                if (version && version !== 'dev' && version !== BUILD) {
                    isStale = true;
                    hiddenSinceStale = document.hidden;
                    setStale(true);
                }
            } catch {
                // Offline or a hiccup: try again next time.
            }
        };

        const onVisibility = () => {
            if (document.hidden) {
                if (isStale) hiddenSinceStale = true;
                return;
            }
            // Back in view: nothing was lost by refreshing while away.
            if (isStale && hiddenSinceStale) window.location.reload();
            else check();
        };

        const reloadOnce = () => {
            const key = `@pizzaAzez_chunk_reload_${BUILD}`;
            try {
                if (sessionStorage.getItem(key)) return;
                sessionStorage.setItem(key, '1');
            } catch {
                return;
            }
            window.location.reload();
        };
        const onError = (e) => {
            const msg = `${e?.message || ''} ${e?.error?.name || ''} ${e?.error?.message || ''}`;
            if (CHUNK_ERROR.test(msg)) reloadOnce();
        };
        const onRejection = (e) => {
            const r = e?.reason;
            if (CHUNK_ERROR.test(`${r?.name || ''} ${r?.message || r || ''}`)) reloadOnce();
        };

        const timer = setInterval(check, CHECK_EVERY_MS);
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('focus', check);
        window.addEventListener('error', onError);
        window.addEventListener('unhandledrejection', onRejection);
        check();
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('focus', check);
            window.removeEventListener('error', onError);
            window.removeEventListener('unhandledrejection', onRejection);
        };
    }, []);

    if (!stale) return null;
    return (
        <div
            role="status"
            data-testid="update-banner"
            className="fixed inset-x-0 top-0 z-[120] flex justify-center p-2"
        >
            <div className="flex items-center gap-3 rounded-2xl bg-text px-4 py-2.5 text-sm text-background shadow-lg">
                <Icon name="sparkles-outline" size={18} />
                <span className="font-semibold">فيه نسخة جديدة من الموقع</span>
                <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white"
                >
                    حدّث
                </button>
            </div>
        </div>
    );
}
