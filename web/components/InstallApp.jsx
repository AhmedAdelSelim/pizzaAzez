'use client';

import { useState } from 'react';
import Icon from './Icon';
import { promptInstall, useInstall } from '@/lib/pwa';
import { cx } from '@/lib/utils';

const DISMISS_KEY = '@pizzaAzez_install_dismissed';
const DISMISS_DAYS = 14;

function recentlyDismissed() {
    try {
        const at = Number(localStorage.getItem(DISMISS_KEY));
        return at && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
    } catch {
        return false;
    }
}

/**
 * "Add the site to your home screen". On Android/Chrome it opens the real
 * install dialog; on iPhone it shows the two taps in Safari's share menu.
 * Hidden once installed, or where installing isn't possible.
 *
 * variant 'card' (home page, dismissible for two weeks) or 'row' (profile).
 */
export default function InstallApp({ variant = 'card', className = '' }) {
    const { mode } = useInstall();
    const [showSteps, setShowSteps] = useState(false);
    const [dismissed, setDismissed] = useState(() => variant === 'card' && typeof window !== 'undefined' && recentlyDismissed());

    if (!mode || dismissed) return null;

    const install = () => {
        if (mode === 'prompt') promptInstall();
        else setShowSteps((s) => !s);
    };
    const dismiss = () => {
        try {
            localStorage.setItem(DISMISS_KEY, String(Date.now()));
        } catch {
            // Storage off: it just shows again next visit.
        }
        setDismissed(true);
    };

    const steps = showSteps && (
        <ol className="mt-3 list-inside list-decimal space-y-1.5 rounded-xl bg-background-light p-3 text-[12px] leading-5 text-text">
            <li>
                اضغط زرار المشاركة <Icon name="share-outline" size={14} className="inline align-text-bottom" /> تحت في سفاري
            </li>
            <li>
                اختار <b>«إضافة إلى الشاشة الرئيسية»</b> (Add to Home Screen)
            </li>
            <li>
                اضغط <b>«إضافة»</b> — وهتلاقي بيتزا عزيز على شاشتك زي أي تطبيق 🍕
            </li>
        </ol>
    );

    if (variant === 'row') {
        return (
            <div className={className}>
                <button
                    type="button"
                    onClick={install}
                    className="flex w-full items-center gap-3 py-3 text-start"
                    data-testid="install-app-row"
                >
                    <Icon name="download-outline" size={22} className="text-primary" />
                    <span className="flex-1 text-sm font-semibold text-text">نزّل التطبيق على موبايلك</span>
                    <Icon name="chevron-back" size={18} className="text-muted" />
                </button>
                {steps}
            </div>
        );
    }

    return (
        <section
            data-testid="install-app-card"
            className={cx('rounded-3xl border border-primary/25 bg-primary/5 p-4', className)}
        >
            <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-white">
                    <Icon name="download-outline" size={22} />
                </span>
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-text">خلّي بيتزا عزيز على شاشتك</p>
                    <p className="text-[11px] leading-5 text-muted">تفتحه بلمسة زي أي تطبيق، ويوصلك إشعار لما طلبك يجهز</p>
                </div>
                <button type="button" onClick={dismiss} aria-label="مش دلوقتي" className="p-1 text-muted">
                    <Icon name="close" size={18} />
                </button>
            </div>
            <button
                type="button"
                onClick={install}
                className="mt-3 w-full rounded-2xl bg-primary py-2.5 text-sm font-bold text-white transition hover:bg-primary-dark"
            >
                {mode === 'prompt' ? 'نزّل التطبيق' : 'إزاي أنزّله؟'}
            </button>
            {steps}
        </section>
    );
}
