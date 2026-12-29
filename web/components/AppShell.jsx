'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import BottomTabs from './BottomTabs';
import Logo from './Logo';
import NetworkGuard from './NetworkGuard';
import ActivityBar from './admin/ActivityBar';
import NewOrderAlarm from './admin/NewOrderAlarm';
import OrderStatusNotifier from './OrderStatusNotifier';
import StoreClosedBanner from './StoreClosedBanner';
import ThemeApplier from './ThemeApplier';
import UpdateChecker from './UpdateChecker';
import VipStatusNotifier from './VipStatusNotifier';
import WelcomeGuide from './WelcomeGuide';
import { useAuth } from '@/context/AuthContext';
import { startPwa } from '@/lib/pwa';
import { cx } from '@/lib/utils';

/** Routes reachable without a session. */
const PUBLIC_ROUTES = ['/login', '/register'];

/**
 * Mirrors the RN AppNavigator: unauthenticated users get the auth stack,
 * admins land on the dashboard, everyone else gets the tabbed storefront.
 */
export default function AppShell({ children }) {
    const { token, user, isInitialLoading, sessionExpired } = useAuth();
    const pathname = usePathname();
    const router = useRouter();

    const isPublic = PUBLIC_ROUTES.includes(pathname);
    const isAdminRoute = pathname.startsWith('/admin');

    // Service worker (notifications) and the install prompt, once per visit.
    useEffect(() => {
        startPwa();
    }, []);

    useEffect(() => {
        if (isInitialLoading) return;

        if (!token && !isPublic) {
            router.replace(sessionExpired ? '/login?expired=1' : '/login');
            return;
        }
        if (token && isPublic) {
            router.replace(user?.role === 'admin' ? '/admin' : '/');
            return;
        }
        if (token && isAdminRoute && user?.role !== 'admin') {
            router.replace('/');
        }
    }, [isInitialLoading, token, sessionExpired, user?.role, isPublic, isAdminRoute, router]);

    if (isInitialLoading) {
        return (
            <div className="grid min-h-dvh place-items-center bg-background">
                <div className="flex flex-col items-center">
                    <Logo size={120} tagline="بيتزا عزيز" />
                </div>
            </div>
        );
    }

    // Avoid flashing protected content during the redirect above.
    if ((!token && !isPublic) || (token && isPublic)) {
        return <div className="min-h-dvh bg-background" />;
    }

    // Tabs stay visible on every customer-facing route. Full-screen views
    // (story viewer / composer) paint over them with their own z-50 overlay.
    const showTabs = Boolean(token) && user?.role !== 'admin';
    // The admin area takes the whole window: its side menu sits at the edge and
    // AdminShell sets the width of the screen beside it.
    const fullWidth = isAdminRoute && user?.role === 'admin';

    return (
        <>
            <NetworkGuard />
            <UpdateChecker />
            {user?.role === 'admin' && <ActivityBar />}
            {showTabs && <div aria-hidden className="az-ambient" />}
            <div className={cx('flex min-h-dvh flex-col', !fullWidth && 'app-width', !showTabs && 'bg-background')}>
                {/* First, so a theme's top decoration (Ramadan flags) sits above everything. */}
                <ThemeApplier />
                {/* In the page flow rather than fixed, so it never covers a control. */}
                {user?.role === 'admin' && <NewOrderAlarm />}
                {token && user?.role !== 'admin' && <OrderStatusNotifier />}
                {token && user?.role !== 'admin' && <VipStatusNotifier />}
                {token && user?.role !== 'admin' && <StoreClosedBanner />}
                {token && user?.role !== 'admin' && <WelcomeGuide />}
                <div className={showTabs ? 'flex flex-1 flex-col pb-tabbar' : 'flex flex-1 flex-col'}>
                    {children}
                </div>
            </div>
            {showTabs && <BottomTabs />}
        </>
    );
}
