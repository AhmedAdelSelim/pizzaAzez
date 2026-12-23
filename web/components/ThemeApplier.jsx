'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useStoreStatus } from '@/hooks/useStoreStatus';
import { DEFAULT_THEME, THEME_STORAGE_KEY, applyTheme, isAdminPath } from '@/lib/themes';

/**
 * Applies the theme the admin picked to the customer pages, live: it arrives
 * with the store status (polled, and pushed over SSE when the admin changes
 * it). Remembered locally so the next visit paints in the right colours from
 * the start (see themeBootScript).
 */
export default function ThemeApplier() {
    const status = useStoreStatus();
    const pathname = usePathname();
    const chosen = status?.theme;

    useEffect(() => {
        if (chosen) {
            try {
                localStorage.setItem(THEME_STORAGE_KEY, chosen);
            } catch {
                /* private mode: just no head start next visit */
            }
        }
        let id = chosen;
        if (!id) {
            try {
                id = localStorage.getItem(THEME_STORAGE_KEY);
            } catch {
                id = null;
            }
        }
        applyTheme(isAdminPath(pathname) ? DEFAULT_THEME : id || DEFAULT_THEME);
    }, [chosen, pathname]);

    return null;
}
