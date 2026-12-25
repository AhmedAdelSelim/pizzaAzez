'use client';

import { useCallback } from 'react';
import Icon from '@/components/Icon';
import { useAuth } from '@/context/AuthContext';
import { useApiResource } from '@/hooks/useApiResource';
import { useReorder } from '@/hooks/useReorder';
import api from '@/lib/api';
import { egp, newestFirst, timeAgo } from '@/lib/utils';
import { useNow } from '@/hooks/useNow';

/** "طلبك اللي فات" on the home page: the last delivered order, one tap away. */
export default function LastOrderCard() {
    const { token } = useAuth();
    const now = useNow();
    const reorder = useReorder();
    const fetchOrders = useCallback(() => api.getOrders(token), [token]);
    const { data } = useApiResource(fetchOrders, { enabled: Boolean(token) });

    const last = Array.isArray(data)
        ? newestFirst(data).find((o) => o.status === 'delivered' && o.items?.length)
        : null;
    if (!last) return null;

    const summary = last.items
        .slice(0, 3)
        .map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.name}`)
        .join('، ');
    const more = last.items.length > 3 ? ` و${last.items.length - 3} كمان` : '';

    return (
        <section className="mb-6 px-6" data-testid="last-order">
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                    <Icon name="refresh-outline" size={22} />
                </span>
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-text">
                        طلبك اللي فات <span className="text-[11px] font-normal text-muted">· {timeAgo(last.created_at || last.date, now)}</span>
                    </p>
                    <p className="truncate text-[12px] text-muted">
                        {summary}
                        {more} — {egp(last.total)}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => reorder(last)}
                    className="shrink-0 rounded-xl bg-primary px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-primary-dark active:scale-95"
                >
                    اطلبه تاني
                </button>
            </div>
        </section>
    );
}
