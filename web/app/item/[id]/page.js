'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import ReviewItem from '@/components/ReviewItem';
import LoadError from '@/components/LoadError';
import PageLoading from '@/components/PageLoading';
import PizzaBoard from '@/components/PizzaBoard';
import PizzaBoxScene from '@/components/PizzaBoxScene';
import PizzaBuilder from '@/components/PizzaBuilder';
import SlideToCart from '@/components/SlideToCart';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useMenu } from '@/context/MenuContext';
import { useUI } from '@/context/UIContext';
import { pushRecentlyViewed } from '@/hooks/useFavorites';
import api from '@/lib/api';
import { flyToCart } from '@/lib/flyToCart';
import { foodImage } from '@/lib/imageUrl';
import { reducedMotion } from '@/lib/motion';
import { COMBO_OPTIONS, servesFor } from '@/lib/restaurant';
import { builderFor, signatureToppings, toppingById, toppingPrice, toppingsTotal, useToppings } from '@/lib/toppings';
import { cx, egp, itemEmoji } from '@/lib/utils';


export default function FoodDetailPage() {
    const { id } = useParams();
    const router = useRouter();
    const { addItem } = useCart();
    const { token } = useAuth();
    const { getItemById, isLoading: menuLoading } = useMenu();
    const { alert, toast } = useUI();

    // Redraw when the admin's toppings list arrives.
    useToppings();
    const [fetchedItem, setFetchedItem] = useState(null);
    const [notFound, setNotFound] = useState(false);
    const [loadError, setLoadError] = useState(null);
    const [attempt, setAttempt] = useState(0);
    const [selectedSize, setSelectedSize] = useState(null);
    const [selectedExtras, setSelectedExtras] = useState([]);
    const [selectedToppings, setSelectedToppings] = useState([]);
    const [selectedCombos, setSelectedCombos] = useState([]);
    const [quantity, setQuantity] = useState(1);
    const [isAdded, setIsAdded] = useState(false);
    // The toppings being boxed while the add-to-cart animation plays, else null.
    const [boxing, setBoxing] = useState(null);

    const [reviews, setReviews] = useState([]);
    const [reviewRating, setReviewRating] = useState(5);
    const [reviewComment, setReviewComment] = useState('');
    const [submittingReview, setSubmittingReview] = useState(false);
    const [showReviewForm, setShowReviewForm] = useState(false);

    // Prefer the already-loaded menu, fall back to a direct fetch on deep links.
    const item = getItemById(id) || fetchedItem;

    useEffect(() => {
        if (item || menuLoading) return;
        let cancelled = false;
        api.getMenuItem(id)
            .then((found) => !cancelled && setFetchedItem(found))
            .catch((error) => {
                if (cancelled) return;
                // Only a 404 means the item is gone; anything else is a failed
                // load the user can retry.
                if (error.status === 404) setNotFound(true);
                else setLoadError(error.message);
            });
        return () => {
            cancelled = true;
        };
    }, [id, item, menuLoading, attempt]);

    const retryLoad = () => {
        setLoadError(null);
        setAttempt((n) => n + 1);
    };

    useEffect(() => {
        if (!item) return;

        api.getItemReviews(item.id)
            .then((data) => {
                if (Array.isArray(data)) setReviews(data);
            })
            .catch(() => { });

        pushRecentlyViewed(item);
        // Only re-run when a different item is opened.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [item?.id]);

    if (notFound) {
        return (
            <main className="grid flex-1 place-items-center p-6 text-center">
                <div>
                    <p className="mb-4 text-lg font-bold text-text">الصنف ده مش موجود</p>
                    <Button title="ارجع للمنيو" onClick={() => router.push('/menu')} fullWidth={false} />
                </div>
            </main>
        );
    }

    if (!item && loadError) {
        return (
            <main className="flex flex-1 flex-col">
                <LoadError message={loadError} onRetry={retryLoad} />
            </main>
        );
    }

    if (!item) {
        return (
            <main className="flex flex-1 flex-col">
                <PageLoading />
            </main>
        );
    }

    const needsSize = item.sizes?.length > 0;
    const builder = builderFor(item);
    const heroToppings = builder?.base === 'pizza' ? signatureToppings(item) : [];
    const basePrice = selectedSize?.price ?? (needsSize ? null : item.price);
    // A topping can cost more on a bigger size; until one is picked, show the base price.
    const toppingSize = needsSize ? selectedSize?.name || null : null;
    const toppingsPrice = toppingsTotal(selectedToppings, toppingSize);
    // One unit: the size's price plus every topping put on it.
    const currentPrice = basePrice == null ? null : basePrice + toppingsPrice;
    // A bigger size draws a bigger pie, so picking XL visibly grows it.
    const sizeIndex = needsSize ? item.sizes.findIndex((s) => s.name === selectedSize?.name) : -1;
    const pieScale =
        sizeIndex < 0 ? 0.9 : 0.8 + (0.2 * sizeIndex) / Math.max(1, item.sizes.length - 1);

    const toggleTopping = (toppingId) =>
        setSelectedToppings((prev) =>
            prev.includes(toppingId) ? prev.filter((t) => t !== toppingId) : [...prev, toppingId]
        );
    const comboTotal = selectedCombos.reduce(
        (sum, comboId) => sum + (COMBO_OPTIONS.find((o) => o.id === comboId)?.price || 0),
        0
    );

    const toggleCombo = (comboId) =>
        setSelectedCombos((prev) =>
            prev.includes(comboId) ? prev.filter((c) => c !== comboId) : [...prev, comboId]
        );

    const toggleExtra = (extra) =>
        setSelectedExtras((prev) =>
            prev.includes(extra) ? prev.filter((e) => e !== extra) : [...prev, extra]
        );

    const handleAddToCart = (e) => {
        if (needsSize && !selectedSize) return;

        if (builder) {
            if (!reducedMotion()) setBoxing(selectedToppings);
        } else {
            const photo = document.querySelector('[data-item-hero]');
            flyToCart(e?.currentTarget, { image: photo?.currentSrc, emoji: itemEmoji(item) });
        }

        addItem({
            ...item,
            price: currentPrice,
            quantity,
            selectedSize: selectedSize?.name || null,
            selectedExtras: builder
                ? selectedToppings.map((t) => toppingById(t)?.label).filter(Boolean)
                : selectedExtras,
            toppings: builder ? selectedToppings : [],
        });

        selectedCombos.forEach((comboId) => {
            const combo = COMBO_OPTIONS.find((o) => o.id === comboId);
            if (combo) {
                addItem({
                    id: `combo-${comboId}`,
                    name: combo.label,
                    price: combo.price,
                    quantity: 1,
                    selectedSize: null,
                    selectedExtras: [],
                });
            }
        });

        setIsAdded(true);
        setTimeout(() => setIsAdded(false), 2000);
    };

    const handleSubmitReview = async () => {
        if (!token) {
            alert('تنبيه', 'لازم تسجّل دخول الأول');
            return;
        }
        setSubmittingReview(true);
        try {
            const newReview = await api.addItemReview(item.id, reviewRating, reviewComment, token);
            setReviews((prev) => [newReview, ...prev]);
            setReviewComment('');
            setReviewRating(5);
            setShowReviewForm(false);
            toast('تقييمك وصل، شكراً!', 'success');
        } catch (error) {
            alert('خطأ', error.message);
        } finally {
            setSubmittingReview(false);
        }
    };

    return (
        <main className="flex flex-1 flex-col pb-28">
            <div className="relative h-70 overflow-hidden">
                {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={foodImage(item.image, { width: 800, ratio: '16:9' })}
                        alt={item.name}
                        data-item-hero
                        fetchPriority="high"
                        className="size-full object-cover animate-hero-zoom"
                    />
                ) : (
                    <div className="grid size-full place-items-center bg-[radial-gradient(circle_at_50%_45%,color-mix(in_srgb,var(--color-primary)_35%,transparent),var(--color-surface)_65%)] text-[110px]">
                        {builder?.base === 'pizza' ? (
                            // Picks up where the menu's pizza carousel zoomed in.
                            <PizzaBoard className="w-56 animate-hero-zoom">
                                <PizzaBuilder toppings={heroToppings} animate={false} className="size-full" />
                            </PizzaBoard>
                        ) : (
                            <span className="animate-float drop-shadow-[0_18px_30px_rgba(0,0,0,0.5)]">{itemEmoji(item)}</span>
                        )}
                    </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-30 bg-gradient-to-t from-background to-transparent" />

                <button
                    type="button"
                    onClick={() => router.back()}
                    aria-label="رجوع"
                    className="absolute end-5 top-5 grid size-10 place-items-center rounded-full border border-white/15 bg-black/30 text-white backdrop-blur-md transition hover:bg-black/50 active:scale-90"
                >
                    <Icon name="arrow-forward" size={22} />
                </button>

                {(item.is_special || item.isSpecial) && (
                    <span className="absolute start-5 top-5 rounded-full bg-gradient-to-l from-secondary to-primary px-3 py-1 text-xs font-bold text-white shadow-[0_6px_16px_color-mix(in_srgb,var(--color-primary)_50%,transparent)]">
                        🔥 عرض خاص
                    </span>
                )}
            </div>

            {/* Pulled up over the photo's fade so the title sits on the image's edge. */}
            <div className="relative -mt-8 px-6 rise-in">
                <div className="mb-3 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                        <h1 className="text-[1.7rem] leading-tight font-extrabold text-text drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]">{item.name}</h1>
                        <div className="mt-1 flex items-center gap-1.5">
                            <Icon name="star" size={14} className="text-star" />
                            <span className="text-xs font-semibold text-star">{item.rating ?? 0}</span>
                            <span className="text-xs text-muted">
                                (
                                {Array.isArray(item.reviews) ? item.reviews.length : item.reviews || 0}{' '}
                                تقييم)
                            </span>
                        </div>
                    </div>
                    <div
                        key={currentPrice || 'none'}
                        className="az-gradient-border shrink-0 rounded-2xl px-4 py-2 text-lg font-extrabold shadow-lg-soft animate-stamp"
                    >
                        <span className="text-gradient-warm">{currentPrice ? egp(currentPrice) : 'اختار'}</span>
                    </div>
                </div>

                {item.description && (
                    <p className="mb-6 text-sm leading-6 text-muted">{item.description}</p>
                )}

                {needsSize && (
                    <section className="mb-6">
                        <h2 className="mb-3 text-base font-bold text-text">اختار الحجم</h2>
                        {/* Four sizes in a 3-column grid leaves XL stranded on its
                            own row, so fall back to 2 columns when 3 won't divide. */}
                        <div
                            className={cx(
                                'grid gap-3',
                                item.sizes.length % 3 === 0 || item.sizes.length % 2 !== 0
                                    ? 'grid-cols-3'
                                    : 'grid-cols-2'
                            )}
                        >
                            {item.sizes.map((sizeObj) => {
                                const isSelected = selectedSize?.name === sizeObj.name;
                                return (
                                    <button
                                        key={sizeObj.name}
                                        type="button"
                                        onClick={() => setSelectedSize(sizeObj)}
                                        className={cx(
                                            'relative rounded-xl border-[1.5px] p-3 text-center transition duration-200 active:scale-95',
                                            isSelected
                                                ? 'border-primary bg-primary/15 shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-primary)_12%,transparent),0_8px_20px_color-mix(in_srgb,var(--color-primary)_25%,transparent)]'
                                                : 'border-border bg-surface hover:-translate-y-0.5 hover:border-primary/50'
                                        )}
                                    >
                                        <p
                                            className={cx(
                                                'text-sm font-bold',
                                                isSelected ? 'text-primary' : 'text-text'
                                            )}
                                        >
                                            {sizeObj.name}
                                        </p>
                                        <p
                                            className={cx(
                                                'text-xs',
                                                isSelected ? 'text-primary' : 'text-muted'
                                            )}
                                        >
                                            {sizeObj.price} ج.م
                                        </p>
                                        <ServesText serves={servesFor(item, sizeObj.name)} active={isSelected} />
                                        {isSelected && (
                                            <span className="absolute -top-2 start-1/2 grid size-5 -translate-x-1/2 place-items-center rounded-full bg-primary shadow-md-soft animate-stamp">
                                                <Icon name="checkmark" size={12} className="text-white" />
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </section>
                )}

                {builder && (
                    <section className="mb-6" data-testid="topping-builder">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-bold text-text">{builder.title} 😋</h2>
                            {toppingsPrice > 0 && (
                                <span key={toppingsPrice} className="text-sm font-bold text-accent animate-pop">
                                    +{toppingsPrice} ج.م
                                </span>
                            )}
                        </div>
                        {/* Clipped at the sides only: toppings fall in from above it. */}
                        <div className="overflow-x-clip rounded-3xl border border-border bg-[radial-gradient(circle_at_50%_40%,color-mix(in_srgb,var(--color-primary)_18%,transparent),transparent_70%)] p-4">
                            <PizzaBoard className="pointer-events-none z-10 mx-auto mb-6 w-full max-w-60">
                                <PizzaBuilder
                                    base={builder.base}
                                    toppings={selectedToppings}
                                    scale={pieScale}
                                    rain
                                    className="size-full"
                                />
                            </PizzaBoard>
                            <p className="mb-3 text-center text-xs text-muted">
                                {selectedToppings.length
                                    ? `عليها: ${selectedToppings.map((t) => toppingById(t)?.label).join('، ')}`
                                    : 'دوس على أي إضافة وشوفها وهي بتنزل عليها'}
                            </p>
                            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                                {builder.toppings.map((topping) => {
                                    const isSelected = selectedToppings.includes(topping.id);
                                    return (
                                        <button
                                            key={topping.id}
                                            type="button"
                                            aria-pressed={isSelected}
                                            onClick={() => toggleTopping(topping.id)}
                                            className={cx(
                                                'relative rounded-xl border-[1.5px] px-1 py-2 text-center transition',
                                                isSelected
                                                    ? 'border-accent bg-accent/10'
                                                    : 'border-border bg-surface hover:border-accent/50'
                                            )}
                                        >
                                            <span className={cx('mb-0.5 block text-xl', isSelected && 'animate-pop')}>
                                                {topping.emoji}
                                            </span>
                                            <span
                                                className={cx(
                                                    'block truncate text-[11px] font-semibold',
                                                    isSelected ? 'text-accent' : 'text-text'
                                                )}
                                            >
                                                {topping.label}
                                            </span>
                                            <span className={cx('block text-[10px]', isSelected ? 'text-accent' : 'text-muted')}>
                                                +{toppingPrice(topping, toppingSize)} ج.م
                                            </span>
                                            {isSelected && (
                                                <span className="absolute -top-1.5 start-1/2 grid size-4 -translate-x-1/2 place-items-center rounded-full bg-accent animate-stamp">
                                                    <Icon name="checkmark" size={10} className="text-white" />
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                )}

                {!builder && item.extras?.length > 0 && (
                    <section className="mb-6">
                        <h2 className="mb-3 text-base font-bold text-text">إضافات</h2>
                        <div className="flex flex-wrap gap-2">
                            {item.extras.map((extra) => {
                                const isSelected = selectedExtras.includes(extra);
                                return (
                                    <button
                                        key={extra}
                                        type="button"
                                        onClick={() => toggleExtra(extra)}
                                        className={cx(
                                            'flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs transition',
                                            isSelected
                                                ? 'border-accent bg-accent/10 font-semibold text-accent'
                                                : 'border-border bg-surface text-muted hover:border-accent/50'
                                        )}
                                    >
                                        <Icon
                                            name={isSelected ? 'checkmark-circle' : 'add-circle-outline'}
                                            size={16}
                                        />
                                        {extra}
                                    </button>
                                );
                            })}
                        </div>
                    </section>
                )}

                <section className="mb-6">
                    <div className="mb-3 flex items-center justify-between">
                        <h2 className="text-base font-bold text-text">كمّل وجبتك 🎯</h2>
                        {comboTotal > 0 && (
                            <span className="text-sm font-bold text-accent">+{comboTotal} ج.م</span>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {COMBO_OPTIONS.map((combo) => {
                            const isSelected = selectedCombos.includes(combo.id);
                            return (
                                <button
                                    key={combo.id}
                                    type="button"
                                    onClick={() => toggleCombo(combo.id)}
                                    className={cx(
                                        'relative rounded-xl border-[1.5px] p-3 text-center transition',
                                        isSelected
                                            ? 'border-primary bg-primary/10'
                                            : 'border-border bg-surface hover:border-primary/50'
                                    )}
                                >
                                    <span className="mb-1 block text-2xl">{combo.emoji}</span>
                                    <span
                                        className={cx(
                                            'block truncate text-xs font-semibold',
                                            isSelected ? 'text-primary' : 'text-text'
                                        )}
                                    >
                                        {combo.label}
                                    </span>
                                    <span
                                        className={cx(
                                            'block text-[10px]',
                                            isSelected ? 'text-primary' : 'text-muted'
                                        )}
                                    >
                                        +{combo.price} ج.م
                                    </span>
                                    {isSelected && (
                                        <span className="absolute -top-1.5 start-1/2 grid size-4 -translate-x-1/2 place-items-center rounded-full bg-primary">
                                            <Icon name="checkmark" size={10} className="text-white" />
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </section>

                <section className="mb-6">
                    <h2 className="mb-3 text-base font-bold text-text">الكمية</h2>
                    <div className="flex w-fit items-center gap-5 rounded-xl bg-surface px-4 py-2.5">
                        <button
                            type="button"
                            aria-label="قلّل الكمية"
                            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                            className="grid size-9 place-items-center rounded-full bg-surface-light text-text transition hover:bg-border"
                        >
                            <Icon name="remove" size={20} />
                        </button>
                        <span key={quantity} className="min-w-8 text-center text-xl font-bold text-text animate-pop">
                            {quantity}
                        </span>
                        <button
                            type="button"
                            aria-label="زوّد الكمية"
                            onClick={() => setQuantity((q) => q + 1)}
                            className="grid size-9 place-items-center rounded-full bg-primary text-white transition hover:bg-primary-dark"
                        >
                            <Icon name="add" size={20} />
                        </button>
                    </div>
                </section>

                <section className="mb-6">
                    <div className="mb-3 flex items-center justify-between">
                        <h2 className="text-base font-bold text-text">آراء العملاء</h2>
                        <button
                            type="button"
                            onClick={() => setShowReviewForm((v) => !v)}
                            className="flex items-center gap-1.5 rounded-lg border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary/10"
                        >
                            <Icon name="star-outline" size={14} />
                            ضيف تقييم
                        </button>
                    </div>

                    {showReviewForm && (
                        <div className="mb-4 rounded-xl border border-border bg-surface p-4">
                            <div className="mb-3 flex flex-row-reverse justify-center gap-1">
                                {[1, 2, 3, 4, 5].map((star) => (
                                    <button
                                        key={star}
                                        type="button"
                                        aria-label={`${star} نجوم`}
                                        onClick={() => setReviewRating(star)}
                                    >
                                        <Icon
                                            name={star <= reviewRating ? 'star' : 'star-outline'}
                                            size={28}
                                            className="text-star"
                                        />
                                    </button>
                                ))}
                            </div>
                            <textarea
                                className="az-input mb-3 min-h-24 resize-y"
                                placeholder="اكتب رأيك هنا..."
                                value={reviewComment}
                                onChange={(e) => setReviewComment(e.target.value)}
                            />
                            <Button
                                title={submittingReview ? 'بنبعت...' : 'ابعت التقييم'}
                                onClick={handleSubmitReview}
                                loading={submittingReview}
                            />
                        </div>
                    )}

                    {reviews.length > 0 ? (
                        reviews.map((review, index) => (
                            <ReviewItem key={review.id ?? index} review={review} />
                        ))
                    ) : (
                        <p className="py-4 text-center text-sm text-muted">
                            مفيش تقييمات لسه. خليك أول واحد يقيّم!
                        </p>
                    )}
                </section>
            </div>

            <div className="az-glass fixed inset-x-0 bottom-tabbar z-40 border-t border-ink/5">
                <div className="app-width flex items-center gap-4 px-6 py-4">
                    {/* Before a size is picked there is no total to show, so say
                        what is missing instead of printing a placeholder dash. */}
                    <div className="shrink-0">
                        {currentPrice ? (
                            <>
                                <p className="text-[10px] text-muted">المجموع</p>
                                <p className="text-gradient-warm text-lg font-extrabold">
                                    {egp(currentPrice * quantity + comboTotal)}
                                </p>
                            </>
                        ) : (
                            <p className="max-w-20 text-[11px] leading-tight font-semibold text-muted">
                                اختار الحجم الأول
                            </p>
                        )}
                    </div>
                    <div className="flex-1">
                        {builder ? (
                            <SlideToCart
                                title="ضيف للسلة"
                                doneTitle="اتضاف ✅"
                                done={isAdded}
                                disabled={needsSize && !selectedSize}
                                onComplete={handleAddToCart}
                            />
                        ) : (
                            <Button
                                title={isAdded ? 'اتضاف ✅' : 'ضيف للسلة'}
                                onClick={handleAddToCart}
                                variant={isAdded ? 'secondary' : 'primary'}
                                size="large"
                                disabled={needsSize && !selectedSize}
                                className={!isAdded && !(needsSize && !selectedSize) ? 'animate-breathe' : undefined}
                                icon={
                                    <Icon
                                        name={isAdded ? 'checkmark-circle' : 'cart-outline'}
                                        size={20}
                                    />
                                }
                            />
                        )}
                    </div>
                </div>
            </div>

            {boxing && (
                <PizzaBoxScene base={builder?.base} toppings={boxing} onDone={() => setBoxing(null)} />
            )}
        </main>
    );
}

/** How many people a size feeds, in words under its price. */
function ServesText({ serves, active }) {
    if (!serves) return null;
    return (
        <p
            data-testid="size-serves"
            className={cx('mt-1 text-[11px] font-semibold leading-tight', active ? 'text-primary' : 'text-text-secondary')}
        >
            {serves.text}
        </p>
    );
}
