'use client';

import { useSyncExternalStore } from 'react';

/**
 * The current time, ticking once a minute, shared by every caller (one timer
 * for the whole page). Lets "من 5 دقايق" become "من 6 دقايق" without a reload.
 */
let now = Date.now();
const listeners = new Set();
let timer = null;

function subscribe(listener) {
    listeners.add(listener);
    if (!timer) {
        timer = setInterval(() => {
            now = Date.now();
            listeners.forEach((l) => l());
        }, 60_000);
    }
    return () => {
        listeners.delete(listener);
        if (!listeners.size) {
            clearInterval(timer);
            timer = null;
        }
    };
}

export function useNow() {
    return useSyncExternalStore(subscribe, () => now, () => now);
}
