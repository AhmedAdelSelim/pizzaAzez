'use client';

import { useId } from 'react';
import { cx } from '@/lib/utils';

/**
 * The round wooden serving board a pizza sits on, handle to the lower right.
 * Fills its (relative) parent and is purely decorative; children go on top.
 */
export default function PizzaBoard({ children, className }) {
    const uid = `bd${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    return (
        <div className={cx('relative aspect-square', className)}>
            <svg viewBox="-108 -108 216 216" aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <defs>
                    <linearGradient id={`${uid}-wood`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#8a5733" />
                        <stop offset="50%" stopColor="#6d4124" />
                        <stop offset="100%" stopColor="#4d2b16" />
                    </linearGradient>
                    <clipPath id={`${uid}-clip`}>
                        <circle r="108" />
                    </clipPath>
                </defs>
                <ellipse cy="12" rx="106" ry="106" fill="rgba(0,0,0,0.28)" />
                <g transform="rotate(45)">
                    <path d="M98 -20 C112 -13 122 -12 140 -13 A13 13 0 0 1 140 13 C122 12 112 13 98 20Z" fill="#5a331b" />
                    <circle cx="139" r="4.5" fill="#24130a" />
                </g>
                <circle r="108" fill={`url(#${uid}-wood)`} />
                <g clipPath={`url(#${uid}-clip)`} fill="none" stroke="#3b200f" strokeWidth="1.2" opacity="0.4">
                    {[-84, -56, -28, 0, 28, 56, 84].map((y, i) => (
                        <path key={y} d={`M-110 ${y} q55 ${i % 2 ? 9 : -8} 110 0 t110 0`} />
                    ))}
                </g>
                <circle r="106" fill="none" stroke="#b57b4c" strokeWidth="1.5" opacity="0.5" />
            </svg>
            <div className="absolute inset-[5%]">{children}</div>
        </div>
    );
}
