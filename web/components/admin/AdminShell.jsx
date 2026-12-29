'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminNav from './AdminNav';
import { AdminProvider } from '@/context/AdminContext';
import { useAuth } from '@/context/AuthContext';
import { useSSE } from '@/context/SSEContext';
import { useApiResource } from '@/hooks/useApiResource';
import api from '@/lib/api';

/** Anything that can move a counter in the menu or on the dashboard. */
const STATS_EVENTS = ['new_order', 'order_updated', 'resync', 'vip_request', 'vip_updated'];

/**
 * The admin area: a side menu that stays put, and the chosen screen in the
 * space beside it. Below `lg` the menu is a drawer, opened from PageHeader.
 */
export default function AdminShell({ children }) {
    const { token, user } = useAuth();
    const sse = useSSE();
    const pathname = usePathname();
    const isAdmin = user?.role === 'admin';

    const fetchStats = useCallback(() => api.getAdminStats(token), [token]);
    const {
        data: stats,
        loading,
        refreshing,
        error,
        reload,
    } = useApiResource(fetchStats, { enabled: Boolean(token) && isAdmin });

    useEffect(() => {
        if (!sse || !isAdmin) return;
        const offs = STATS_EVENTS.map((event) => sse.on(event, reload));
        return () => offs.forEach((off) => off());
    }, [sse, isAdmin, reload]);

    // The drawer belongs to the screen it was opened on, so going anywhere
    // else (browser back included) closes it.
    const [openedOn, setOpenedOn] = useState(null);
    const drawerOpen = openedOn === pathname;
    const openMenu = useCallback(() => setOpenedOn(pathname), [pathname]);
    const closeMenu = useCallback(() => setOpenedOn(null), []);

    useEffect(() => {
        if (!drawerOpen) return;
        const onKey = (e) => e.key === 'Escape' && closeMenu();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [drawerOpen, closeMenu]);

    const value = useMemo(
        () => ({ stats, loading, refreshing, error, reload, openMenu }),
        [stats, loading, refreshing, error, reload, openMenu]
    );

    // AppShell is about to redirect: no admin controls for anyone else.
    if (!isAdmin) return children;

    return (
        <AdminProvider value={value}>
            <div className="flex flex-1">
                <aside className="sticky top-0 hidden h-dvh w-adminnav shrink-0 self-start border-e border-border bg-surface lg:block">
                    <AdminNav pathname={pathname} stats={stats} />
                </aside>
                <div className="flex min-w-0 flex-1 flex-col">
                    <div className="app-width flex flex-1 flex-col">{children}</div>
                </div>
            </div>

            {drawerOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="قائمة الإدارة"
                    onClick={closeMenu}
                    className="fixed inset-0 z-[70] bg-black/70 animate-fade-in lg:hidden"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="h-full w-adminnav max-w-[85vw] border-e border-border bg-surface"
                    >
                        <AdminNav pathname={pathname} stats={stats} onClose={closeMenu} />
                    </div>
                </div>
            )}
        </AdminProvider>
    );
}
