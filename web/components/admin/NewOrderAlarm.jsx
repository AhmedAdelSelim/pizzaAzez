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
    const audioRef = useRef(null);
    const onOrdersPageRef = useRef(onOrdersPage);
    useEffect(() => {
        onOrdersPageRef.current = onOrdersPage;
    }, [onOrdersPage]);

    // Opening the orders page is what silences it: clear now, during render,
    // and let the effect below record the queue as seen.
    const [wasOnOrdersPage, setWasOnOrdersPage] = useState(onOrdersPage);
    if (onOrdersPage !== wasOnOrdersPage) {
        setWasOnOrdersPage(onOrdersPage);
        if (onOrdersPage) setUnseen([]);
    }

    const sync = useCallback(async () => {
        let orders;
        try {
            orders = await api.getAdminOrders(token);
        } catch {
            return; // offline or server down: keep whatever we have
        }
        const pending = orders.filter((o) => o.status === 'pending').map((o) => o.id);
        const seen = readSeen();

        // First visit on this browser, or already looking at the orders: the
        // current queue counts as seen.
        if (!seen || onOrdersPageRef.current) {
            writeSeen(pending);
            setUnseen([]);
            return;
        }
        writeSeen(pending.filter((id) => seen.has(id)));
        setUnseen(pending.filter((id) => !seen.has(id)));
    }, [token]);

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
        const offResync = sse.on('resync', sync);
        return () => {
            offNew();
            offUpdated();
            offResync();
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

    if (!ringing) return null;

    return (
        <div
            role="alert"
            data-testid="new-order-alarm"
            data-sound={sound}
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
    );
}

/** One chime, for an order that arrives while the orders page is open. */
function chimeOnce() {
    const audio = new Audio(alarmSoundUrl());
    audio.play().catch(() => {});
}
