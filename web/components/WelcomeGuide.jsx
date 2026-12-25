'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useAuth } from '@/context/AuthContext';
import { FREE_DELIVERY_OVER, VIP_FREE_DELIVERY_OVER, VIP_MONTHLY_FEE } from '@/lib/restaurant';
import { cx } from '@/lib/utils';
import { welcomeGuide } from '@/lib/welcomeGuide';

/**
 * A short, swipeable guide for a customer's first visit after signing up:
 * how to order, following the order, points, birthday gift and VIP.
 * Shown once; "إزاي تستخدم الموقع" on the profile brings it back.
 */
export default function WelcomeGuide() {
    const { user, markWelcomeSeen } = useAuth();
    const router = useRouter();
    const pending = useSyncExternalStore(welcomeGuide.subscribe, welcomeGuide.pendingFor, welcomeGuide.serverSnapshot);
    // New accounts carry welcome_seen = false from the server, so the guide
    // shows on whichever device they open first, even after a reload or a
    // fresh login. The local mark covers re-opening it from the profile.
    const open =
        Boolean(user?.id) &&
        user.role !== 'admin' &&
        (user.welcome_seen === false || pending === String(user.id));

    const [step, setStep] = useState(0);
    const [touchX, setTouchX] = useState(null);

    const firstName = (user?.name || '').trim().split(/\s+/)[0];
    const hasBirthday = Boolean(user?.birthday);

    const steps = [
        {
            emoji: '👋',
            title: firstName ? `أهلاً بيك يا ${firstName}!` : 'أهلاً بيك!',
            body: (
                <p>
                    حسابك اتعمل خلاص 🎉
                    <br />
                    خد دقيقة نوريك فيها تطلب إزاي وتكسب إيه من كل طلب. تقدر تقفل الدليل ده في أي وقت.
                </p>
            ),
        },
        {
            emoji: '🍕',
            title: 'تطلب في ٣ خطوات',
            body: (
                <ol className="flex flex-col gap-2.5 text-start">
                    <Line n="1">اختار اللي نفسك فيه من المنيو أو الأقسام في الصفحة الرئيسية.</Line>
                    <Line n="2">
                        اختار الحجم — تحت كل حجم مكتوب <b>يكفي كام فرد</b> — وزوّد الإضافات اللي تحبها.
                    </Line>
                    <Line n="3">ضيفه للسلة واطلب. الدفع كاش لما الطلب يوصلك.</Line>
                </ol>
            ),
        },
        {
            emoji: '🛵',
            title: 'تابع طلبك لحظة بلحظة',
            body: (
                <p>
                    هيجيلك إشعار مع كل خطوة: اتقبل، في الفرن، في السكة، اتوصّل.
                    <br />
                    كل طلباتك القديمة في <b>سجل الطلبات</b> من البروفايل، وتقدر تقيّم الأكل بعد ما يوصلك.
                    <br />
                    <span className="text-[12px] text-muted">التوصيل ببلاش لو طلبك فوق {FREE_DELIVERY_OVER} ج.م.</span>
                </p>
            ),
        },
        {
            emoji: '⭐',
            title: 'كل جنيه بنقطة',
            body: (
                <p>
                    كل جنيه تدفعه بيتحسب لك نقطة.
                    <br />
                    كل <b>100 نقطة = 1 ج.م</b> خصم على طلباتك الجاية. نقطك ومستواك (برونزي، فضي، ذهبي) في البروفايل.
                </p>
            ),
        },
        {
            emoji: '🎂',
            title: 'هدية عيد ميلادك',
            body: hasBirthday ? (
                <p>
                    عيد ميلادك متسجل عندنا ✓
                    <br />
                    يومها هتلاقي <b>خصم <span dir="ltr">10%</span></b> على طلب واحد مستنيك.
                </p>
            ) : (
                <p>
                    سجّل تاريخ ميلادك من <b>تعديل الملف الشخصي</b> وخد <b>خصم <span dir="ltr">10%</span></b> على طلب واحد يوم عيد ميلادك.
                    <br />
                    <span className="text-[12px] text-muted">خلي بالك: التاريخ بيتسجل مرة واحدة بس ومينفعش يتغير بعدها.</span>
                </p>
            ),
        },
        {
            emoji: '🎁',
            title: 'هات صحابك',
            body: (
                <p>
                    كودك في البروفايل — ابعته لصحابك بزرار <b>شارك</b>.
                    <br />
                    صاحبك ياخد <b>500 نقطة</b> أول ما يعمل حساب بيه، وإنت تاخد <b>500 نقطة</b> لما أول طلب ليه يوصل.
                </p>
            ),
        },
        {
            emoji: '👑',
            title: 'عايز مميزات زيادة؟ VIP',
            body: (
                <p>
                    بـ {VIP_MONTHLY_FEE} ج.م في الشهر: التوصيل ببلاش من {VIP_FREE_DELIVERY_OVER} ج.م بس بدل{' '}
                    {FREE_DELIVERY_OVER} ج.م، وتقدر تنزّل قصص تظهر لكل الناس.
                    <br />
                    <span className="text-[12px] text-muted">اطلبه من البروفايل وقت ما تحب.</span>
                </p>
            ),
        },
    ];

    const last = step === steps.length - 1;

    const finish = useCallback(
        (href) => {
            welcomeGuide.close();
            markWelcomeSeen();
            setStep(0);
            if (href) router.push(href);
        },
        [router, markWelcomeSeen]
    );

    const next = useCallback(() => setStep((s) => Math.min(s + 1, steps.length - 1)), [steps.length]);
    const prev = useCallback(() => setStep((s) => Math.max(s - 1, 0)), []);

    // Keyboard: arrows move (RTL, so ← is "next"), Escape skips.
    useEffect(() => {
        if (!open) return;
        const onKey = (e) => {
            if (e.key === 'Escape') finish();
            if (e.key === 'ArrowLeft') next();
            if (e.key === 'ArrowRight') prev();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, finish, next, prev]);

    if (!open) return null;
    const current = steps[step];

    return (
        <div
            className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 animate-fade-in sm:items-center sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-title"
            data-testid="welcome-guide"
        >
            <div
                className="w-full max-w-md rounded-t-3xl border border-border bg-surface px-6 pb-6 pt-4 animate-slide-up sm:rounded-3xl"
                onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
                onTouchEnd={(e) => {
                    if (touchX == null) return;
                    const dx = e.changedTouches[0].clientX - touchX;
                    // RTL: swiping left moves forward.
                    if (dx < -40) next();
                    if (dx > 40) prev();
                    setTouchX(null);
                }}
            >
                <div className="mb-3 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-muted">
                        {step + 1} من {steps.length}
                    </span>
                    {!last && (
                        <button
                            type="button"
                            onClick={() => finish()}
                            className="rounded-lg px-2 py-1 text-xs font-bold text-muted transition hover:text-text"
                        >
                            تخطي
                        </button>
                    )}
                </div>

                <div key={step} className="rise-in flex min-h-[19rem] flex-col items-center text-center">
                    <span className="mb-3 text-5xl" aria-hidden>
                        {current.emoji}
                    </span>
                    <h2 id="welcome-title" className="mb-3 text-xl font-extrabold text-text">
                        {current.title}
                    </h2>
                    <div className="text-sm leading-7 text-text-secondary">{current.body}</div>
                </div>

                {/* Progress dots, each one jumps to its card */}
                <div className="my-5 flex justify-center gap-1.5">
                    {steps.map((s, i) => (
                        <button
                            key={s.title}
                            type="button"
                            aria-label={`الخطوة ${i + 1}`}
                            aria-current={i === step}
                            onClick={() => setStep(i)}
                            className={cx(
                                'h-2 rounded-full transition-all',
                                i === step ? 'w-6 bg-primary' : 'w-2 bg-ink/20 hover:bg-ink/40'
                            )}
                        />
                    ))}
                </div>

                {last ? (
                    <div className="flex flex-col gap-2">
                        <button
                            type="button"
                            onClick={() => finish('/')}
                            className="rounded-2xl bg-primary py-3.5 text-base font-bold text-white transition hover:bg-primary-dark"
                        >
                            يلا نطلب 🍕
                        </button>
                        {!hasBirthday && (
                            <button
                                type="button"
                                onClick={() => finish('/profile/edit')}
                                className="rounded-2xl border border-border py-3 text-sm font-bold text-text transition hover:border-primary"
                            >
                                سجّل عيد ميلادك الأول 🎂
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="flex gap-2">
                        {step > 0 && (
                            <button
                                type="button"
                                onClick={prev}
                                className="rounded-2xl border border-border px-5 py-3.5 text-sm font-bold text-text transition hover:border-primary"
                            >
                                رجوع
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={next}
                            className="flex-1 rounded-2xl bg-primary py-3.5 text-base font-bold text-white transition hover:bg-primary-dark"
                        >
                            {step === 0 ? 'يلا بينا' : 'اللي بعده'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

function Line({ n, children }) {
    return (
        <li className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full bg-primary/15 text-xs font-extrabold text-primary">
                {n}
            </span>
            <span>{children}</span>
        </li>
    );
}
