'use client';

import { useId, useMemo } from 'react';
import { toppingById } from '@/lib/toppings';

/**
 * A top-down pizza or feteer drawn in SVG, with every selected topping
 * scattered on it. A newly added topping drops onto the pie piece by piece;
 * the layout of each topping is seeded by its id, so pieces never jump around
 * when something else is added or removed.
 */

const COUNT = { cheese: 9, cheddar: 8, corn: 18, lotus: 14, nuts: 12, nutella: 4, honey: 4 };
const DRIZZLE = new Set(['nutella', 'honey']);

function seeded(seedText) {
    let h = 1779033703 ^ seedText.length;
    for (let i = 0; i < seedText.length; i++) {
        h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    return () => {
        h = Math.imul(h ^ (h >>> 16), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        h ^= h >>> 16;
        return (h >>> 0) / 4294967296;
    };
}

function layout(shape, radius) {
    const rand = seeded(shape);
    const count = COUNT[shape] || 7;
    if (DRIZZLE.has(shape)) {
        return Array.from({ length: count }, (_, i) => ({
            x: (rand() - 0.5) * 16,
            y: -48 + (i * 96) / (count - 1),
            rotate: -18 + (rand() - 0.5) * 10,
        }));
    }
    return Array.from({ length: count }, () => {
        const r = Math.max(10, radius * Math.sqrt(rand()));
        const a = rand() * Math.PI * 2;
        return { x: Math.cos(a) * r, y: Math.sin(a) * r, rotate: rand() * 360 };
    });
}

function Piece({ shape, index }) {
    switch (shape) {
        case 'cheese':
            return <ellipse rx="12" ry="7.5" fill="#fff4c8" stroke="#f0d47e" strokeWidth="1" />;
        case 'cheddar':
            return <ellipse rx="9" ry="6" fill="#f39a2e" stroke="#d97b14" strokeWidth="0.8" />;
        case 'pepperoni':
            return (
                <g>
                    <circle r="10" fill="#b8312a" stroke="#8c1f19" strokeWidth="1.5" />
                    <circle cx="-3" cy="-2" r="1.4" fill="#7a1612" />
                    <circle cx="3" cy="1" r="1.2" fill="#7a1612" />
                    <circle cx="-1" cy="4" r="1.1" fill="#7a1612" />
                </g>
            );
        case 'sausage':
            return (
                <g>
                    <rect x="-8" y="-4.5" width="16" height="9" rx="4.5" fill="#8b4a2b" />
                    <path d="M-4 -2 L-2 2 M1 -2 L3 2" stroke="#5e2d17" strokeWidth="1" />
                </g>
            );
        case 'mushroom':
            return (
                <g>
                    <rect x="-2.6" y="-1" width="5.2" height="7" rx="1.5" fill="#efdcbf" />
                    <path d="M-9 1 A9 8 0 0 1 9 1 Z" fill="#c9a27e" stroke="#a37c58" strokeWidth="0.8" />
                </g>
            );
        case 'olive':
            return (
                <g>
                    <circle r="5.5" fill="#1f1f1f" />
                    <circle r="2.2" fill="#7a3324" />
                </g>
            );
        case 'pepper':
            return (
                <path
                    d="M-9 3 Q0 -8 9 3"
                    fill="none"
                    stroke={index % 2 ? '#e0452b' : '#2e9e4f'}
                    strokeWidth="3.6"
                    strokeLinecap="round"
                />
            );
        case 'tomato':
            return (
                <g>
                    <circle r="8.5" fill="#e2412f" />
                    <circle r="5.5" fill="#f37b5f" />
                    <circle cx="-2" cy="-1" r="1" fill="#ffe2a8" />
                    <circle cx="2" cy="1.5" r="1" fill="#ffe2a8" />
                </g>
            );
        case 'onion':
            return (
                <path d="M-9 3 A9 9 0 0 1 9 3" fill="none" stroke="#c58ad1" strokeWidth="2.2" strokeLinecap="round" />
            );
        case 'corn':
            return <circle r="2.8" fill="#ffd23f" stroke="#e0a800" strokeWidth="0.6" />;
        case 'jalapeno':
            return (
                <g>
                    <circle r="5.5" fill="#bfe3a0" stroke="#3a8a2e" strokeWidth="2.4" />
                    <circle cx="-1.2" cy="0" r="0.9" fill="#f7f1d0" />
                    <circle cx="1.4" cy="0.6" r="0.9" fill="#f7f1d0" />
                </g>
            );
        case 'nutella':
            return (
                <path
                    d="M-44 0 q5.5 -7 11 0 t11 0 t11 0 t11 0 t11 0 t11 0 t11 0 t11 0"
                    fill="none"
                    stroke="#4a2716"
                    strokeWidth="5"
                    strokeLinecap="round"
                />
            );
        case 'honey':
            return (
                <path
                    d="M-44 0 q5.5 6 11 0 t11 0 t11 0 t11 0 t11 0 t11 0 t11 0 t11 0"
                    fill="none"
                    stroke="#f2b632"
                    strokeOpacity="0.9"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                />
            );
        case 'lotus':
            return <rect x="-3.2" y="-3.2" width="6.4" height="6.4" rx="1" fill="#b9763c" stroke="#8e5424" strokeWidth="0.6" />;
        case 'nuts':
            return <ellipse rx="4.2" ry="2.8" fill="#d9a86c" stroke="#a8743a" strokeWidth="0.7" />;
        case 'cream':
            return (
                <g>
                    <circle cx="1" cy="1.5" r="6.5" fill="rgba(0,0,0,0.12)" />
                    <circle r="6.5" fill="#fffaf0" />
                </g>
            );
        case 'banana':
            return (
                <g>
                    <circle r="6.5" fill="#fbeaa0" stroke="#e6c75a" strokeWidth="1" />
                    <circle r="1.6" fill="#d8b44a" />
                </g>
            );
        default:
            return null;
    }
}

function PizzaBase({ uid }) {
    return (
        <g>
            <circle r="100" fill={`url(#${uid}-crust)`} />
            <circle r="87" fill="#c4372a" />
            <circle r="82" fill="#f7d57a" />
            {[
                [-40, -22, 7], [28, -46, 5], [50, 18, 6], [-18, 44, 5], [8, 4, 4], [-56, 20, 4], [36, 52, 4],
            ].map(([cx, cy, r]) => (
                <circle key={`${cx}${cy}`} cx={cx} cy={cy} r={r} fill="#e9b552" opacity="0.7" />
            ))}
        </g>
    );
}

function FeteerBase({ sweet, uid }) {
    return (
        <g>
            <circle r="100" fill={`url(#${uid}-feteer)`} />
            {[86, 70, 52, 34].map((r) => (
                <circle key={r} r={r} fill="none" stroke="rgba(150,90,30,0.3)" strokeWidth="2" />
            ))}
            <g clipPath={`url(#${uid}-clip)`} stroke="rgba(110,62,18,0.45)" strokeWidth="2.2">
                {[-50, 0, 50].map((p) => (
                    <g key={p}>
                        <line x1={p} y1="-100" x2={p} y2="100" />
                        <line x1="-100" y1={p} x2="100" y2={p} />
                    </g>
                ))}
            </g>
            {sweet &&
                layout('sugar', 88).map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r="1.6" fill="#fff" opacity="0.85" />
                ))}
        </g>
    );
}

