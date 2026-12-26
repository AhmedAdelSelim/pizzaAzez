'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import Ltr from '@/components/Ltr';
import Spinner from '@/components/Spinner';
import { useAuth } from '@/context/AuthContext';
import { useUI } from '@/context/UIContext';
import api from '@/lib/api';
import { cx, egp } from '@/lib/utils';
import { LOYALTY_POINTS_PER_POUND, VIP_MONTHLY_FEE } from '@/lib/restaurant';
import { welcomeGuide } from '@/lib/welcomeGuide';
import InstallApp from '@/components/InstallApp';
import NotificationsToggle from '@/components/NotificationsToggle';

/**
 * An entry either navigates (`href`) or explains itself (`note`).
 *
 * The `note` form exists because the RN screen these were ported from left some
 * rows deliberately inert, and the port gave them arbitrary destinations to fill
 * the gap — "طريقة الدفع" pointed at /checkout, which redirects straight back to
 * /cart whenever the cart is empty. Saying "cash only" is more use than a row
 * that bounces you somewhere unrelated.
 */
const MENU_ITEMS = [
    { icon: 'person-outline', label: 'تعديل الملف الشخصي', href: '/profile/edit' },
    { icon: 'time-outline', label: 'سجل الطلبات', href: '/orders' },
    { icon: 'heart-outline', label: 'المفضلة', href: '/favorites' },
    { icon: 'location-outline', label: 'عناوين التوصيل', href: '/profile/edit#address' },
    {
        icon: 'card-outline',
        label: 'طريقة الدفع',
        note: {
            title: 'طريقة الدفع',
            message: 'الدفع كاش عند الاستلام هو الطريقة الوحيدة المتاحة دلوقتي.',
        },
    },
    { icon: 'compass-outline', label: 'إزاي تستخدم الموقع', guide: true },
    { icon: 'help-circle-outline', label: 'المساعدة والدعم', href: '/about' },
    { icon: 'bulb-outline', label: 'الاقتراحات والشكاوي', href: '/suggestions' },
    { icon: 'information-circle-outline', label: 'عن التطبيق', href: '/about' },
];

const VIP_FEE = egp(VIP_MONTHLY_FEE);

const VIP_BENEFITS = [
    { icon: 'gift-outline', text: 'خصومات حصرية لحد ٢٥٪ على كل الطلبات', color: '#FFD700' },
    { icon: 'restaurant-outline', text: 'دوق الأصناف الجديدة قبل أي حد', color: '#E85D2C' },
    { icon: 'headset-outline', text: 'خدمة عملاء مخصوصة ليك وبأولوية', color: '#00C9A7' },
    { icon: 'car-outline', text: 'توصيل مجاني للطلبات فوق ١٠٠ ج.م', color: '#2196F3' },
];

function getLoyaltyTier(points) {
    if (points >= 1000) return { label: 'ذهبي', icon: '🥇', color: '#FFD700', next: null };
    if (points >= 500)
        return { label: 'فضي', icon: '🥈', color: '#C0C0C0', next: 1000, needed: 1000 - points };
    return { label: 'برونزي', icon: '🥉', color: '#CD7F32', next: 500, needed: 500 - points };
}

