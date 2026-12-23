'use client';

import { useEffect, useState } from 'react';
import { onNetworkActivity } from '@/lib/api';

/**
 * A thin moving bar across the top of the admin screens while anything is
 * being loaded or saved, first loads and background refreshes alike.
 *
 * Waits a moment before appearing so a request that answers instantly does
 * not flash it.
 */
const SHOW_AFTER_MS = 150;

export default function ActivityBar() {
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let timer = null;
        const off = onNetworkActivity((count) => {
            clearTimeout(timer);
            if (count > 0) timer = setTimeout(() => setBusy(true), SHOW_AFTER_MS);
            else setBusy(false);
        });
        return () => {
            clearTimeout(timer);
            off();
        };
    }, []);

    return (
        <div
            role="progressbar"
            aria-label="بنحمّل"
            aria-hidden={!busy}
            data-testid="admin-activity-bar"
            data-busy={busy || undefined}
            className="az-activity-bar pointer-events-none fixed inset-x-0 top-0 z-[90] h-[3px] overflow-hidden transition-opacity duration-300"
            style={{ opacity: busy ? 1 : 0 }}
        >
            <span className="az-activity-bar__run absolute inset-y-0 left-0 w-1/3 rounded-full bg-gradient-to-l from-secondary via-star to-primary shadow-[0_0_10px_rgba(232,93,44,0.8)]" />
        </div>
    );
}
