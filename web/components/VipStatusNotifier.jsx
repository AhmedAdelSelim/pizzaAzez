'use client';

import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useSSE } from '@/context/SSEContext';
import { useUI } from '@/context/UIContext';
import { storage } from '@/lib/storage';
import { VIP_MONTHLY_FEE } from '@/lib/restaurant';
import { egp } from '@/lib/utils';

/**
 * Keeps a customer's VIP membership live, and tells them when it changes.
 *
 * A 'vip_status' event refreshes the profile, so the profile page's badge,
 * the story button and everything else reading `user` update straight away.
 * The announcement itself is driven by the profile, compared with the last
 * status this browser showed, so a decision made while the phone was locked
 * is still announced the next time the app is opened (the profile is reloaded
 * on reconnect and when the page is shown again).
 */
const seenKey = (userId) => `@pizzaAzez_vip_seen_${userId}`;

const formatDate = (iso) => {
    try {
        return new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch {
        return '';
    }
};

export default function VipStatusNotifier() {
    const sse = useSSE();
    const { user, refreshProfile } = useAuth();
    const { alert, toast } = useUI();

    // Any change, or a reconnect that may have missed one: reload the profile.
    useEffect(() => {
        if (!sse) return;
        const offStatus = sse.on('vip_status', () => refreshProfile());
        const offResync = sse.on('resync', () => refreshProfile());
        return () => {
            offStatus();
            offResync();
        };
        // refreshProfile is recreated on every render of the provider; the
        // subscription only needs the latest one at call time.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sse]);

    const userId = user?.id;
    const status = user?.vip_status || 'none';
    const expiresAt = user?.vip_expires_at || null;

    useEffect(() => {
        if (!userId) return;
        const seen = storage.getJSON(seenKey(userId), null);
        storage.setJSON(seenKey(userId), { status, expiresAt });
        // First time on this browser: today's status is the baseline.
        if (!seen || (seen.status === status && seen.expiresAt === expiresAt)) return;

        const until = expiresAt ? formatDate(expiresAt) : '';
        if (status === 'vip' && seen.status !== 'vip') {
            alert(
                '🎉 مبروك! أصبحت عضو VIP 👑',
                `تمت الموافقة على طلبك. يمكنك الآن نشر القصص والاستمتاع بمزايا الأعضاء.${until ? `\nالعضوية سارية حتى ${until}، وتُجدَّد بـ ${egp(VIP_MONTHLY_FEE)} شهرياً.` : ''}`
            );
        } else if (status === 'vip' && seen.expiresAt !== expiresAt) {
            toast(`👑 تم تجديد عضويتك VIP${until ? ` حتى ${until}` : ''}`, 'success');
        } else if (status === 'none' && seen.status === 'pending') {
            alert('طلب الـ VIP', 'نعتذر، لم تتم الموافقة على طلبك هذه المرة. يمكنك إعادة الطلب لاحقاً.');
        } else if (status === 'none' && seen.status === 'vip') {
            alert('انتهت عضوية الـ VIP', 'يمكنك طلب الانضمام مرة أخرى من صفحة حسابي.');
        }
    }, [userId, status, expiresAt, alert, toast]);

    return null;
}
