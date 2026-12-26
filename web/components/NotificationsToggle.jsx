'use client';

import { useEffect, useState } from 'react';
import Icon from './Icon';
import { useAuth } from '@/context/AuthContext';
import { useUI } from '@/context/UIContext';
import { disablePush, enablePush, pushState } from '@/lib/pwa';
import { cx } from '@/lib/utils';

const COPY = {
    customer: {
        title: 'إشعارات طلباتك',
        on: 'هنبلغك لما طلبك يتقبل ويخرج ويوصل',
        off: 'نبلغك لما طلبك يتقبل ويخرج ويوصل — حتى لو الموقع مقفول',
    },
    admin: {
        title: 'إشعارات الطلبات الجديدة',
        on: 'الجهاز ده هيرن لما يوصل طلب جديد، حتى لو الشاشة مقفولة',
        off: 'خلّي الجهاز ده يرن لما يوصل طلب جديد، حتى لو الشاشة مقفولة',
    },
};

/**
 * Turn this device's notifications on or off. `variant` 'card' asks for it
 * (after ordering, on the admin dashboard); 'row' is a switch (profile).
 */
export default function NotificationsToggle({ audience = 'customer', variant = 'row', className = '' }) {
    const { token } = useAuth();
    const { alert, toast } = useUI();
    const [state, setState] = useState(null);
    const [busy, setBusy] = useState(false);
    const copy = COPY[audience];

    useEffect(() => {
        let alive = true;
        pushState()
            .then((s) => alive && setState(s))
            .catch(() => alive && setState('unsupported'));
        return () => {
            alive = false;
        };
    }, []);

    if (!state || state === 'unsupported') return null;
    // Already on: the "ask" card has done its job.
    if (variant === 'card' && state === 'on') return null;

    const toggle = async () => {
        if (state === 'needs-install') {
            alert('على الآيفون', 'الإشعارات على الآيفون بتشتغل بعد ما تنزّل التطبيق: من سفاري اضغط زرار المشاركة ⬆️ واختار «إضافة إلى الشاشة الرئيسية»، وافتحه من الأيقونة وفعّلها من هناك.');
            return;
        }
        if (state === 'denied') {
            alert('الإشعارات مقفولة', 'إنت رفضت الإشعارات قبل كده. فعّلها من إعدادات المتصفح للموقع ده، وبعدين ارجع هنا.');
            return;
        }
        setBusy(true);
        try {
            const next = state === 'on' ? await disablePush(token) : await enablePush(token);
            setState(next);
            toast(next === 'on' ? 'الإشعارات اتفعّلت 🔔' : 'الإشعارات اتقفلت', 'success');
        } catch (e) {
            alert('الإشعارات', e.message);
            pushState().then(setState).catch(() => {});
        } finally {
            setBusy(false);
        }
    };

    const on = state === 'on';

    if (variant === 'card') {
        return (
            <section
                data-testid={`notify-card-${audience}`}
                className={cx('rounded-3xl border border-accent/30 bg-accent/5 p-4', className)}
            >
                <div className="flex items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent text-white">
                        <Icon name="notifications-outline" size={22} />
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-text">{copy.title}</p>
                        <p className="text-[11px] leading-5 text-muted">{copy.off}</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={toggle}
                    disabled={busy}
                    className="mt-3 w-full rounded-2xl bg-accent py-2.5 text-sm font-bold text-white transition disabled:opacity-60"
                >
                    {busy ? 'لحظة...' : 'فعّل الإشعارات'}
                </button>
            </section>
        );
    }

    return (
        <button
            type="button"
            role="switch"
            aria-checked={on}
            onClick={toggle}
            disabled={busy}
            data-testid={`notify-toggle-${audience}`}
            className={cx('flex w-full items-center gap-3 py-3 text-start disabled:opacity-60', className)}
        >
            <Icon name={on ? 'notifications-outline' : 'notifications-off-outline'} size={22} className="text-primary" />
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-text">{copy.title}</span>
                <span className="block text-[11px] leading-5 text-muted">{on ? copy.on : copy.off}</span>
            </span>
            <span
                aria-hidden
                className={cx(
                    'relative h-6 w-11 shrink-0 rounded-full transition',
                    on ? 'bg-primary' : 'bg-border'
                )}
            >
                <span
                    className={cx(
                        'absolute top-0.5 size-5 rounded-full bg-white shadow transition-all',
                        on ? 'start-[22px]' : 'start-0.5'
                    )}
                />
            </span>
        </button>
    );
}
