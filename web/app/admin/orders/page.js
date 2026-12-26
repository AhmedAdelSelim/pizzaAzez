'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import Ltr from '@/components/Ltr';
import Modal from '@/components/Modal';
import PageHeader from '@/components/PageHeader';
import SearchBar from '@/components/SearchBar';
import LoadError from '@/components/LoadError';
import PageLoading from '@/components/PageLoading';
import { useAuth } from '@/context/AuthContext';
import { useSSE } from '@/context/SSEContext';
import { useUI } from '@/context/UIContext';
import { useApiResource } from '@/hooks/useApiResource';
import api from '@/lib/api';
import { usePrintPrompt } from '@/components/PrintPrompt';
import { egp, newestFirst, searchFilter } from '@/lib/utils';
import { whatsappReceiptLink } from '@/lib/whatsappReceipt';

const STATUS_OPTIONS = [
    { label: 'استلمنا الطلب', value: 'pending', color: '#8B8FA3' },
    { label: 'بيتحضّر', value: 'preparing', color: '#F4A442' },
    { label: 'في الفرن', value: 'baking', color: '#E85D2C' },
    { label: 'في السكة', value: 'shipping', color: '#E85D2C' },
    { label: 'اتوصّل', value: 'delivered', color: '#00C9A7' },
    { label: 'ملغي', value: 'cancelled', color: '#FF6B6B' },
];

/** One tap fills the reason box; the admin can still edit it. */
const QUICK_REASONS = [
    'الصنف ده مش متوفر دلوقتي',
    'العنوان ده برّه منطقة التوصيل',
    'المطعم مقفول دلوقتي',
    'مقدرناش نوصل للعميل',
];

const FINISHED = ['delivered', 'cancelled'];