export default function ProfilePage() {
    const { user, token, logout, refreshProfile } = useAuth();
    const { alert, confirm, toast } = useUI();

    const [isRequesting, setIsRequesting] = useState(false);
    const [showVipModal, setShowVipModal] = useState(false);
    const [loyaltyPoints, setLoyaltyPoints] = useState(null);
    const [loyaltyFailed, setLoyaltyFailed] = useState(false);
    const [referralStats, setReferralStats] = useState(null);

    useEffect(() => {
        if (!token) return;
        refreshProfile();
        api.getLoyaltyPoints(token)
            .then((d) => setLoyaltyPoints(d.points || 0))
            .catch(() => setLoyaltyFailed(true));
        api.getReferralStats(token)
            .then(setReferralStats)
            .catch(() => { });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    const isVip = user?.vip_status === 'vip';
    const loyaltyTier = loyaltyPoints !== null ? getLoyaltyTier(loyaltyPoints) : null;
    // First letter of the name, skipping punctuation such as a leading "_".
    const initial = user?.name?.match(/\p{L}/u)?.[0]?.toUpperCase() || '؟';
    const referralCode = referralStats?.referral_code || user?.referral_code || null;
    const [friendCode, setFriendCode] = useState('');
    const [applyingCode, setApplyingCode] = useState(false);

    const applyFriendCode = async () => {
        if (!friendCode.trim()) return;
        setApplyingCode(true);
        try {
            await api.applyReferral(friendCode.trim(), token);
            toast('🎉 تمام! إنت وصاحبك هتاخدوا 500 نقطة لكل واحد أول ما أول طلب ليك يوصل', 'success');
            setFriendCode('');
            refreshProfile();
            api.getReferralStats(token).then(setReferralStats).catch(() => {});
            api.getLoyaltyPoints(token).then((d) => setLoyaltyPoints(d.points || 0)).catch(() => {});
        } catch (e) {
            alert('كود الإحالة', e.message);
        } finally {
            setApplyingCode(false);
        }
    };

    const handleShareReferral = async () => {
        if (!referralCode) return;
        const link = `${window.location.origin}/register?ref=${referralCode}`;
        const message = `اعمل حساب على بيتزا عزيز بالكود بتاعي ${referralCode} وخد 500 نقطة مع أول طلب 🍕\n${link}`;
        // Browsers differ here: phones and Safari have a share sheet, desktop
        // Firefox does not, and some in-app browsers block the clipboard. Try
        // each in turn so every browser ends with something the customer sees.
        if (navigator.share) {
            try {
                await navigator.share({ text: message });
                return;
            } catch (error) {
                if (error?.name === 'AbortError') return; // closed the sheet
            }
        }
        try {
            await navigator.clipboard.writeText(message);
            toast('📋 كود الإحالة اتنسخ', 'success');
        } catch {
            alert('كود الإحالة', `انسخ الكود وابعته لصحابك: ${referralCode}`);
        }
    };

    const handleLogout = async () => {
        const ok = await confirm('تسجيل الخروج', 'متأكد إنك عايز تخرج؟', {
            confirmText: 'خروج',
            destructive: true,
        });
        if (ok) logout();
    };

    const handleRequestVip = async () => {
        setIsRequesting(true);
        try {
            await api.requestVip(token);
            setShowVipModal(false);
            toast(`طلبك اتبعت — ادفع ${VIP_FEE} عشان تتفعّل العضوية`, 'success');
            await refreshProfile();
        } catch (error) {
            alert('خطأ', error.message);
        } finally {
            setIsRequesting(false);
        }
    };

    return (
        <main className="flex flex-1 flex-col">
            <header className="rise-in px-6 pb-4 pt-8">
                <h1 className="text-2xl font-extrabold text-text">حسابي</h1>
            </header>

            <div className="flex flex-col gap-4 px-6 pb-6">
                {/* User card */}
                <section
                    className={cx(
                        'rise-in relative flex items-center gap-4 overflow-hidden rounded-3xl p-5 shadow-lg-soft',
                        isVip ? 'border border-star/40' : 'az-gradient-border'
                    )}
                    style={isVip ? { background: 'linear-gradient(135deg, #2D2000, var(--color-background))' } : undefined}
                >
                    <span aria-hidden className="pointer-events-none absolute -end-12 -top-12 size-40 rounded-full bg-primary/20 blur-3xl" />
                    {/* Spinning gradient halo around the avatar. */}
                    <span className="relative grid size-[5.25rem] shrink-0 place-items-center">
                        <span
                            aria-hidden
                            className="absolute inset-0 animate-[spin_6s_linear_infinite] rounded-full"
                            style={{
                                background: isVip
                                    ? 'conic-gradient(#FFD700, #FFB95E, #FFF3B0, #FFD700)'
                                    : 'conic-gradient(var(--color-primary), var(--color-secondary), #7B2FBE, var(--color-primary))',
                            }}
                        />
                    <span
                        className={cx(
                            'relative grid size-18 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-light ring-[3px] ring-surface'
                        )}
                    >
                        {user?.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={user.image} alt="" className="size-full object-cover" />
                        ) : (
                            <span className="text-gradient-warm text-3xl font-extrabold">
                                {initial}
                            </span>
                        )}
                    </span>
                    </span>

                    <div className="relative min-w-0 flex-1">
                        <p className="truncate text-lg font-bold text-text">
                            {user?.name || 'المستخدم'}
                        </p>
                        <p className="text-xs text-muted" dir="ltr">
                            {user?.phone || 'من غير رقم تليفون'}
                        </p>

                        <div className="mt-2">
                            {isVip ? (
                                <span className="inline-block rounded-full bg-star/15 px-3 py-1 text-xs font-bold text-star animate-vip-glow">
                                    👑 عضو VIP
                                </span>
                            ) : user?.vip_status === 'pending' ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-warning/20 px-3 py-1 text-xs font-bold text-warning">
                                    <Icon name="time-outline" size={12} />
                                    الطلب قيد المراجعة · ادفع {VIP_FEE} للتفعيل
                                </span>
                            ) : null}
                        </div>
                    </div>
                </section>

                {/* Join VIP: a full-width gold card, so the offer can't be missed. */}
                {!isVip && user?.vip_status !== 'pending' && (
                    <section
                        data-testid="vip-join-card"
                        className="rise-in relative overflow-hidden rounded-3xl border border-star/40 p-5 shadow-lg-soft"
                        style={{
                            '--d': '40ms',
                            background:
                                'radial-gradient(120% 140% at 0% 0%, rgba(255,215,0,0.28), transparent 55%), linear-gradient(135deg, #3D2800, var(--color-background))',
                        }}
                    >
                        <span aria-hidden className="az-sheen" />
                        <div className="relative flex items-center gap-4">
                            <span className="text-5xl drop-shadow-[0_8px_16px_rgba(255,215,0,0.35)] animate-bob">👑</span>
                            <div className="min-w-0 flex-1">
                                <h2 className="text-lg font-extrabold text-star">عضوية VIP</h2>
                                <p className="mt-0.5 text-xs leading-5 text-text/80">
                                    خصومات حصرية، توصيل مجاني فوق ١٠٠ ج.م، وتنشر قصص
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowVipModal(true)}
                            className="relative mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#FFD700] to-[#F4A442] py-3.5 text-sm font-extrabold text-[#2D2000] shadow-[0_10px_30px_-10px_rgba(255,215,0,0.7)] transition hover:brightness-110 animate-breathe"
                        >
                            <Icon name="star" size={18} />
                            انضم للـ VIP · {VIP_FEE}/شهر
                        </button>
                    </section>
                )}

                {/* Loyalty: hold its place while the points load, so the page doesn't jump. */}
                {!loyaltyTier && !loyaltyFailed && (
                    <div data-testid="loyalty-skeleton" className="h-[92px] animate-pulse rounded-2xl bg-surface" />
                )}
                {loyaltyTier && (
                    <section
                        className="rise-in relative flex items-center justify-between overflow-hidden rounded-3xl border border-white/10 p-5 shadow-lg-soft"
                        style={{
                            '--d': '80ms',
                            background: `radial-gradient(120% 140% at 100% 0%, ${loyaltyTier.color}40, transparent 55%), linear-gradient(to left, #3D2800, var(--color-background))`,
                        }}
                    >
                        <span aria-hidden className="az-sheen" />
                        <div className="relative min-w-0 flex-1">
                            <div className="mb-1 flex items-center gap-2">
                                <span className="text-lg">{loyaltyTier.icon}</span>
                                <span className="text-sm font-bold" style={{ color: loyaltyTier.color }}>
                                    {loyaltyTier.label}
                                </span>
                            </div>
                            <p className="text-2xl font-extrabold text-text">{loyaltyPoints} نقطة</p>
                            {loyaltyTier.next && (
                                <>
                                    {/* Progress toward the next tier. */}
                                    <div className="my-2 h-2 w-full max-w-56 overflow-hidden rounded-full bg-black/30">
                                        <div
                                            className="h-full rounded-full transition-[width] duration-1000"
                                            style={{
                                                width: `${Math.max(4, Math.min(100, (loyaltyPoints / loyaltyTier.next) * 100))}%`,
                                                background: `linear-gradient(to left, ${loyaltyTier.color}, var(--color-secondary))`,
                                                boxShadow: `0 0 10px ${loyaltyTier.color}`,
                                            }}
                                        />
                                    </div>
                                    <p className="text-[11px] text-muted">
                                        {loyaltyTier.needed} نقطة للمستوى التالي
                                    </p>
                                </>
                            )}
                            <p className="text-[11px] text-muted">{LOYALTY_POINTS_PER_POUND} نقطة = خصم 1 ج.م</p>
                        </div>
                        <span className="relative text-6xl drop-shadow-[0_10px_20px_rgba(0,0,0,0.45)] animate-float">{loyaltyTier.icon}</span>
                    </section>
                )}

                {/* Referral */}
                {referralCode && (
                    <section className="az-gradient-border rise-in rounded-3xl p-5" style={{ '--d': '160ms' }}>
                        <div className="mb-1 flex items-center gap-2">
                            <Icon name="people-outline" size={20} className="text-accent" />
                            <h2 className="text-base font-bold text-text">كود الإحالة</h2>
                        </div>
                        <p className="mb-3 text-xs leading-5 text-muted">
                            لما صاحبك يعمل حساب بكودك وأول طلب ليه يوصل، كل واحد فيكم ياخد 500 نقطة.
                        </p>
                        {referralStats?.own_points_waiting && (
                            <p className="mb-3 rounded-xl bg-star/10 px-3 py-2 text-[11px] font-semibold text-star">
                                🎁 عندك 500 نقطة مستنياك — هتنزل أول ما أول طلب ليك يوصل
                            </p>
                        )}
                        {referralStats?.referrals_waiting > 0 && (
                            <p className="mb-3 rounded-xl bg-star/10 px-3 py-2 text-[11px] font-semibold text-star">
                                ⏳ {referralStats.referrals_waiting === 1 ? 'صاحب واحد' : `${referralStats.referrals_waiting} صحاب`} سجّلوا
                                بكودك — نقطك هتنزل أول ما أول طلب ليهم يوصل
                            </p>
                        )}

                        {referralStats?.referral_count > 0 && (
                            <div className="mb-3 flex items-center rounded-xl bg-background-light py-3">
                                <div className="flex-1 text-center">
                                    <p className="text-lg font-extrabold text-accent">
                                        {referralStats.referral_count}
                                    </p>
                                    <p className="text-[10px] text-muted">صديق</p>
                                </div>
                                <div className="h-8 w-px bg-border" />
                                <div className="flex-1 text-center">
                                    <p className="text-lg font-extrabold text-star">
                                        {referralStats.points_from_referrals}
                                    </p>
                                    <p className="text-[10px] text-muted">نقطة مكتسبة</p>
                                </div>
                            </div>
                        )}

                        <div className="flex items-center gap-3">
                            <span className="flex-1 rounded-xl border border-dashed border-accent/50 bg-background-light py-2.5 text-center text-base font-extrabold tracking-widest text-accent">
                                <Ltr>{referralCode}</Ltr>
                            </span>
                            <button
                                type="button"
                                onClick={handleShareReferral}
                                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-primary to-primary-dark px-4 py-2.5 text-sm font-bold text-white glow-primary transition hover:brightness-110 active:scale-95"
                            >
                                <Icon name="share-social-outline" size={18} />
                                شارك
                            </button>
                        </div>

                        {/* Signed up without a friend's code: can still add one before the first order */}
                        {referralStats && !referralStats.referred && (
                            <div className="mt-4 border-t border-border pt-4">
                                <p className="mb-2 text-xs font-semibold text-text">عندك كود من صاحبك؟</p>
                                <div className="flex gap-2">
                                    <input
                                        dir="ltr"
                                        value={friendCode}
                                        onChange={(e) => setFriendCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                                        placeholder="AZ..."
                                        maxLength={12}
                                        aria-label="كود صاحبك"
                                        className="az-input min-w-0 flex-1 !py-2 text-center font-bold tracking-widest"
                                    />
                                    <button
                                        type="button"
                                        onClick={applyFriendCode}
                                        disabled={applyingCode || !friendCode.trim()}
                                        className="rounded-xl border border-primary px-4 text-sm font-bold text-primary transition hover:bg-primary/10 disabled:opacity-50"
                                    >
                                        {applyingCode ? '...' : 'استخدمه'}
                                    </button>
                                </div>
                                <p className="mt-1.5 text-[10px] text-muted">بيتكتب قبل أول طلب بس.</p>
                            </div>
                        )}
                    </section>
                )}

                {/* Menu */}
                <section className="az-gradient-border rise-in overflow-hidden rounded-3xl" style={{ '--d': '240ms' }}>
                    {user?.role === 'admin' && (
                        <Link
                            href="/admin"
                            className="flex items-center gap-3 border-b border-border p-4 transition hover:bg-surface-light"
                        >
                            <span className="grid size-10 place-items-center rounded-xl bg-primary/15">
                                <Icon name="shield-checkmark" size={20} className="text-primary" />
                            </span>
                            <span className="flex-1 text-sm font-medium text-text">لوحة الإدارة</span>
                            <Icon name="chevron-back" size={18} className="text-muted" />
                        </Link>
                    )}

                    {MENU_ITEMS.map((item, index) => {
                        const rowClass = cx(
                            'group flex w-full items-center gap-3 p-4 text-right transition hover:bg-surface-light',
                            index < MENU_ITEMS.length - 1 && 'border-b border-border'
                        );
                        const body = (
                            <>
                                <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-primary/25 to-secondary/10 transition group-hover:scale-110 group-hover:-rotate-6">
                                    <Icon name={item.icon} size={20} className="text-primary-light" />
                                </span>
                                <span className="flex-1 text-sm font-medium text-text">
                                    {item.label}
                                </span>
                                <Icon name="chevron-back" size={18} className="text-muted transition group-hover:-translate-x-1 group-hover:text-primary" />
                            </>
                        );

                        return item.href ? (
                            <Link key={item.label} href={item.href} className={rowClass}>
                                {body}
                            </Link>
                        ) : (
                            <button
                                key={item.label}
                                type="button"
                                onClick={() =>
                                    item.guide ? welcomeGuide.open(user?.id) : alert(item.note.title, item.note.message)
                                }
                                className={rowClass}
                            >
                                {body}
                            </button>
                        );
                    })}
                </section>

                <section className="rounded-3xl border border-border bg-surface px-4">
                    <NotificationsToggle audience="customer" className="border-b border-border" />
                    <InstallApp variant="row" />
                </section>

                <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-error/30 py-4 text-sm font-bold text-error transition hover:bg-error/10"
                >
                    <Icon name="log-out-outline" size={22} />
                    تسجيل الخروج
                </button>

                <p className="text-center text-[11px] text-muted">بيتزا عزيز • الإصدار ١.٠.٠</p>
            </div>

            {/* VIP benefits modal */}
            {showVipModal && (
                <div
                    className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 sm:items-center sm:p-6 animate-fade-in"
                    onClick={() => setShowVipModal(false)}
                    role="dialog"
                    aria-modal="true"
                >
                    <div
                        className="w-full max-w-md overflow-hidden rounded-t-3xl bg-surface animate-slide-up sm:rounded-3xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            className="p-6 text-center"
                            style={{ background: 'linear-gradient(135deg, #3D2800, var(--color-surface))' }}
                        >
                            <p className="text-4xl">👑</p>
                            <h2 className="mt-2 text-xl font-bold text-text">مميزات عضوية VIP</h2>
                            <p className="text-xs text-muted">خليك من النخبة واستمتع بمزايا حصرية</p>
                            <p className="mt-4" data-testid="vip-fee">
                                <span className="text-gradient-warm text-4xl font-black">{VIP_FEE}</span>
                                <span className="ms-1 text-sm font-bold text-muted">/ شهرياً</span>
                            </p>
                        </div>

                        <div className="flex flex-col gap-3 p-6">
                            {VIP_BENEFITS.map((benefit) => (
                                <div key={benefit.text} className="flex items-center gap-3">
                                    <span
                                        className="grid size-10 shrink-0 place-items-center rounded-xl"
                                        style={{ background: `${benefit.color}20` }}
                                    >
                                        <Icon name={benefit.icon} size={20} color={benefit.color} />
                                    </span>
                                    <span className="flex-1 text-xs leading-5 text-text">
                                        {benefit.text}
                                    </span>
                                </div>
                            ))}
                        </div>

                        <div className="px-6 pb-6">
                            <p className="mb-4 flex items-start gap-2 rounded-xl bg-star/10 p-3 text-[11px] leading-5 text-text">
                                <Icon name="cash-outline" size={16} className="mt-0.5 shrink-0 text-star" />
                                <span>
                                    الاشتراك {VIP_FEE} شهرياً، بيتدفع للمطعم كاش أو بفودافون كاش.
                                    عضويتك هتتفعّل أول ما الدفع يتأكد، وبتتجدد كل شهر بنفس المبلغ.
                                </span>
                            </p>
                            <button
                                type="button"
                                onClick={handleRequestVip}
                                disabled={isRequesting}
                                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-primary to-primary-dark py-3.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-70"
                            >
                                {isRequesting ? (
                                    <Spinner size={18} />
                                ) : (
                                    <>
                                        <Icon name="star" size={18} className="text-star" />
                                        اطلب العضوية · {VIP_FEE}/شهر
                                    </>
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowVipModal(false)}
                                className="mt-2 w-full py-3 text-sm text-muted transition hover:text-text"
                            >
                                مش دلوقتي
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}
