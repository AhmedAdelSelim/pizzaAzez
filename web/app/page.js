'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import CategoryCard from '@/components/CategoryCard';
import Ltr from '@/components/Ltr';
import CraveRecommendations from '@/components/CraveRecommendations';
import FoodCard from '@/components/FoodCard';
import LastOrderCard from '@/components/LastOrderCard';
import Icon from '@/components/Icon';
import LoadError from '@/components/LoadError';
import PageLoading from '@/components/PageLoading';
import StoryBar from '@/components/StoryBar';
import { useAuth } from '@/context/AuthContext';
import { useMenu } from '@/context/MenuContext';
import { useAddToCart } from '@/hooks/useAddToCart';
import { useApiResource } from '@/hooks/useApiResource';
import { useRecentlyViewed } from '@/hooks/useFavorites';
import api from '@/lib/api';
import { useClientSnapshot } from '@/lib/localStore';
import { cx, itemEmoji } from '@/lib/utils';
import InstallApp from '@/components/InstallApp';

const BANNERS = [
    {
        id: '1',
        title: 'بيتزا طازجة',
        subtitle: 'يومياً من الفرن 🍕',
        buttonText: 'اطلب دلوقتي',
        emoji: '🍕',
        gradient: 'linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))',
    },
    {
        id: '2',
        title: 'عروض حصرية',
        subtitle: 'خصومات لحد ٣٠٪ 🔥',
        buttonText: 'شوف العروض',
        emoji: '🔥',
        gradient: 'linear-gradient(135deg, #7B2FBE, #5A1F9B)',
    },
    {
        id: '3',
        title: 'توصيل سريع',
        subtitle: '٣٠-٤٥ دقيقة بس 🛵',
        buttonText: 'اعرف أكتر',
        emoji: '🛵',
        gradient: 'linear-gradient(135deg, #1565C0, #0D47A1)',
    },
];

