/**
 * Installing the site as an app, and its notifications.
 *
 * - The service worker (public/sw.js) is registered once at start-up; it
 *   only shows notifications and caches nothing.
 * - Chrome/Edge/Android fire `beforeinstallprompt` once, early; we keep it so
 *   an "install the app" button can show the real install dialog later.
 *   iPhone has no such dialog: the customer adds it from Safari's share menu.
 * - Notifications use web push. On iPhone they only work once the site is
 *   installed to the home screen (iOS 16.4+).
 */
import { useSyncExternalStore } from 'react';
import api from '@/lib/api';

let installEvent = null;
let installed = false;
let version = 0;
const listeners = new Set();
const bump = () => {
    version++;
    listeners.forEach((fn) => fn());
};
const subscribe = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
};

const isBrowser = () => typeof window !== 'undefined';

/** Opened from the home-screen icon rather than a browser tab. */
export function isStandalone() {
    if (!isBrowser()) return false;
    return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function isIos() {
    if (!isBrowser()) return false;
    const ua = window.navigator.userAgent;
    return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

let started = false;
/** Call once at start-up: registers the service worker and listens for install events. */
export function startPwa() {
    if (!isBrowser() || started) return;
    started = true;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        installEvent = e;
        bump();
    });
    window.addEventListener('appinstalled', () => {
        installEvent = null;
        installed = true;
        bump();
    });
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
    }
}

/**
 * What the install button can do here: 'prompt' (real install dialog),
 * 'ios' (show the share-menu steps), or null (installed already / not possible).
 */
export function useInstall() {
    useSyncExternalStore(
        subscribe,
        () => version,
        () => 0
    );
    if (!isBrowser() || installed || isStandalone()) return { mode: null };
    if (installEvent) return { mode: 'prompt' };
    if (isIos()) return { mode: 'ios' };
    return { mode: null };
}

/** Show the browser's install dialog. Resolves true if the customer accepted. */
export async function promptInstall() {
    const e = installEvent;
    if (!e) return false;
    installEvent = null;
    bump();
    e.prompt();
    const choice = await e.userChoice.catch(() => null);
    if (choice?.outcome === 'accepted') installed = true;
    bump();
    return choice?.outcome === 'accepted';
}

/* ───────────── Notifications ───────────── */

export function pushSupported() {
    return isBrowser() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/**
 * Where notifications stand on this device:
 * 'unsupported' | 'needs-install' (iPhone in Safari) | 'denied' | 'on' | 'off'
 */
export async function pushState() {
    if (isIos() && !isStandalone()) return 'needs-install';
    if (!pushSupported()) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager.getSubscription();
    return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

function keyBytes(base64) {
    const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    const raw = window.atob(padded);
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Ask permission and subscribe this device. Throws a message to show if it can't. */
export async function enablePush(token) {
    if (!pushSupported()) throw new Error('الجهاز ده مش بيدعم الإشعارات');
    const { key } = await api.getPushKey();
    if (!key) throw new Error('الإشعارات مش متاحة دلوقتي');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
        throw new Error('لازم توافق على الإشعارات — ولو رفضتها قبل كده فعّلها من إعدادات المتصفح');
    }
    startPwa();
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    await api.pushSubscribe(sub.toJSON(), token);
    return 'on';
}

export async function disablePush(token) {
    if (!pushSupported()) return 'off';
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
        await api.pushUnsubscribe(sub.endpoint, token).catch(() => {});
        await sub.unsubscribe().catch(() => {});
    }
    return 'off';
}
