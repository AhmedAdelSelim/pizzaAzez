import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { CommonActions } from '@react-navigation/native';
import { COLORS } from '../../theme/theme';
import { AdminProvider } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { useSSE } from '../../context/SSEContext';
import api from '../../services/api';
import { navigationRef } from '../../utils/navigationUtils';
import AdminNav, { ADMIN_HOME } from './AdminNav';

/** From this width up the menu stays on screen; below it, it is a drawer. */
const WIDE = 768;
const MENU_WIDTH = 260;

/**
 * The admin area: the side menu, and the chosen screen in the space beside it.
 * `children` is a function given `wide` and the listener that reports which
 * screen is open, both for the admin navigator.
 */
export default function AdminShell({ children }) {
    const { token } = useAuth();
    const sse = useSSE();
    const { width } = useWindowDimensions();
    const wide = width >= WIDE;

    const [current, setCurrent] = useState(ADMIN_HOME);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [stats, setStats] = useState(null);
    const [statsLoading, setStatsLoading] = useState(false);

    // Live updates use this one: no spinner on the dashboard for each order.
    const refreshStats = useCallback(async () => {
        try {
            setStats(await api.getAdminStats(token));
        } catch (error) {
            console.error('Stats Error:', error);
        }
    }, [token]);

    // First called by the dashboard, which is always the first screen shown.
    const loadStats = useCallback(async () => {
        setStatsLoading(true);
        await refreshStats();
        setStatsLoading(false);
    }, [refreshStats]);

    useEffect(() => {
        if (!sse) return;
        const events = ['new_order', 'order_updated', 'vip_request', 'vip_updated'];
        const offs = events.map((event) => sse.on(event, refreshStats));
        return () => offs.forEach((off) => off());
    }, [sse, refreshStats]);

    const closeMenu = useCallback(() => setDrawerOpen(false), []);
    const openMenu = useCallback(() => setDrawerOpen(true), []);

    // Swap the open screen rather than piling screens up: the stack is always
    // the dashboard plus the chosen one, so back leads to the dashboard.
    const goTo = useCallback(
        (screen) => {
            setDrawerOpen(false);
            if (!navigationRef.isReady()) return;
            navigationRef.dispatch((state) => {
                const routes = [state.routes[0]];
                if (screen !== ADMIN_HOME) routes.push({ name: screen });
                return CommonActions.reset({ ...state, routes, index: routes.length - 1 });
            });
            // The dashboard refreshes the counters itself when it is shown.
            if (screen !== ADMIN_HOME) refreshStats();
        },
        [refreshStats]
    );

    const screenListeners = useMemo(
        () => ({
            state: (e) => {
                const state = e.data?.state;
                const name = state?.routes?.[state.index]?.name;
                if (name) setCurrent(name);
            },
        }),
        []
    );

    const value = useMemo(
        () => ({ stats, statsLoading, loadStats, openMenu: wide ? null : openMenu }),
        [stats, statsLoading, loadStats, wide, openMenu]
    );

    const nav = (onClose) => <AdminNav current={current} stats={stats} onSelect={goTo} onClose={onClose} />;

    return (
        <AdminProvider value={value}>
            <View style={styles.row}>
                {wide && <View style={styles.menu}>{nav()}</View>}
                <View style={styles.screen}>{children({ wide, screenListeners })}</View>
            </View>

            {!wide && (
                <Modal
                    visible={drawerOpen}
                    transparent
                    statusBarTranslucent
                    animationType="fade"
                    onRequestClose={closeMenu}
                >
                    <View style={styles.overlay}>
                        <View style={[styles.menu, styles.drawer]}>{nav(closeMenu)}</View>
                        <Pressable style={styles.backdrop} onPress={closeMenu} accessibilityLabel="إغلاق القائمة" />
                    </View>
                </Modal>
            )}
        </AdminProvider>
    );
}

// The app runs right-to-left, so the first child of a row is on the right.
const styles = StyleSheet.create({
    row: { flex: 1, flexDirection: 'row', backgroundColor: COLORS.background },
    screen: { flex: 1 },
    menu: { width: MENU_WIDTH, backgroundColor: COLORS.surface },
    drawer: { maxWidth: '85%' },
    overlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.6)' },
    backdrop: { flex: 1 },
});
