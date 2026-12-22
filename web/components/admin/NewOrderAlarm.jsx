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
export default function NewOrderAlarm() {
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

    return (
        <>
            {armedMarker}
            <div
                role="alert"
                data-testid="new-order-alarm"
                data-sound={sound}
                data-orders={unseen.join(' ')}
                className="flex items-center gap-3 bg-error px-4 py-3 text-white animate-pulse"
            >
                <Icon name="notifications" size={24} />
                <p className="flex-1 text-sm font-bold">
                    {unseen.length === 1 ? 'طلب جديد وصل!' : `${unseen.length} طلبات جديدة وصلت!`}
                </p>
                {sound === 'blocked' && (
                    <button
                        type="button"
                        onClick={startSound}
                        className="rounded-xl bg-white/20 px-3 py-2 text-xs font-bold transition hover:bg-white/30"
                    >
                        تشغيل الصوت
                    </button>
                )}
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

/** One chime, for an order that arrives while the orders page is open. */
function chimeOnce() {
    const audio = new Audio(alarmSoundUrl());
    audio.play().catch(() => {});
}
