'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/Button';
import Ltr from '@/components/Ltr';
import Icon from '@/components/Icon';
import PizzaLoader from '@/components/PizzaLoader';
import { LAST_ORDER_KEY } from '@/lib/storage';
import { egp } from '@/lib/utils';
import NotificationsToggle from '@/components/NotificationsToggle';

const PAYMENT_LABELS = {
    vodafone_cash: '📱 فودافون كاش',
    fawry: '🏪 فوري',
    cod: '💵 عند الاستلام',
};

export default function OrderConfirmationPage() {
    const router = useRouter();
    // Read once on mount — checkout stashes the placed order in sessionStorage.
    const [result] = useState(() => {
        if (typeof window === 'undefined') return undefined;
        try {
            const raw = sessionStorage.getItem(LAST_ORDER_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    });

    useEffect(() => {
        if (result === null) router.replace('/');
    }, [result, router]);

    if (!result) {
        return (
            <main className="grid flex-1 place-items-center">
                <PizzaLoader caption={false} />
            </main>
        );
    }

    const order = result.order || {};
    const pointsEarned = result.points_earned || 0;

    return (
        <main className="flex flex-1 flex-col justify-center px-6 py-10">
            <FoodShower />
            <DeliveryScene />

            <div className="animate-rise">
                <h1 className="text-center text-2xl font-extrabold text-text">طلبك اتأكد!</h1>
                <p className="mb-6 mt-1 text-center text-sm text-muted">طلبك في السكة ليك 🚀</p>

                <div className="rounded-2xl border border-border bg-surface p-5">
                    <DetailRow label="رقم الطلب" value={<Ltr>{String(order.id || '').substring(0, 8)}</Ltr>} />
                    <Divider />
                    <DetailRow label="الوقت المتوقع" value={result.estimatedTime || '٣٠-٤٥ دقيقة'} />
                    {order.discount > 0 && (
                        <>
                            <Divider />
                            <DetailRow
                                label="الخصم"
                                value={`- ${egp(order.discount)}`}
                                valueClass="text-[#4CAF50]"
                            />
                        </>
                    )}
                    <Divider />
                    <DetailRow
                        label="المجموع"
                        value={egp(order.total)}
                        valueClass="text-lg font-extrabold text-primary"
                    />
                    <Divider />
                    <DetailRow
                        label="الدفع"
                        value={PAYMENT_LABELS[order.payment_method] || PAYMENT_LABELS.cod}
                    />
                </div>

                {pointsEarned > 0 && (
                    <div
                        className="mt-4 flex items-center gap-3 rounded-2xl p-4 animate-stamp"
                        style={{ background: 'linear-gradient(to left, #3D2800, #5C3D00)' }}
                    >
                        <span className="text-3xl">⭐</span>
                        <div className="flex-1">
                            <p className="text-sm font-bold text-star">ربحت {pointsEarned} نقطة!</p>
                            <p className="text-[11px] text-white/70">استخدمها في طلبك الجاي</p>
                        </div>
                        <span className="rounded-full bg-star/20 px-3 py-1 text-sm font-extrabold text-star">
                            +{pointsEarned}
                        </span>
                    </div>
                )}

                <NotificationsToggle audience="customer" variant="card" className="mt-4" />

                <p className="mt-5 flex items-center justify-center gap-2 text-xs text-muted">
                    <Icon name="information-circle-outline" size={18} />
                    هنكلّمك لما طلبك يوصل
                </p>

                <div className="mt-8 flex flex-col gap-3">
                    <Button title="تابع الطلب" variant="outline" size="large" onClick={() => router.push('/orders')} />
                    <Button title="ارجع للرئيسية" size="large" onClick={() => router.replace('/')} />
                </div>
            </div>
        </main>
    );
}

function DetailRow({ label, value, valueClass = 'text-text' }) {
    return (
        <div className="flex items-center justify-between py-2.5">
            <span className="text-sm text-muted">{label}</span>
            <span className={`text-sm font-semibold ${valueClass}`}>{value}</span>
        </div>
    );
}

function Divider() {
    return <div className="h-px bg-border" />;
}

const SHOWER = ['🍕', '🍟', '🥤', '🧀', '🍅', '🎉', '🌿', '🍕'];

/** One shower of food falling past the screen, then gone. */
function FoodShower() {
    // Random once per visit: positions are decided in the state initialiser,
    // not during render.
    const [pieces] = useState(() =>
        Array.from({ length: 22 }, (_, i) => ({
            emoji: SHOWER[i % SHOWER.length],
            left: Math.random() * 100,
            delay: Math.random() * 0.9,
            time: 2.2 + Math.random() * 1.4,
            size: 18 + Math.random() * 16,
            spin: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 360),
            sway: (Math.random() - 0.5) * 80,
        }))
    );
    return (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
            {pieces.map((p, i) => (
                <span
                    key={i}
                    className="absolute -top-12 animate-food-fall"
                    style={{
                        left: `${p.left}%`,
                        fontSize: p.size,
                        animationDelay: `${p.delay}s`,
                        animationDuration: `${p.time}s`,
                        '--spin': `${p.spin}deg`,
                        '--sway': `${p.sway}px`,
                    }}
                >
                    {p.emoji}
                </span>
            ))}
        </div>
    );
}

/** The order on its way: a scooter riding a moving road, with a ✓ stamped on. */
function DeliveryScene() {
    return (
        <div aria-hidden className="relative mx-auto mb-8 h-36 w-full max-w-sm overflow-hidden rounded-3xl border border-ink/10 bg-[radial-gradient(120%_100%_at_50%_0%,color-mix(in_srgb,var(--color-primary)_25%,transparent),var(--color-surface)_70%)] shadow-lg-soft">
            {/* Skyline of little houses drifting slowly behind. */}
            <div className="absolute inset-x-0 bottom-9 flex w-[200%] gap-6 text-2xl opacity-40 animate-road-slow">
                {Array.from({ length: 2 }, (_, k) => (
                    <span key={k} className="flex w-1/2 justify-around">
                        <span>🏠</span><span>🌳</span><span>🏢</span><span>🏡</span><span>🌴</span><span>🏬</span>
                    </span>
                ))}
            </div>

            {/* Road with lane dashes rushing past. */}
            <div className="absolute inset-x-0 bottom-0 h-9 bg-[#1b1f36]">
                <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 animate-road bg-[linear-gradient(to_left,var(--color-secondary)_0_18px,transparent_18px_36px)]" />
            </div>

            {/* Speed lines trailing the scooter. */}
            <div className="absolute bottom-12 left-[58%] flex flex-col gap-2">
                {[28, 40, 22].map((w, i) => (
                    <span
                        key={i}
                        className="h-0.5 rounded-full bg-ink/50 animate-speed-line"
                        style={{ width: w, animationDelay: `${i * 0.15}s` }}
                    />
                ))}
            </div>

            {/* The rider, bouncing over the road. */}
            <div className="absolute bottom-6 left-1/2 animate-ride-in">
                <div className="relative animate-ride-bump text-6xl drop-shadow-[0_8px_10px_rgba(0,0,0,0.5)]">
                    🛵
                    <span className="absolute -top-3 right-1 text-2xl">🍕</span>
                </div>
            </div>

            {/* Confirmation stamp. */}
            <span className="absolute end-4 top-4 grid size-12 place-items-center rounded-full bg-accent shadow-[0_0_0_5px_color-mix(in_srgb,var(--color-accent)_20%,transparent)] animate-stamp" style={{ animationDelay: '0.6s' }}>
                <Icon name="checkmark" size={28} className="text-white" />
            </span>
        </div>
    );
}
