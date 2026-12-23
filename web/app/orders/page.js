'use client';

import { useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/Button';
import Ltr from '@/components/Ltr';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import OrderJourneyTracker from '@/components/OrderJourneyTracker';
import PageHeader from '@/components/PageHeader';
import LoadError from '@/components/LoadError';
import PageLoading from '@/components/PageLoading';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useSSE } from '@/context/SSEContext';
import { useUI } from '@/context/UIContext';
import { useApiResource } from '@/hooks/useApiResource';
import api from '@/lib/api';
import { cx, egp, newestFirst } from '@/lib/utils';

const STATUS_CONFIG = {
    pending: { color: '#9E9E9E', label: 'استلمنا الطلب', icon: 'receipt-outline' },
    preparing: { color: '#FFA000', label: 'بيتحضّر', icon: 'time-outline' },
    baking: { color: '#E85D2C', label: 'في الفرن', icon: 'flame-outline' },
    shipping: { color: '#2196F3', label: 'في السكة', icon: 'bicycle-outline' },
    delivered: { color: '#4CAF50', label: 'اتوصّل', icon: 'checkmark-circle-outline' },
    cancelled: { color: '#FF6B6B', label: 'ملغي', icon: 'close-circle-outline' },
};

const ACTIVE_STATUSES = ['pending', 'preparing', 'baking', 'shipping'];

export default function OrdersPage() {
    const router = useRouter();
    const { token } = useAuth();
    const { addItem, clearCart } = useCart();
    const sse = useSSE();
    const { alert, confirm, toast } = useUI();

    const fetchOrders = useCallback(async () => {
        return newestFirst(await api.getOrders(token));
    }, [token]);

    const {
        data: orders,
        loading,
        error: loadError,
        reload: reloadOrders,
        setData: setOrders,
    } = useApiResource(fetchOrders, {
        enabled: Boolean(token),
        initialData: [],
    });

    // Auto-refresh every 30s as a fallback, and straight away whenever the
    // page is shown again: phones pause timers and live updates while the
    // screen is locked or the tab is in the background.
    useEffect(() => {
        const interval = setInterval(reloadOrders, 30000);
        const onVisible = () => document.visibilityState === 'visible' && reloadOrders();
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('online', onVisible);
        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', onVisible);
            window.removeEventListener('online', onVisible);
        };
    }, [reloadOrders]);

    // Real-time order status updates
    useEffect(() => {
        if (!sse) return;
        const unsubStatus = sse.on('order_status', (data) => {
            if (!data?.orderId || !data?.status) return;
            setOrders((prev) =>
                // An order the restaurant entered for this customer arrives new.
                !prev.some((o) => o.id === data.orderId) && data.order
                    ? [data.order, ...prev]
                    : prev.map((o) =>
                        o.id === data.orderId
                            ? { ...o, status: data.status, rejection_reason: data.reason ?? o.rejection_reason }
                            : o
                    )
            );
        });
        const unsubResync = sse.on('resync', reloadOrders);
        return () => {
            unsubStatus();
            unsubResync();
        };
    }, [sse, setOrders, reloadOrders]);

    const handleReorder = async (order) => {
        if (!order.items?.length) return;
        const ok = await confirm('اطلبه تاني', 'عايز تضيف نفس الحاجات للسلة؟', {
            confirmText: 'آه، ضيفهم للسلة',
        });
        if (!ok) return;

        clearCart();
        order.items.forEach((item) => {
            addItem({
                id: item.id,
                name: item.name,
                price: item.price,
                quantity: item.quantity,
                selectedSize: item.selectedSize || item.size || null,
                selectedExtras: Array.isArray(item.selectedExtras) ? item.selectedExtras : [],
                toppings: Array.isArray(item.toppings) ? item.toppings : [],
                category_id: item.category_id ?? item.categoryId,
                image: item.image || null,
            });
        });
        toast('🛒 الطلب اتضاف للسلة تاني', 'success');
        router.push('/cart');
    };

    if (loading || loadError) {
        return (
            <main className="flex flex-1 flex-col">
                <PageHeader title="سجل الطلبات" />
                {loading ? <PageLoading /> : <LoadError message={loadError} onRetry={reloadOrders} />}
            </main>
        );
    }

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader
                title="سجل الطلبات"
                action={
                    orders.length > 0 && (
                        <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-white">
                            {orders.length}
                        </span>
                    )
                }
            />

            {orders.length === 0 ? (
                <EmptyState
                    icon="receipt-outline"
                    title="مفيش طلبات قبل كده"
                    message="اطلب دلوقتي واستمتع بأحلى أكل!"
                    action={<Button title="اطلب دلوقتي" size="large" onClick={() => router.push('/menu')} />}
                />
            ) : (
                <div className="flex flex-col gap-4 p-6">
                    {orders.map((order) => {
                        const status = STATUS_CONFIG[order.status] || {
                            color: '#8B8FA3',
                            label: 'مش معروف',
                            icon: 'help-outline',
                        };
                        const active = ACTIVE_STATUSES.includes(order.status);

                        return (
                            <article
                                key={order.id}
                                className={cx(
                                    'rounded-2xl border bg-surface p-4',
                                    active ? 'border-primary/40' : 'border-border'
                                )}
                            >
                                <div className="flex items-start justify-between">
                                    <div>
                                        <p className="text-sm font-extrabold text-text">
                                            <Ltr>#{String(order.id).slice(-6).toUpperCase()}</Ltr>
                                        </p>
                                        <p className="text-[11px] text-muted">{order.date}</p>
                                    </div>
                                    <span
                                        className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
                                        style={{
                                            background: `${status.color}20`,
                                            borderColor: `${status.color}40`,
                                            color: status.color,
                                        }}
                                    >
                                        <Icon name={status.icon} size={13} />
                                        {status.label}
                                    </span>
                                </div>

                                {active && <OrderJourneyTracker currentStatus={order.status} />}

                                {order.status === 'cancelled' && order.rejection_reason && (
                                    <p className="mt-3 rounded-xl bg-error/10 px-3 py-2 text-xs leading-5 text-error">
                                        <span className="font-bold">سبب الإلغاء من المطعم: </span>
                                        {order.rejection_reason}
                                    </p>
                                )}

                                <div className="my-3 h-px bg-border" />

                                <div className="flex flex-col gap-1">
                                    {(order.items || []).map((orderItem, idx) => (
                                        <div key={idx} className="flex items-center gap-2">
                                            <span className="text-xs font-bold text-primary">
                                                <Ltr>{orderItem.quantity}x</Ltr>
                                            </span>
                                            <span className="truncate text-xs text-text">
                                                {orderItem.name}
                                                {orderItem.size ? ` (${orderItem.size})` : ''}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                    <p className="text-sm text-muted">
                                        الإجمالي:{' '}
                                        <span className="font-extrabold text-primary">
                                            {egp(order.total)}
                                        </span>
                                    </p>
                                    {/* No cancel button: customers do not cancel their
                                        own orders. isCancellable() on the server refuses
                                        it too, so this is not the only guard. */}
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleReorder(order)}
                                            className="flex items-center gap-1 rounded-lg border border-primary/40 px-3 py-1.5 text-[11px] font-semibold text-primary transition hover:bg-primary/10"
                                        >
                                            <Icon name="refresh-outline" size={14} />
                                            اطلب تاني
                                        </button>
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </main>
    );
}