export default function AdminOrdersPage() {
    const { token } = useAuth();
    const sse = useSSE();
    const { alert, choose, toast } = useUI();

    const [searchQuery, setSearchQuery] = useState('');
    // The order being rejected or cancelled, while the reason box is open.
    const [rejecting, setRejecting] = useState(null);
    const [reason, setReason] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const fetchOrders = useCallback(async () => {
        return newestFirst(await api.getAdminOrders(token));
    }, [token]);

    const {
        data: orders,
        loading,
        error: loadError,
        reload: loadOrders,
        setData: setOrders,
    } = useApiResource(fetchOrders, {
        enabled: Boolean(token),
        initialData: [],
    });

    const filteredOrders = useMemo(
        () => searchFilter(orders, searchQuery, ['id', 'phone', 'customer_name']),
        [orders, searchQuery]
    );

    // Live updates: prepend new orders, refresh on status change
    useEffect(() => {
        if (!sse) return;
        const unsubNewOrder = sse.on('new_order', (order) => {
            if (order?.id) {
                setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
                toast(`طلب جديد #${String(order.id).substring(0, 8)}`, 'success');
            } else {
                loadOrders();
            }
        });
        const unsubUpdated = sse.on('order_updated', loadOrders);
        const unsubResync = sse.on('resync', loadOrders);
        return () => {
            unsubNewOrder();
            unsubUpdated();
            unsubResync();
        };
    }, [sse, loadOrders, setOrders, toast]);

    /**
     * Nothing prints without asking: the admin picks which of the restaurant's
     * printers to use, or skips. A failed print never reads as a failed status
     * update — the change is already saved by the time this runs.
     */
    const [askToPrint, printPrompt] = usePrintPrompt();
    const printOrder = useCallback((order, title) => askToPrint(order, { title }), [askToPrint]);

    /** Returns true once the server has accepted the change. */
    const applyStatus = async (order, status, rejectionReason) => {
        let updated;
        try {
            updated = await api.updateOrderStatus(order.id, status, token, rejectionReason);
            toast(
                status === 'cancelled'
                    ? order.status === 'pending'
                        ? 'الطلب اترفض والعميل اتبلّغ'
                        : 'الطلب اتلغى والعميل اتبلّغ'
                    : 'حالة الطلب اتحدّثت',
                'success'
            );
            loadOrders();
        } catch (error) {
            alert('خطأ', error.message);
            return false;
        }

        // Accepting a new order asks whether to print its ticket. Kept outside
        // the try above on purpose: the status change is already committed
        // server-side, and nothing the printer does may undo it. A rejection
        // isn't an acceptance, so it doesn't ask.
        const isConfirmation = order.status === 'pending' && status !== 'cancelled';
        if (isConfirmation) printOrder(updated?.id ? updated : { ...order, status }, 'الطلب اتقبل ✅ تطبعه؟');
        return true;
    };

    const openRejection = (order) => {
        setReason('');
        setRejecting(order);
    };

    const submitRejection = async () => {
        if (!reason.trim()) {
            alert('تنبيه', 'اكتب سبب الرفض عشان يوصل للعميل');
            return;
        }
        setSubmitting(true);
        const ok = await applyStatus(rejecting, 'cancelled', reason.trim());
        setSubmitting(false);
        if (ok) setRejecting(null);
    };

    // Later stages: pick the next status. Cancelling still asks for a reason.
    const handleUpdateStatus = async (order) => {
        const status = await choose(
            'تحديث حالة الطلب',
            `اختار الحالة الجديدة للطلب #${String(order.id).substring(0, 8)}`,
            STATUS_OPTIONS.filter((s) => s.value !== 'pending' && s.value !== order.status)
        );
        if (!status) return;
        if (status === 'cancelled') openRejection(order);
        else await applyStatus(order, status);
    };

    return (
        <main className="flex flex-1 flex-col">
            {printPrompt}
            <PageHeader
                title="إدارة الطلبات"
                backHref="/admin"
                action={
                    <div className="flex items-center gap-1">
                        <Link
                            href="/admin/new-order"
                            data-testid="admin-new-order"
                            className="flex items-center gap-1 rounded-full bg-primary px-3 py-2 text-xs font-bold text-white transition hover:bg-primary-dark"
                        >
                            <Icon name="add" size={16} />
                            طلب جديد
                        </Link>
                        <button
                            type="button"
                            onClick={loadOrders}
                            aria-label="تحديث"
                            className="grid size-10 place-items-center rounded-full text-muted transition hover:bg-surface hover:text-text"
                        >
                            <Icon name="refresh-outline" size={20} />
                        </button>
                    </div>
                }
            />

            <div className="p-5 pb-3">
                <SearchBar
                    placeholder="دوّر بالاسم أو رقم التليفون أو رقم الطلب..."
                    value={searchQuery}
                    onChange={setSearchQuery}
                />
            </div>

            {loading ? (
                <PageLoading />
            ) : loadError ? (
                <LoadError message={loadError} onRetry={loadOrders} />
            ) : filteredOrders.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-muted">
                    <Icon name="receipt-outline" size={64} />
                    <p className="text-sm">مفيش طلبات</p>
                </div>
            ) : (
                <div className="flex flex-col gap-3 p-5 pt-2">
                    {filteredOrders.map((order) => {
                        const status =
                            STATUS_OPTIONS.find((s) => s.value === order.status) || STATUS_OPTIONS[0];
                        return (
                            <article
                                key={order.id}
                                className="rounded-2xl border border-border bg-surface p-4"
                            >
                                <div className="mb-3 flex items-center justify-between">
                                    <span className="text-sm font-extrabold text-text">
                                        <Ltr>#{String(order.id).substring(0, 8)}</Ltr>
                                        {order.placed_by && (
                                            <span className="ms-2 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">
                                                طلب من الإدارة
                                            </span>
                                        )}
                                    </span>
                                    <span
                                        className="rounded-full px-3 py-1 text-[11px] font-semibold"
                                        style={{ background: `${status.color}20`, color: status.color }}
                                    >
                                        {status.label}
                                    </span>
                                </div>

                                <div className="mb-3 flex flex-col gap-1 text-xs text-muted">
                                    <p className="text-sm font-bold text-text">
                                        {order.customer_name || 'عميل'}
                                    </p>
                                    <p>
                                        الهاتف: <span dir="ltr">{order.phone}</span>
                                    </p>
                                    <p>المبلغ: {egp(order.total)}</p>
                                    {order.address && <p>العنوان: {order.address}</p>}

                                    {/* The items are what the kitchen actually reads off this
                                        card, so they get their own block at a legible size
                                        instead of a comma-run in the muted metadata. */}
                                    <ul className="mt-2 flex flex-col gap-1">
                                        {order.items?.map((item, idx) => (
                                            <li
                                                key={idx}
                                                className="flex items-baseline gap-2 text-base font-bold text-text"
                                            >
                                                <Ltr>
                                                    <span className="text-primary">
                                                        {item.quantity}×
                                                    </span>
                                                </Ltr>
                                                <span className="flex-1">
                                                    {item.name}
                                                    {(item.selectedSize || item.size) && (
                                                        <span className="text-xs font-normal text-muted">
                                                            {' '}
                                                            ({item.selectedSize || item.size})
                                                        </span>
                                                    )}
                                                    {item.selectedExtras?.length > 0 && (
                                                        <span className="block text-sm font-semibold text-accent">
                                                            + {item.selectedExtras.join('، ')}
                                                        </span>
                                                    )}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>

                                    {order.notes && (
                                        <p className="mt-2 italic">ملاحظات: {order.notes}</p>
                                    )}
                                    {order.status === 'cancelled' && order.rejection_reason && (
                                        <p className="mt-2 rounded-lg bg-error/10 px-3 py-2 text-error">
                                            سبب الرفض: {order.rejection_reason}
                                        </p>
                                    )}
                                </div>

                                <div className="flex gap-2">
                                    {order.status === 'pending' ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => applyStatus(order, 'preparing')}
                                                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent py-2.5 text-sm font-bold text-white transition hover:brightness-110"
                                            >
                                                <Icon name="checkmark" size={18} />
                                                قبول
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openRejection(order)}
                                                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-error py-2.5 text-sm font-bold text-white transition hover:brightness-110"
                                            >
                                                <Icon name="close" size={18} />
                                                رفض
                                            </button>
                                        </>
                                    ) : (
                                        !FINISHED.includes(order.status) && (
                                            <button
                                                type="button"
                                                onClick={() => handleUpdateStatus(order)}
                                                className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-bold text-white transition hover:bg-primary-dark"
                                            >
                                                تحديث الحالة
                                            </button>
                                        )
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => printOrder(order, 'تطبع الطلب؟')}
                                        title="طباعة الفاتورة"
                                        className="flex items-center gap-1.5 rounded-xl border border-border px-3.5 py-2.5 text-sm font-bold text-text transition hover:border-primary hover:text-primary"
                                    >
                                        <Icon name="print-outline" size={18} />
                                        طباعة
                                    </button>
                                    {whatsappReceiptLink(order) && (
                                        <a
                                            href={whatsappReceiptLink(order)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            title="ابعت ملخص الطلب للعميل على واتساب"
                                            aria-label="ابعت الطلب على واتساب"
                                            className="flex items-center gap-1.5 rounded-xl border border-[#25D366]/50 px-3 py-2.5 text-sm font-bold text-[#25D366] transition hover:bg-[#25D366]/10"
                                        >
                                            <Icon name="logo-whatsapp" size={18} />
                                            واتساب
                                        </a>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}

            <Modal
                open={Boolean(rejecting)}
                onClose={() => !submitting && setRejecting(null)}
                title={rejecting?.status === 'pending' ? 'رفض الطلب' : 'إلغاء الطلب'}
            >
                <p className="mb-3 text-sm text-muted">
                    السبب ده هيوصل للعميل مع إشعار{' '}
                    {rejecting?.status === 'pending' ? 'الرفض' : 'الإلغاء'}.
                </p>
                <div className="mb-3 flex flex-wrap gap-2">
                    {QUICK_REASONS.map((text) => (
                        <button
                            key={text}
                            type="button"
                            onClick={() => setReason(text)}
                            className="rounded-full border border-border bg-background-light px-3 py-1.5 text-xs text-text transition hover:border-primary"
                        >
                            {text}
                        </button>
                    ))}
                </div>
                <textarea
                    className="az-input mb-4 min-h-24 resize-y"
                    placeholder="سبب الرفض (مطلوب)"
                    maxLength={300}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                />
                <div className="flex gap-3">
                    <Button title="تراجع" variant="secondary" onClick={() => setRejecting(null)} />
                    <Button
                        title={rejecting?.status === 'pending' ? 'تأكيد الرفض' : 'تأكيد الإلغاء'}
                        onClick={submitRejection}
                        loading={submitting}
                    />
                </div>
            </Modal>
        </main>
    );
}