export default function PizzaBuilder({ base = 'pizza', toppings = [], scale = 1, className = '', animate = true }) {
    const uid = `pb${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    const radius = base === 'pizza' ? 70 : 74;
    const layers = useMemo(
        () =>
            toppings
                .map(toppingById)
                .filter(Boolean)
                .map((t) => ({ ...t, pieces: layout(t.shape, radius) })),
        [toppings, radius]
    );
    const label = layers.length ? `${base === 'pizza' ? 'بيتزا' : 'فطيرة'} عليها ${layers.map((t) => t.label).join('، ')}` : undefined;

    return (
        <svg
            viewBox="-108 -108 216 216"
            role="img"
            aria-label={label}
            aria-hidden={label ? undefined : true}
            className={className}
            style={{ transform: `scale(${scale})`, transition: 'transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
        >
            <defs>
                <radialGradient id={`${uid}-crust`}>
                    <stop offset="80%" stopColor="#d98d3f" />
                    <stop offset="100%" stopColor="#b4672a" />
                </radialGradient>
                <radialGradient id={`${uid}-feteer`}>
                    <stop offset="0%" stopColor="#f6d27a" />
                    <stop offset="85%" stopColor="#e2a548" />
                    <stop offset="100%" stopColor="#bf7a2e" />
                </radialGradient>
                <clipPath id={`${uid}-clip`}>
                    <circle r="96" />
                </clipPath>
                <filter id={`${uid}-shadow`} x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="1.5" stdDeviation="1.2" floodOpacity="0.35" />
                </filter>
            </defs>

            <circle r="102" cy="6" fill="rgba(0,0,0,0.35)" />
            {base === 'pizza' ? <PizzaBase uid={uid} /> : <FeteerBase sweet={base === 'sweet'} uid={uid} />}

            <g filter={`url(#${uid}-shadow)`}>
                {layers.map((t) => (
                    <g key={t.id} data-topping={t.id}>
                        {t.pieces.map((p, i) => (
                            <g key={i} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.rotate.toFixed(0)})`}>
                                <g
                                    className={animate ? 'pz-drop' : undefined}
                                    style={animate ? { animationDelay: `${i * 45}ms` } : undefined}
                                >
                                    <Piece shape={t.shape} index={i} />
                                </g>
                            </g>
                        ))}
                    </g>
                ))}
            </g>
        </svg>
    );
}
