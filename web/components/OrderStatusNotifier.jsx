'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Icon from './Icon';
import { useAuth } from '@/context/AuthContext';
import { useSSE } from '@/context/SSEContext';
import { useUI } from '@/context/UIContext';
import api from '@/lib/api';
import { storage } from '@/lib/storage';

/**
 * Tells a customer, on whatever page they are, every time their order moves:
 * accepted, in the oven, on the way, delivered. A cancellation is a dialog
 * carrying the admin's reason, and closing it takes them back to the home page.
 *
 * Live events alone are not enough: a phone drops the connection while the
 * screen is locked or the tab is in the background, and an update sent then is
 * gone. So the last status seen for each order is kept, and whenever the
 * connection comes back or the page is shown again the orders are re-read and
 * any change missed in between is announced.
 *
 * The orders page keeps its own list in step; this only announces.
 */

const STEPS = {
    preparing: {
        title: 'تم قبول طلبك 👨‍🍳',
        message: 'المطبخ بدأ تحضير طلبك الآن',
        image: '/images/preparing.png',
        color: '#FF9800',
    },
    baking: {
        title: 'طلبك في الفرن 🔥',
        message: 'دقائق ويكون جاهز وساخن',
        image: '/images/baking.png',
        color: '#E85D2C',
    },
    shipping: {
        title: 'طلبك في الطريق إليك 🛵',
        message: 'الطيار خرج بطلبك، جهّز نفسك!',
        image: '/images/shipping.png',
        color: '#2196F3',
    },
    delivered: {
        title: 'وصل طلبك! 😋',
        message: 'بالهنا والشفا، نتمنى يعجبك',
        icon: 'checkmark-circle',
        color: '#4CAF50',
    },
};

const SHOW_FOR = 7000;
const seenKey = (userId) => `@pizzaAzez_order_status_seen_${userId}`;

/** A soft two-note chime, made on the fly so there is no file to load. */
function chime() {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) {
            const ctx = new Ctx();
            [660, 880].forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.value = freq;
                const start = ctx.currentTime + i * 0.18;
                gain.gain.setValueAtTime(0.0001, start);
                gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
                osc.connect(gain).connect(ctx.destination);
                osc.start(start);
                osc.stop(start + 0.4);
            });
            setTimeout(() => ctx.close().catch(() => {}), 1000);
        }
    } catch {
        // No sound is fine: the card is the message.
    }
    navigator.vibrate?.([120, 60, 120]);
}

export default function OrderStatusNotifier() {
    const sse = useSSE();
    const { user, token } = useAuth();
    const { alert } = useUI();
    const router = useRouter();
    const pathname = usePathname();
    const [card, setCard] = useState(null);
    const hideTimer = useRef(null);
    const userId = user?.id;

    const readSeen = useCallback(
        () => (userId ? storage.getJSON(seenKey(userId), null) : null),
        [userId]
    );
    const markSeen = useCallback(
        (orderId, status) => {
            if (!userId) return;
            storage.setJSON(seenKey(userId), { ...(readSeen() || {}), [orderId]: status });
        },
        [userId, readSeen]
    );

    const announce = useCallback(
        async ({ orderId, status, previousStatus, reason }) => {
            const number = String(orderId).slice(-6).toUpperCase();
            if (status === 'cancelled') {
                chime();
                const rejected = previousStatus === 'pending';
                await alert(
                    rejected ? 'تم رفض طلبك ❌' : 'تم إلغاء طلبك ❌',
                    `طلب رقم #${number}\nالسبب: ${reason || 'لم يُذكر سبب'}`
                );
                // Nothing left to follow on this order: back to the menu.
                router.replace('/');
                return;
            }
            const step = STEPS[status];
            if (!step) return;
            chime();
            clearTimeout(hideTimer.current);
            setCard({ ...step, number, key: `${orderId}-${status}` });
            hideTimer.current = setTimeout(() => setCard(null), SHOW_FOR);
        },
        [alert, router]
    );

    // Live updates.
    useEffect(() => {
        if (!sse) return;
        return sse.on('order_status', (data) => {
            if (!data?.orderId || !data.status) return;
            if (readSeen()?.[data.orderId] === data.status) return;
            markSeen(data.orderId, data.status);
            announce(data);
        });
    }, [sse, announce, readSeen, markSeen]);

    // Anything that changed while the connection was down.
    const catchUp = useCallback(async () => {
        if (!token || !userId) return;
        let orders;
        try {
            orders = await api.getOrders(token);
        } catch {
            return; // offline: try again on the next reconnect or visit
        }
        if (!Array.isArray(orders)) return;

        // Read after the fetch, so a live update that landed meanwhile counts.
        const seen = readSeen();
        const next = { ...(seen || {}) };
        const missed = [];
        for (const order of orders) {
            const before = seen?.[order.id] ?? 'pending';
            next[order.id] = order.status;
            // On the first visit from this browser, today's statuses are the
            // baseline: there is nothing to say about orders from before.
            if (seen && before !== order.status) {
                missed.push({
                    orderId: order.id,
                    status: order.status,
                    previousStatus: before,
                    reason: order.rejection_reason,
                });
            }
        }
        storage.setJSON(seenKey(userId), next);
        // One at a time, so each cancellation is read before the next.
        for (const update of missed) await announce(update);
    }, [token, userId, readSeen, announce]);

    useEffect(() => {
        if (!sse) return;
        const off = sse.on('connected', catchUp);
        // Already connected before this mounted: that event has been and gone.
        if (sse.connected) Promise.resolve().then(catchUp);
        const onVisible = () => document.visibilityState === 'visible' && catchUp();
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            off();
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [sse, catchUp]);

    useEffect(() => () => clearTimeout(hideTimer.current), []);

    if (!card) return null;

    const close = () => {
        clearTimeout(hideTimer.current);
        setCard(null);
    };

    return (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-[105] flex justify-center px-4">
            <div
                key={card.key}
                role="status"
                data-testid="order-status-card"
                className="az-glass pointer-events-auto relative flex w-full max-w-md items-center overflow-hidden rounded-2xl border border-white/10 p-3 pe-10 animate-drop-in"
                style={{ boxShadow: `0 18px 40px rgba(0,0,0,0.45), 0 0 0 1px ${card.color}66` }}
            >
                {/* Tapping the card opens the order. */}
                <button
                    type="button"
                    onClick={() => {
                        close();
                        if (pathname !== '/orders') router.push('/orders');
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-start"
                >
                    <span
                        className="grid size-14 shrink-0 place-items-center rounded-2xl"
                        style={{ background: `${card.color}26` }}
                    >
                        {card.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={card.image} alt="" className="size-11 object-contain animate-bob" />
                        ) : (
                            <Icon name={card.icon} size={34} color={card.color} />
                        )}
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-semibold text-muted">طلب #{card.number}</span>
                        <span className="block text-base font-extrabold text-text">{card.title}</span>
                        <span className="block truncate text-xs text-text-secondary/80">{card.message}</span>
                    </span>
                </button>
                <button
                    type="button"
                    onClick={close}
                    aria-label="إغلاق"
                    className="absolute end-2 top-2 grid size-7 place-items-center rounded-full text-muted hover:text-text"
                >
                    <Icon name="close" size={16} />
                </button>
                {/* Shrinks away over the time the card stays up. */}
                <span
                    aria-hidden
                    className="absolute inset-x-0 bottom-0 h-1 animate-fill"
                    style={{
                        background: card.color,
                        '--fill-time': `${SHOW_FOR}ms`,
                        animationDirection: 'reverse',
                    }}
                />
            </div>
        </div>
    );
}
