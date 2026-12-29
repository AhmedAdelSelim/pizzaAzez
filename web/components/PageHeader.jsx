'use client';

import { useRouter } from 'next/navigation';
import Icon from './Icon';
import { useAdmin } from '@/context/AdminContext';
import { cx } from '@/lib/utils';

/**
 * Sticky screen header with the RTL back affordance the native stack provided.
 *
 * In the admin area it also opens the side menu on phones, and drops the back
 * button on screens the menu itself leads to.
 */
export default function PageHeader({ title, back = true, backHref, action, className }) {
    const router = useRouter();
    const admin = useAdmin();
    const showBack = back && !(admin && backHref === '/admin');

    const goBack = () => {
        if (backHref) router.push(backHref);
        else router.back();
    };

    return (
        <header
            className={cx(
                'sticky top-0 z-30 flex items-center gap-4 border-b border-ink/5 bg-background/70 px-5 py-4 backdrop-blur-xl backdrop-saturate-150',
                className
            )}
        >
            {admin && (
                <button
                    type="button"
                    onClick={admin.openMenu}
                    aria-label="افتح القائمة"
                    className="grid size-10 shrink-0 place-items-center rounded-full border border-ink/10 bg-surface/80 text-text transition hover:border-primary/50 hover:text-primary active:scale-90 lg:hidden"
                >
                    <Icon name="menu-outline" size={22} />
                </button>
            )}
            {showBack && (
                <button
                    type="button"
                    onClick={goBack}
                    aria-label="رجوع"
                    className="grid size-10 shrink-0 place-items-center rounded-full border border-ink/10 bg-surface/80 text-text transition hover:border-primary/50 hover:text-primary active:scale-90"
                >
                    <Icon name="arrow-forward" size={22} />
                </button>
            )}
            <h1 className="flex flex-1 items-center gap-2 truncate text-xl font-extrabold text-text">
                <span aria-hidden className="h-5 w-1 shrink-0 rounded-full bg-gradient-to-b from-secondary to-primary" />
                <span className="truncate">{title}</span>
            </h1>
            {action}
        </header>
    );
}
