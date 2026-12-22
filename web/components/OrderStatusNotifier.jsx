'use client';

import { useEffect } from 'react';
import { useSSE } from '@/context/SSEContext';
import { useUI } from '@/context/UIContext';

/**
 * Tells a customer, on whatever page they are, when the restaurant accepts or
 * turns down their order. A rejection is a dialog carrying the admin's reason,
 * since it is the one update they must not miss; acceptance is a toast.
 *
 * The orders page keeps its own list in step; this only announces.
 */
export default function OrderStatusNotifier() {
    const sse = useSSE();
    const { alert, toast } = useUI();

    useEffect(() => {
        if (!sse) return;
        return sse.on('order_status', (data) => {
            if (!data?.orderId) return;
            const number = String(data.orderId).slice(-6).toUpperCase();

            if (data.status === 'cancelled') {
                const rejected = data.previousStatus === 'pending';
                alert(
                    rejected ? 'تم رفض طلبك ❌' : 'تم إلغاء طلبك ❌',
                    `طلب رقم #${number}\nالسبب: ${data.reason || 'لم يُذكر سبب'}`
                );
            } else if (data.status === 'preparing' && data.previousStatus === 'pending') {
                toast(`تم قبول طلبك #${number} وجاري تحضيره 👨‍🍳`, 'success');
            }
        });
    }, [sse, alert, toast]);

    return null;
}
