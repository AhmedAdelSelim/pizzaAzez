'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { useAuth } from '@/context/AuthContext';
import { useSSE } from '@/context/SSEContext';
import api from '@/lib/api';
import { alarmSoundUrl } from '@/lib/alarmSound';
import { storage } from '@/lib/storage';

const ORDERS_PAGE = '/admin/orders';

/**
 * Ids of pending orders this browser has already shown the admin. Orders carry
 * only a date, not a time, so "new" means "pending and not in this list".
 * Only pending ids are kept, so the list stays small.
 */
const SEEN_KEY = '@pizzaAzez_seen_pending_orders';
const readSeen = () => {
    const ids = storage.getJSON(SEEN_KEY);
    return Array.isArray(ids) ? new Set(ids) : null;
};
const writeSeen = (ids) => storage.setJSON(SEEN_KEY, [...new Set(ids)]);
const addSeen = (ids) => writeSeen([...(readSeen() || []), ...ids]);

/**
 * Rings on every admin screen when an order arrives, and keeps ringing until the
 * admin opens the orders page. Survives a reload and a dropped connection: on
 * load and on every reconnect it asks the server which pending orders exist.
 *
 * On the orders page itself a new order gets a single chime instead.
 */
/**
 * Only an admin session may ever ring. AppShell already mounts this for admins
 * alone; checking again here means no future caller can put the alarm, its
 * order polling or its sound in front of a customer by mistake.
 */
export default function NewOrderAlarm() {
    const { user } = useAuth();
    return user?.role === 'admin' ? <AdminOrderAlarm /> : null;
}

