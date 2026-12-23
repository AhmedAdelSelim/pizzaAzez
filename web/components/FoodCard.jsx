'use client';

import { useRouter } from 'next/navigation';
import Icon from './Icon';
import { useFavorites } from '@/hooks/useFavorites';
import { flyToCart } from '@/lib/flyToCart';
import { foodImage } from '@/lib/imageUrl';
import { cx, egp, itemEmoji } from '@/lib/utils';

export default function FoodCard({ item, onAddToCart }) {
    const router = useRouter();
    const { isFavorite, toggleFavorite } = useFavorites();
    const favorite = isFavorite(item.id);

    const unavailable = item.is_available === false;

    return (
        <article
            onClick={() => router.push(`/item/${item.id}`)}
            className="az-gradient-border group flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl shadow-md-soft transition duration-300 hover:-translate-y-1 hover:shadow-[0_14px_30px_color-mix(in_srgb,var(--color-primary)_22%,transparent)] active:scale-[0.98]"
        >
            <div className="relative h-36 shrink-0 overflow-hidden">
                {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={foodImage(item.image, { width: 220, ratio: '4:3' })}
                        alt={item.name}
                        className="size-full object-cover transition duration-500 group-hover:scale-110"
                        loading="lazy"
                    />
                ) : (
                    <div className="grid size-full place-items-center bg-[radial-gradient(circle_at_50%_40%,var(--color-surface-light),var(--color-surface))] text-5xl">
                        <span className="drop-shadow-[0_8px_14px_rgba(0,0,0,0.4)] transition duration-500 group-hover:scale-110 group-hover:-rotate-6">
                            {itemEmoji(item)}
                        </span>
                    </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-surface to-transparent" />

                {(item.is_special || item.isSpecial) && (
                    <span className="absolute start-2 top-2 rounded-full bg-gradient-to-l from-secondary to-primary px-2.5 py-0.5 text-[10px] font-bold text-white shadow-[0_4px_12px_color-mix(in_srgb,var(--color-primary)_50%,transparent)]">
                        🔥 عرض
                    </span>
                )}

                <button
                    type="button"
                    aria-label={favorite ? 'شيل من المفضلة' : 'ضيف للمفضلة'}
                    onClick={(e) => {
                        e.stopPropagation();
                        e.currentTarget.classList.remove('animate-pop');
                        void e.currentTarget.offsetWidth;
                        e.currentTarget.classList.add('animate-pop');
                        toggleFavorite(item);
                    }}
                    className="absolute end-2 top-2 grid size-8 place-items-center rounded-full border border-white/15 bg-black/30 backdrop-blur-md transition hover:bg-black/50"
                >
                    <Icon
                        name={favorite ? 'heart' : 'heart-outline'}
                        size={18}
                        color={favorite ? '#FF4757' : '#FFFFFF'}
                    />
                </button>

                {unavailable && (
                    <div className="absolute inset-0 grid place-items-center bg-black/60 text-sm font-bold text-white">
                        مش متاح دلوقتي
                    </div>
                )}
            </div>

            <div className="flex flex-1 flex-col p-3">
                <h3 className="mb-1.5 truncate text-sm font-bold text-text">{item.name}</h3>
                <div className="mb-2.5 flex items-center gap-1">
                    <Icon name="star" size={11} className="text-star" />
                    <span className="text-[10px] font-semibold text-star">{item.rating ?? 0}</span>
                    <span className="text-[10px] text-muted">
                        ({Array.isArray(item.reviews) ? item.reviews.length : item.reviews || 0})
                    </span>
                </div>

                <div className="mt-auto flex items-center justify-between">
                    <span className="text-gradient-warm text-base font-extrabold">
                        {item.sizes?.length ? `من ${item.price} ج.م` : egp(item.price)}
                    </span>
                    <button
                        type="button"
                        aria-label="ضيف للسلة"
                        disabled={unavailable}
                        onClick={(e) => {
                            e.stopPropagation();
                            e.currentTarget.classList.remove('animate-pop');
                            void e.currentTarget.offsetWidth;
                            e.currentTarget.classList.add('animate-pop');
                            // Sized items open the item page instead; only fly
                            // when this tap really puts something in the cart.
                            if (!item.sizes?.length) {
                                const photo = e.currentTarget.closest('article')?.querySelector('img');
                                flyToCart(photo || e.currentTarget, {
                                    image: photo?.currentSrc,
                                    emoji: itemEmoji(item),
                                });
                            }
                            onAddToCart?.(item);
                        }}
                        className={cx(
                            'grid size-8.5 place-items-center rounded-full bg-gradient-to-br from-primary-light to-primary-dark text-white glow-primary transition',
                            unavailable ? 'cursor-not-allowed opacity-40' : 'hover:rotate-90 hover:scale-110'
                        )}
                    >
                        <Icon name="add" size={20} />
                    </button>
                </div>
            </div>
        </article>
    );
}
