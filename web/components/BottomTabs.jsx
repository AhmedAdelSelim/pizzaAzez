'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from './Icon';
import { useCart } from '@/context/CartContext';
import { cx } from '@/lib/utils';

const TABS = [
    { href: '/', label: 'الرئيسية', icon: 'home' },
    { href: '/menu', label: 'القائمة', icon: 'restaurant' },
    { href: '/cart', label: 'السلة', icon: 'cart' },
    { href: '/profile', label: 'حسابي', icon: 'person' },
];

export const TAB_ROUTES = TABS.map((t) => t.href);

export default function BottomTabs() {
    const pathname = usePathname();
    const { getItemCount } = useCart();
    const cartCount = getItemCount();

    return (
        <nav className="az-glass safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-white/5 shadow-[0_-10px_30px_rgba(0,0,0,0.35)]">
            <div className="app-width flex h-tabbar items-stretch">
                {TABS.map((tab) => {
                    const active = pathname === tab.href;
                    return (
                        <Link
                            key={tab.href}
                            href={tab.href}
                            aria-current={active ? 'page' : undefined}
                            className={cx(
                                'relative flex flex-1 flex-col items-center justify-center gap-1 transition active:scale-90',
                                active ? 'text-primary' : 'text-muted hover:text-text'
                            )}
                        >
                            {/* Light bar along the top edge of the active tab. */}
                            <span
                                aria-hidden
                                className={cx(
                                    'absolute top-0 h-[3px] rounded-b-full bg-gradient-to-l from-secondary to-primary transition-all duration-300',
                                    active ? 'w-10 opacity-100 shadow-[0_2px_12px_color-mix(in_srgb,var(--color-primary)_90%,transparent)]' : 'w-0 opacity-0'
                                )}
                            />
                            <span
                                data-cart-target={tab.href === '/cart' ? '' : undefined}
                                className={cx(
                                    'relative grid h-8 w-14 place-items-center rounded-full transition-all duration-300',
                                    active && 'bg-primary/15 -translate-y-0.5'
                                )}
                            >
                                <Icon name={active ? tab.icon : `${tab.icon}-outline`} size={24} />
                                {tab.href === '/cart' && cartCount > 0 && (
                                    <span
                                        key={cartCount}
                                        className="absolute end-1.5 -top-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-white ring-2 ring-surface glow-primary animate-stamp"
                                    >
                                        {cartCount > 9 ? '9+' : cartCount}
                                    </span>
                                )}
                            </span>
                            <span className={cx('text-[11px]', active ? 'font-bold' : 'font-medium')}>{tab.label}</span>
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}
