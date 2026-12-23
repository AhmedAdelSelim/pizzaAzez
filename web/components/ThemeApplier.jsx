'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { useStoreStatus } from '@/hooks/useStoreStatus';
import {
    DEFAULT_THEME,
    THEME_PREVIEW_KEY,
    THEME_PREVIEW_PARAM,
    THEME_STORAGE_KEY,
    applyTheme,
    isAdminPath,
    isThemeId,
    themeById,
} from '@/lib/themes';

const read = (store, key) => {
    try {
        return store.getItem(key);
    } catch {
        return null;
    }
};

const PREVIEW_EVENT = 'az-theme-preview';

function readPreview() {
    const id = read(sessionStorage, THEME_PREVIEW_KEY);
    return isThemeId(id) ? id : null;
}

function subscribePreview(onChange) {
    window.addEventListener(PREVIEW_EVENT, onChange);
    return () => window.removeEventListener(PREVIEW_EVENT, onChange);
}

/**
 * Applies the theme the admin picked to the customer pages, live: it arrives
 * with the store status (polled, and pushed over SSE when the admin changes
 * it). Remembered locally so the next visit paints in the right colours from
 * the start (see themeBootScript).
 *
 * `?theme_preview=<id>` (the admin's "try it on the site" link) shows another
 * theme in this tab only, until "خروج" is pressed; customers never see it.
 */
export default function ThemeApplier() {
    const status = useStoreStatus();
    const pathname = usePathname();
    const chosen = status?.theme;
    // The boot script (lib/themes.js) has already saved a preview from the
    // link into sessionStorage before React starts.
    const preview = useSyncExternalStore(subscribePreview, readPreview, () => null);

    useEffect(() => {
        if (chosen) {
            try {
                localStorage.setItem(THEME_STORAGE_KEY, chosen);
            } catch {
                /* private mode: just no head start next visit */
            }
        }
        const id = preview || chosen || read(localStorage, THEME_STORAGE_KEY) || DEFAULT_THEME;
        applyTheme(isAdminPath(pathname) ? DEFAULT_THEME : id);
    }, [chosen, preview, pathname]);

    if (!preview || isAdminPath(pathname)) return null;

    const theme = themeById(preview);
    const exit = () => {
        try {
            sessionStorage.removeItem(THEME_PREVIEW_KEY);
        } catch {
            /* nothing stored */
        }
        const url = new URL(window.location.href);
        url.searchParams.delete(THEME_PREVIEW_PARAM);
        window.history.replaceState(null, '', url);
        window.dispatchEvent(new Event(PREVIEW_EVENT));
    };

    return (
        <div
            role="status"
            className="fixed inset-x-0 bottom-[calc(var(--spacing-tabbar)+0.75rem)] z-[60] mx-auto flex w-fit max-w-[92vw] items-center gap-2 rounded-full border border-ink/15 bg-surface/95 py-1.5 ps-4 pe-1.5 text-xs font-semibold text-text shadow-lg-soft backdrop-blur"
        >
            <span aria-hidden>{theme.emoji}</span>
            <span className="truncate">بتجرب ثيم {theme.name} — العملاء مش شايفينه</span>
            <button
                type="button"
                onClick={exit}
                className="rounded-full bg-primary px-3 py-1.5 text-[11px] font-bold text-white transition active:scale-95"
            >
                خروج
            </button>
        </div>
    );
}