function AdminOrderAlarm() {
    const { token } = useAuth();
    const sse = useSSE();
    const pathname = usePathname();
    const onOrdersPage = pathname === ORDERS_PAGE;

    const [unseen, setUnseen] = useState([]);
    const [sound, setSound] = useState('idle'); // idle | playing | blocked
    // True once a check has run on a live connection: from then on no order
    // can slip past unannounced.
    const [armed, setArmed] = useState(false);
    const audioRef = useRef(null);
    const onOrdersPageRef = useRef(onOrdersPage);
    useEffect(() => {
        onOrdersPageRef.current = onOrdersPage;
    }, [onOrdersPage]);
    // What is ringing right now, for sync() to read without re-creating it.
    const unseenRef = useRef(unseen);
    useEffect(() => {
        unseenRef.current = unseen;
    }, [unseen]);

    // Opening the orders page is what silences it: clear now, during render,
    // and let the effect below record the queue as seen.
    const [wasOnOrdersPage, setWasOnOrdersPage] = useState(onOrdersPage);
    if (onOrdersPage !== wasOnOrdersPage) {
        setWasOnOrdersPage(onOrdersPage);
        if (onOrdersPage) setUnseen([]);
    }

    /** Reconcile with the server's order list. */
    const applyOrders = useCallback((orders) => {
        const pending = orders.filter((o) => o.status === 'pending').map((o) => o.id);
        const handled = new Set(orders.filter((o) => o.status !== 'pending').map((o) => o.id));
        const seen = readSeen();

        if (onOrdersPageRef.current) {
            writeSeen(pending);
            setUnseen([]);
            return;
        }

        // This fetch can race a live new_order: the order may already be ringing
        // and in this list, or ringing and not yet in it. Either way it keeps
        // ringing; only the server showing it handled takes it off.
        const ringing = unseenRef.current;
        if (!seen) {
            // First visit on this browser: the existing queue counts as seen.
            writeSeen(pending.filter((id) => !ringing.includes(id)));
            setUnseen((prev) => prev.filter((id) => !handled.has(id)));
            return;
        }
        writeSeen(pending.filter((id) => seen.has(id)));
        setUnseen((prev) => [
            ...new Set([...prev.filter((id) => !handled.has(id)), ...pending.filter((id) => !seen.has(id))]),
        ]);
    }, []);

    // Offline or server down: keep whatever is ringing.
    const sync = useCallback(
        () => api.getAdminOrders(token).then(applyOrders, () => {}),
        [token, applyOrders],
    );

    useEffect(() => {
        if (token) sync();
    }, [token, sync]);

    useEffect(() => {
        if (!sse) return;
        const offNew = sse.on('new_order', (order) => {
            if (!order?.id) return void sync();
            // An order an admin entered is already accepted: nothing to ring for.
            if (order.status && order.status !== 'pending') return;
            if (onOrdersPageRef.current) {
                addSeen([order.id]);
                chimeOnce();
            } else {
                setUnseen((prev) => (prev.includes(order.id) ? prev : [...prev, order.id]));
            }
        });
        // Another admin confirmed or cancelled it: nothing left to ring for.
        const offUpdated = sse.on('order_updated', (update) => {
            if (update?.orderId && update.status && update.status !== 'pending') {
                setUnseen((prev) => prev.filter((id) => id !== update.orderId));
            }
        });
        // Every time the stream comes up, first time included: an order placed
        // while it was connecting never arrives as an event.
        const arm = () => sync().then(() => setArmed(true));
        const offConnected = sse.on('connected', arm);
        // Already connected before this mounted: that event has been and gone.
        if (sse.connected) arm();
        return () => {
            offNew();
            offUpdated();
            offConnected();
        };
    }, [sse, sync]);

    // On the orders page, sync() records every pending order as seen.
    useEffect(() => {
        if (onOrdersPage && token) sync();
    }, [onOrdersPage, token, sync]);

    const ringing = unseen.length > 0;

    // Centred over the screen until the admin hides it; hiding shrinks it to a
    // banner and the sound carries on. Each new order brings it back to the
    // centre, and it starts over once everything has been seen.
    const [minimized, setMinimized] = useState(false);
    const [shownCount, setShownCount] = useState(unseen.length);
    if (unseen.length !== shownCount) {
        setShownCount(unseen.length);
        if (unseen.length > shownCount || unseen.length === 0) setMinimized(false);
    }

    const startSound = useCallback(() => {
        const audio = audioRef.current;
        if (!audio) return;
        audio
            .play()
            .then(() => setSound('playing'))
            // Autoplay is refused until the admin has interacted with the page.
            .catch(() => setSound('blocked'));
    }, []);

    useEffect(() => {
        if (!audioRef.current) {
            audioRef.current = new Audio(alarmSoundUrl());
            audioRef.current.loop = true;
        }
        const audio = audioRef.current;
        if (!ringing) {
            audio.pause();
            audio.currentTime = 0;
            return;
        }

        startSound();
        // Any click or key press anywhere unlocks blocked audio.
        const unlock = () => startSound();
        window.addEventListener('pointerdown', unlock);
        window.addEventListener('keydown', unlock);
        navigator.vibrate?.([400, 200, 400]);

        const title = document.title;
        let flip = false;
        const blink = setInterval(() => {
            flip = !flip;
            document.title = flip ? `🔔 طلب جديد (${unseen.length})` : title;
        }, 1000);

        return () => {
            window.removeEventListener('pointerdown', unlock);
            window.removeEventListener('keydown', unlock);
            clearInterval(blink);
            document.title = title;
        };
    }, [ringing, unseen.length, startSound]);

    useEffect(() => () => audioRef.current?.pause(), []);

    const armedMarker = armed && <span hidden data-testid="new-order-alarm-armed" />;
    if (!ringing) return armedMarker || null;

    const count = unseen.length;
    const headline = count === 1 ? 'طلب جديد وصل!' : `وصلك ${count} طلبات جديدة!`;
    const soundButton = sound === 'blocked' && (
        <button
            type="button"
            onClick={startSound}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/25"
        >
            <Icon name="volume-high" size={16} />
            شغّل الصوت
        </button>
    );
    const shared = {
        'data-testid': 'new-order-alarm',
        'data-sound': sound,
        'data-orders': unseen.join(' '),
    };

    if (minimized) {
        return (
            <>
                {armedMarker}
                <div
                    role="alert"
                    {...shared}
                    className="flex items-center gap-3 bg-error px-4 py-3 text-white animate-pulse"
                >
                    <Icon name="notifications" size={24} />
                    <p className="flex-1 text-sm font-bold">{headline}</p>
                    {soundButton}
                    <Link
                        href={ORDERS_PAGE}
                        className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-error transition hover:bg-white/90"
                    >
                        عرض الطلبات
                    </Link>
                </div>
            </>
        );
    }

    return (
        <>
            {armedMarker}
            <div
                data-testid="new-order-alarm-dialog"
                // Above admin choice windows (z-100) so it can always be dismissed; below toasts.
                className="fixed inset-0 z-[105] grid place-items-center bg-black/65 p-6 backdrop-blur-sm animate-fade-in"
            >
                <div
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="new-order-alarm-title"
                    {...shared}
                    className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-error/50 bg-surface p-7 text-center shadow-[0_0_70px_rgba(255,107,107,0.45)] animate-stamp"
                >
                    <span aria-hidden className="pointer-events-none absolute inset-x-0 -top-24 mx-auto size-56 rounded-full bg-error/30 blur-3xl" />

                    {/* A bell that rings, with pulses spreading out from it. */}
                    <div className="relative mx-auto mb-5 grid size-24 place-items-center">
                        <span aria-hidden className="absolute inset-0 rounded-full bg-error/40 animate-pulse-ring" />
                        <span aria-hidden className="absolute inset-0 rounded-full bg-error/30 animate-pulse-ring" style={{ animationDelay: '0.7s' }} />
                        <span className="relative grid size-20 place-items-center rounded-full bg-gradient-to-br from-[#ff8a8a] to-error text-white shadow-[0_10px_30px_rgba(255,107,107,0.6)]">
                            <span className="animate-bell">
                                <Icon name="notifications" size={40} />
                            </span>
                        </span>
                        <span className="absolute -end-1 -top-1 grid min-w-8 place-items-center rounded-full bg-white px-2 py-0.5 text-sm font-extrabold text-error shadow-md-soft">
                            {count}
                        </span>
                    </div>

                    <h2 id="new-order-alarm-title" className="relative text-2xl font-extrabold text-text">
                        🍕 {headline}
                    </h2>
                    <p className="relative mt-1.5 text-sm text-muted">
                        افتح صفحة الطلبات عشان تقبله ويقف التنبيه
                    </p>

                    <div className="relative mt-6 flex flex-col gap-2.5">
                        <Link
                            href={ORDERS_PAGE}
                            className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-error to-[#e0464a] px-6 py-4 text-base font-extrabold text-white shadow-[0_8px_24px_rgba(255,107,107,0.45)] transition hover:brightness-110"
                        >
                            <Icon name="receipt-outline" size={20} />
                            عرض الطلبات
                        </Link>
                        {soundButton}
                        <button
                            type="button"
                            onClick={() => setMinimized(true)}
                            className="rounded-xl px-3 py-2 text-xs font-semibold text-muted transition hover:text-text"
                        >
                            إخفاء (التنبيه هيفضل شغال لحد ما تفتح الطلبات)
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
}

/** One chime, for an order that arrives while the orders page is open. */
function chimeOnce() {
    const audio = new Audio(alarmSoundUrl());
    audio.play().catch(() => {});
}
