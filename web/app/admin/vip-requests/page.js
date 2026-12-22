'use client';

import { useCallback, useEffect } from 'react';
import Icon from '@/components/Icon';
import PageHeader from '@/components/PageHeader';
import LoadError from '@/components/LoadError';
import PageLoading from '@/components/PageLoading';
import { useAuth } from '@/context/AuthContext';
import { useSSE } from '@/context/SSEContext';
import { useUI } from '@/context/UIContext';
import { useApiResource } from '@/hooks/useApiResource';
import api from '@/lib/api';
import { VIP_MONTHLY_FEE } from '@/lib/restaurant';
import { egp } from '@/lib/utils';

const VIP_FEE = egp(VIP_MONTHLY_FEE);

export default function AdminVipRequestsPage() {
    const { token } = useAuth();
    const sse = useSSE();
    const { alert, confirm, toast } = useUI();

    const fetchRequests = useCallback(
        async () => (await api.getAdminVipRequests(token)) || [],
        [token]
    );
    const {
        data: requests,
        loading,
        error: loadError,
        reload: loadRequests,
    } = useApiResource(fetchRequests, {
        enabled: Boolean(token),
        initialData: [],
    });

    // Live: a new request appears as soon as it is sent, and one another admin
    // has just handled disappears.
    useEffect(() => {
        if (!sse) return;
        const offRequest = sse.on('vip_request', (data) => {
            toast(`👑 طلب VIP جديد${data?.name ? ` من ${data.name}` : ''}`, 'info');
            loadRequests();
        });
        const offUpdated = sse.on('vip_updated', loadRequests);
        const offResync = sse.on('resync', loadRequests);
        return () => {
            offRequest();
            offUpdated();
            offResync();
        };
    }, [sse, loadRequests, toast]);

    const handleAction = async (userId, status) => {
        if (status === 'vip') {
            const ok = await confirm(
                'قبول عضوية VIP',
                `هل استلمت رسوم الاشتراك (${VIP_FEE}) من العميل؟ العضوية تُفعَّل لمدة شهر.`,
                { confirmText: 'استلمت، فعّل العضوية' }
            );
            if (!ok) return;
        }
        try {
            await api.handleVipRequest(userId, status, token);
            toast(status === 'vip' ? 'تم قبول العضوية' : 'تم رفض الطلب', 'success');
            loadRequests();
        } catch (error) {
            alert('خطأ', error.message);
        }
    };

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader
                title="طلبات الـ VIP"
                backHref="/admin"
                action={
                    <button
                        type="button"
                        onClick={loadRequests}
                        aria-label="تحديث"
                        className="grid size-10 place-items-center rounded-full text-muted transition hover:bg-surface hover:text-text"
                    >
                        <Icon name="refresh-outline" size={20} />
                    </button>
                }
            />

            {loading ? (
                <PageLoading />
            ) : loadError ? (
                <LoadError message={loadError} onRetry={loadRequests} />
            ) : requests.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-muted">
                    <Icon name="star-outline" size={64} />
                    <p className="text-sm">لا توجد طلبات معلقة</p>
                </div>
            ) : (
                <div className="flex flex-col gap-3 p-5">
                    {requests.map((request) => (
                        <article
                            key={request.id}
                            className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-4"
                        >
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-bold text-text">{request.name}</p>
                                <p className="text-xs text-muted" dir="ltr">
                                    {request.phone}
                                </p>
                                {request.address && (
                                    <p className="truncate text-[11px] text-muted">{request.address}</p>
                                )}
                                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-star/15 px-2 py-0.5 text-[11px] font-bold text-star">
                                    <Icon name="cash-outline" size={12} />
                                    مستحق: {VIP_FEE} / شهر
                                </p>
                            </div>

                            <div className="flex shrink-0 gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleAction(request.id, 'vip')}
                                    className="flex items-center gap-1 rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white transition hover:brightness-110"
                                >
                                    <Icon name="checkmark" size={18} />
                                    قبول
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleAction(request.id, 'none')}
                                    className="flex items-center gap-1 rounded-lg bg-error px-4 py-2 text-xs font-bold text-white transition hover:brightness-110"
                                >
                                    <Icon name="close" size={18} />
                                    رفض
                                </button>
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </main>
    );
}
