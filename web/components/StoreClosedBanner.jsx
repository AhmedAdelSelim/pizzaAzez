'use client';

import { formatTime, useStoreStatus } from '@/hooks/useStoreStatus';

/** Tells customers, on every page, that ordering is paused and until when. */
export default function StoreClosedBanner() {
    const status = useStoreStatus();
    if (!status || status.open) return null;

    return (
        <div
            role="status"
            data-testid="store-closed-banner"
            className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-star/30 bg-[linear-gradient(135deg,var(--color-surface),var(--color-background))] px-4 py-3 shadow-md-soft"
        >
            <span className="text-2xl animate-bob" aria-hidden>
                🌙
            </span>
            <div className="min-w-0">
                <p className="text-sm font-bold text-text">المطعم مقفول دلوقتي</p>
                <p className="text-[11px] leading-5 text-muted">
                    {status.opensAt && !status.forceClosed
                        ? `بنفتح ${status.opensDay ? `${status.opensDay} ` : ''}الساعة ${formatTime(status.opensAt)} — اتفرج على المنيو وجهّز طلبك.`
                        : 'مش بناخد طلبات دلوقتي — جرّب تاني بعد شوية.'}
                </p>
            </div>
        </div>
    );
}
