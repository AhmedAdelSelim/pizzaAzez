'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { useSSE } from '@/context/SSEContext';
import api from '@/lib/api';

/**
 * Whether the shop is taking orders right now, shared by every component that
 * asks (one request, not one per banner). Refreshed every minute, when the tab
 * comes back into view, and instantly when an admin changes the hours.
 *
 * `null` until the first answer: callers treat unknown as open so nothing is
 * blocked by a slow request; the server has the final say at checkout anyway.
 */
let status = null;
const listeners = new Set();
let timer = null;

function set(next) {
    status = next;
    listeners.forEach((l) => l());
}

function refresh() {
    return api.getStoreStatus().then(set, () => {});
}

function subscribe(listener) {
    listeners.add(listener);
    if (listeners.size === 1) {
        refresh();
        timer = setInterval(refresh, 60_000);
        document.addEventListener('visibilitychange', onVisible);
    }
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        }
    };
}

function onVisible() {
    if (document.visibilityState === 'visible') refresh();
}

export function useStoreStatus() {
    const sse = useSSE();
    useEffect(() => sse?.on?.('store_status', (next) => next && set(next)), [sse]);
    return useSyncExternalStore(subscribe, () => status, () => null);
}

/** '14:30' → '2:30 م' */
export function formatTime(hhmm) {
    const match = /^(\d{2}):(\d{2})$/.exec(hhmm || '');
    if (!match) return hhmm || '';
    const h = Number(match[1]);
    return `${h % 12 || 12}:${match[2]} ${h < 12 ? 'ص' : 'م'}`;
}