function useCountdown(expiresAt) {
    const [timeLeft, setTimeLeft] = useState('');

    useEffect(() => {
        if (!expiresAt) return;
        const update = () => {
            const diff = new Date(expiresAt) - new Date();
            if (diff <= 0) {
                setTimeLeft('العرض خلص');
                return;
            }
            const h = Math.floor(diff / 3600000);
            const m = Math.floor((diff % 3600000) / 60000);
            const s = Math.floor((diff % 60000) / 1000);
            setTimeLeft(
                `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
            );
        };
        update();
        const timer = setInterval(update, 1000);
        return () => clearInterval(timer);
    }, [expiresAt]);

    return timeLeft;
}

function readGreeting() {
    const hour = new Date().getHours();
    return hour < 12 ? 'صباح الخير' : hour < 17 ? 'مساء النور' : 'مساء الخير';
}

export default function HomePage() {
    const router = useRouter();
    const { user } = useAuth();
    const { categories, getPopularItems, isLoading: menuLoading, error: menuError, fetchMenu } = useMenu();
    const addToCart = useAddToCart();
    const greeting = useClientSnapshot(readGreeting, 'أهلاً');
    const recentlyViewed = useRecentlyViewed();
    const popularItems = getPopularItems();

    const [searchQuery, setSearchQuery] = useState('');
    const [currentBanner, setCurrentBanner] = useState(0);

    const fetchFlashDeals = useCallback(() => api.getFlashDeals(), []);
    const { data: flashDeals } = useApiResource(fetchFlashDeals, { initialData: [] });
    const flashDeal = Array.isArray(flashDeals) ? flashDeals[0] : null;
    const flashCountdown = useCountdown(flashDeal?.expires_at);

    // Restarts whenever the slide changes, including from a dot tap, so the
    // dot's fill animation and the actual switch always finish together.
    useEffect(() => {
        const timer = setTimeout(
            () => setCurrentBanner((prev) => (prev + 1) % BANNERS.length),
            3500
        );
        return () => clearTimeout(timer);
    }, [currentBanner]);

    const banner = BANNERS[currentBanner];

    return (
        <main className="flex flex-1 flex-col">
            <header className="rise-in flex items-center gap-4 px-6 pb-5 pt-8">
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-muted">{greeting} 👋</p>
                    <h1 className="truncate text-[1.7rem] leading-tight font-extrabold">
                        <span className="text-gradient-warm">{user?.name?.split(' ')[0] || 'ضيفنا'}</span>
                    </h1>
                    <p className="mt-1 text-sm text-text-secondary/80">نفسك في إيه النهارده؟</p>
                </div>
                {/* A slice that floats beside the greeting: decoration only. */}
                <span aria-hidden className="relative grid size-16 shrink-0 place-items-center">
                    <span className="absolute inset-0 rounded-full bg-primary/25 blur-xl" />
                    {/* Fresh out of the oven: steam curling up off the slice. */}
                    {[0, 1.1, 2.2].map((delay, i) => (
                        <span
                            key={delay}
                            className="absolute -top-3 h-5 w-1 rounded-full bg-white/60 blur-[1px] animate-steam"
                            style={{ left: `${30 + i * 16}%`, animationDelay: `${delay}s` }}
                        />
                    ))}
                    <span className="relative text-5xl animate-bob">🍕</span>
                </span>
            </header>

            <form
                className="rise-in mb-5 px-6"
                style={{ '--d': '80ms' }}
                onSubmit={(e) => {
                    e.preventDefault();
                    router.push(
                        searchQuery.trim()
                            ? `/menu?search=${encodeURIComponent(searchQuery.trim())}`
                            : '/menu'
                    );
                }}
            >
                <div className="az-glass flex items-center gap-2.5 rounded-2xl border border-ink/10 px-4 py-3.5 shadow-lg-soft transition focus-within:border-primary/70 focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-primary)_15%,transparent)]">
                    <Icon name="search-outline" size={20} className="text-primary" />
                    <input
                        type="search"
                        className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
                        placeholder="دوّر على أكلة..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                        <button type="button" onClick={() => setSearchQuery('')} aria-label="مسح">
                            <Icon name="close-circle" size={18} className="text-muted" />
                        </button>
                    )}
                </div>
            </form>

            <StoryBar />

            <CraveRecommendations />

            {flashDeal && flashCountdown && flashCountdown !== 'العرض خلص' && (
                <Link
                    href="/menu"
                    className="relative mx-6 mb-4 flex items-center gap-3 overflow-hidden rounded-2xl px-6 py-3.5 shadow-[0_10px_30px_rgba(123,31,162,0.35)]"
                    style={{ background: 'linear-gradient(to left, #7B1FA2, #4A148C)' }}
                >
                    <span aria-hidden className="az-sheen" />
                    <div className="min-w-0 flex-1">
                        <p className="mb-0.5 text-[10px] font-semibold text-white/70">⚡ عرض خاص</p>
                        <p className="mb-1 truncate text-sm font-extrabold text-white">
                            {flashDeal.title}
                        </p>
                        {flashDeal.discount_percent > 0 && (
                            <p className="text-xs font-bold text-star">
                                خصم {flashDeal.discount_percent}٪
                            </p>
                        )}
                    </div>
                    <div className="text-center">
                        <p className="mb-0.5 text-[10px] text-white/60">هيخلص خلال</p>
                        <p className="text-xl font-extrabold tracking-[2px] text-star tabular-nums">
                            <Ltr>{flashCountdown}</Ltr>
                        </p>
                    </div>
                </Link>
            )}

            <div className="mx-6 mb-6">
                <div
                    className="relative h-40 overflow-hidden rounded-3xl shadow-[0_14px_34px_rgba(0,0,0,0.35)] transition-[background] duration-700"
                    style={{ background: banner.gradient }}
                >
                    {/* Soft highlight and a passing sheen give the flat gradient depth. */}
                    <span aria-hidden className="pointer-events-none absolute -start-10 -top-16 size-52 rounded-full bg-white/15 blur-2xl" />
                    <span aria-hidden className="az-sheen" />
                    <div key={banner.id} className="relative z-10 flex h-full flex-col justify-center p-6 animate-fade-slide">
                        <p className="mb-1 text-xs font-medium text-white/80">{banner.subtitle}</p>
                        <h2 className="mb-3.5 text-2xl font-extrabold text-white">{banner.title}</h2>
                        <Link
                            href="/offers"
                            className="flex w-fit items-center gap-1.5 rounded-full bg-black/25 px-4 py-2 text-xs font-bold text-white transition hover:bg-black/40"
                        >
                            {banner.buttonText}
                            <Icon name="arrow-back" size={15} />
                        </Link>
                    </div>
                    <span
                        key={`emoji-${banner.id}`}
                        aria-hidden
                        className="pointer-events-none absolute -bottom-3 end-2 text-[110px] leading-none opacity-90 drop-shadow-[0_10px_20px_rgba(0,0,0,0.35)] animate-stamp"
                    >
                        <span className="inline-block animate-bob">{banner.emoji}</span>
                    </span>
                </div>

                <div className="mt-2.5 flex justify-center gap-1.5">
                    {BANNERS.map((b, i) => (
                        <button
                            key={b.id}
                            type="button"
                            aria-label={`الإعلان ${i + 1}`}
                            onClick={() => setCurrentBanner(i)}
                            className={cx(
                                'relative h-1.5 overflow-hidden rounded-full transition-all duration-300',
                                i === currentBanner ? 'w-8 bg-border' : 'w-1.5 bg-border hover:bg-muted'
                            )}
                        >
                            {/* The active dot fills up as the slide's time runs out. */}
                            {i === currentBanner && (
                                <span
                                    key={currentBanner}
                                    className="absolute inset-0 rounded-full bg-gradient-to-l from-secondary to-primary animate-fill"
                                />
                            )}
                        </button>
                    ))}
                </div>
            </div>

            <section className="mb-6">
                <div className="mb-4 flex items-center justify-between px-6">
                    <h2 className="flex items-center gap-2 text-lg font-bold text-text">
                        <span aria-hidden className="h-5 w-1 rounded-full bg-gradient-to-b from-secondary to-primary" />
                        الأقسام
                    </h2>
                    <Link
                        href="/menu"
                        className="group flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary transition hover:bg-primary/20"
                    >
                        عرض الكل
                        <Icon name="arrow-back" size={13} className="transition group-hover:-translate-x-0.5" />
                    </Link>
                </div>
                <div className="no-scrollbar edge-fade-x flex gap-4 overflow-x-auto px-6 pb-1">
                    {/* Placeholders the shape of a category, so the row doesn't sit empty. */}
                    {menuLoading &&
                        Array.from({ length: 5 }, (_, i) => (
                            <span
                                key={i}
                                data-testid="category-skeleton"
                                className="flex w-20 shrink-0 animate-pulse flex-col items-center"
                            >
                                <span className="mb-2 size-16 rounded-full bg-surface" />
                                <span className="h-2.5 w-12 rounded bg-surface" />
                            </span>
                        ))}
                    {categories.map((category, i) => (
                        <div key={category.id} className="rise-in" style={{ '--d': `${Math.min(i, 8) * 45}ms` }}>
                            <CategoryCard
                                category={category}
                                onClick={() => router.push(`/category/${category.id}`)}
                            />
                        </div>
                    ))}
                </div>
            </section>

            <LastOrderCard />

            <InstallApp className="mx-6 mb-6" />

            {recentlyViewed.length > 0 && (
                <section className="mb-6">
                    <h2 className="mb-4 flex items-center gap-2 px-6 text-lg font-bold text-text">
                        <span aria-hidden className="h-5 w-1 rounded-full bg-gradient-to-b from-secondary to-primary" />
                        شفتها قريب 👁
                    </h2>
                    <div className="no-scrollbar edge-fade-x flex gap-2.5 overflow-x-auto px-6 pb-1">
                        {recentlyViewed.map((item) => (
                            <Link
                                key={item.id}
                                href={`/item/${item.id}`}
                                className="az-gradient-border flex w-25 shrink-0 flex-col items-center rounded-2xl p-3 transition hover:-translate-y-0.5"
                            >
                                <span className="mb-1.5 text-3xl">{itemEmoji(item)}</span>
                                <span className="mb-1 w-full truncate text-center text-[10px] font-bold text-text">
                                    {item.name}
                                </span>
                                <span className="text-[10px] font-semibold text-primary">
                                    {item.price} ج.م
                                </span>
                            </Link>
                        ))}
                    </div>
                </section>
            )}

            <section className="mb-6">
                <div className="mb-4 flex items-center justify-between px-6">
                    <h2 className="flex items-center gap-2 text-lg font-bold text-text">
                        <span aria-hidden className="h-5 w-1 rounded-full bg-gradient-to-b from-secondary to-primary" />
                        الأكتر طلباً 🌟
                    </h2>
                    <Link
                        href="/menu"
                        className="group flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary transition hover:bg-primary/20"
                    >
                        عرض الكل
                        <Icon name="arrow-back" size={13} className="transition group-hover:-translate-x-0.5" />
                    </Link>
                </div>
                {menuLoading ? (
                    <PageLoading className="py-12" />
                ) : menuError ? (
                    <LoadError message={menuError} onRetry={fetchMenu} />
                ) : (
                    <div className="grid grid-cols-2 gap-4 px-6 sm:grid-cols-3 lg:grid-cols-4">
                        {popularItems.slice(0, 6).map((item, i) => (
                            <div key={item.id} className="rise-in h-full" style={{ '--d': `${i * 70}ms` }}>
                                <FoodCard item={item} onAddToCart={addToCart} />
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </main>
    );
}
