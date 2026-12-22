'use client';

import { cx } from '@/lib/utils';

export default function CategoryCard({ category, onClick, isSelected }) {
    return (
        <button
            type="button"
            onClick={() => onClick?.(category)}
            className="group flex w-20 shrink-0 flex-col items-center active:scale-90 transition-transform"
        >
            <span
                className={cx(
                    'relative mb-2 grid size-16 place-items-center rounded-full border-2 text-3xl shadow-md-soft transition duration-300',
                    isSelected
                        ? 'border-primary bg-surface-light glow-primary'
                        : 'border-white/5 bg-[radial-gradient(circle_at_30%_25%,#3a4170,#232946_70%)] group-hover:-translate-y-1 group-hover:border-primary/60 group-hover:shadow-[0_10px_22px_rgba(232,93,44,0.3)]'
                )}
            >
                <span className="transition duration-300 group-hover:scale-115 group-hover:-rotate-8">
                    {category.icon}
                </span>
            </span>
            <span
                className={cx(
                    'w-full truncate text-center text-[10px]',
                    isSelected ? 'font-bold text-primary' : 'font-medium text-muted'
                )}
            >
                {category.name}
            </span>
            {isSelected && <span className="mt-1 size-1.5 rounded-full bg-primary" />}
        </button>
    );
}
