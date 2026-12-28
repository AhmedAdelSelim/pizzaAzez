'use client';

import { useId, useMemo } from 'react';
import { toppingById, useToppings } from '@/lib/toppings';

/**
 * A top-down pizza or feteer drawn in SVG, with every selected topping
 * scattered on it like the real thing: shaded slices, crumbles, rings and
 * drizzles, each piece slightly different in size, shape and angle. A newly
 * added topping drops onto the pie piece by piece. Every layout is seeded by
 * the topping's id, so pieces never jump when something else changes.
 */

// count: pieces on the pie · gap: min distance between pieces of one topping
// · size: [min, max] scale of a piece.
const SPEC = {
    cheese: { count: 10, gap: 20, size: [0.85, 1.2] },
    cheddar: { count: 9, gap: 18, size: [0.8, 1.15] },
    pepperoni: { count: 9, gap: 22, size: [0.92, 1.08] },
    sausage: { count: 15, gap: 12, size: [0.7, 1.15] },
    mushroom: { count: 8, gap: 20, size: [0.85, 1.1] },
    olive: { count: 11, gap: 14, size: [0.9, 1.1] },
    pepper: { count: 10, gap: 15, size: [0.85, 1.15] },
    tomato: { count: 7, gap: 22, size: [0.9, 1.1] },
    onion: { count: 9, gap: 15, size: [0.8, 1.15] },
    corn: { count: 24, gap: 7, size: [0.85, 1.15] },
    jalapeno: { count: 10, gap: 14, size: [0.85, 1.1] },
    lotus: { count: 16, gap: 10, size: [0.7, 1.25] },
    nuts: { count: 16, gap: 9, size: [0.7, 1.2] },
    cream: { count: 6, gap: 26, size: [0.85, 1.15] },
    banana: { count: 8, gap: 18, size: [0.9, 1.08] },
    nutella: { count: 5 },
    honey: { count: 4 },
};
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

/** A smooth, irregular closed outline around (0,0): melted cheese, crumbs, crust. */
function blob(rand, r, points = 9, wobble = 0.22) {
    const pts = Array.from({ length: points }, (_, i) => {
        const a = (i / points) * Math.PI * 2;
        const rr = r * (1 - wobble / 2 + rand() * wobble);
        return [Math.cos(a) * rr, Math.sin(a) * rr];
    });
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const start = mid(pts[points - 1], pts[0]);
    let d = `M${start[0].toFixed(1)} ${start[1].toFixed(1)}`;
    pts.forEach((p, i) => {
        const m = mid(p, pts[(i + 1) % points]);
        d += ` Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
    });
    return `${d}Z`;
}

/** Spread pieces evenly but naturally: random spots, never piled on each other. */
function layout(shape, radius) {
    const rand = seeded(shape);
    const spec = SPEC[shape] || { count: 7, gap: 16, size: [0.9, 1.1] };
    if (DRIZZLE.has(shape)) {
        const n = spec.count;
        return Array.from({ length: n }, (_, i) => {
            const y = -radius * 0.78 + (i * radius * 1.56) / (n - 1) + (rand() - 0.5) * 6;
            return {
                x: (rand() - 0.5) * 10,
                y,
                rotate: -20 + (rand() - 0.5) * 12,
                half: Math.sqrt(Math.max(radius * radius - y * y, 200)) * (0.85 + rand() * 0.1),
                seed: i,
            };
        });
    }
    const placed = [];
    for (let i = 0; i < spec.count; i++) {
        let best = null;
        for (let tries = 0; tries < 30; tries++) {
            const r = radius * Math.sqrt(rand());
            const a = rand() * Math.PI * 2;
            const cand = { x: Math.cos(a) * r, y: Math.sin(a) * r };
            const near = placed.reduce((m, p) => Math.min(m, Math.hypot(p.x - cand.x, p.y - cand.y)), Infinity);
            if (!best || near > best.near) best = { ...cand, near };
            if (near >= spec.gap) break;
        }
        placed.push({
            x: best.x,
            y: best.y,
            rotate: rand() * 360,
            scale: spec.size[0] + rand() * (spec.size[1] - spec.size[0]),
            seed: i,
        });
    }
    return placed;
}

function Piece({ shape, seed, uid, half }) {
    const rand = seeded(`${shape}-${seed}`);
    const g = (name) => `url(#${uid}-${name})`;
    switch (shape) {
        case 'cheese':
            return (
                <g>
                    <path d={blob(rand, 13, 10, 0.35)} fill={g('mozz')} />
                    <ellipse cx={-3 + rand() * 6} cy={-2 + rand() * 4} rx="3" ry="2" fill="#d9a24a" opacity="0.45" />
                    <ellipse cx="-4" cy="-4" rx="4" ry="2" fill="#fff" opacity="0.35" />
                </g>
            );
        case 'cheddar':
            return (
                <g>
                    <path d={blob(rand, 10, 9, 0.35)} fill={g('cheddar')} />
                    <ellipse cx="-3" cy="-3" rx="3" ry="1.6" fill="#ffe1a8" opacity="0.5" />
                </g>
            );
        case 'pepperoni':
            return (
                <g>
                    <circle r="11" fill={g('pepperoni')} />
                    {/* the rim curls up and chars in the oven */}
                    <circle r="10.2" fill="none" stroke="#5e130d" strokeWidth="1.6" opacity="0.8" />
                    {Array.from({ length: 6 }, (_, i) => (
                        <circle
                            key={i}
                            cx={(rand() - 0.5) * 13}
                            cy={(rand() - 0.5) * 13}
                            r={0.7 + rand() * 0.9}
                            fill="#f0a08a"
                            opacity="0.7"
                        />
                    ))}
                    <ellipse cx="-3.5" cy="-4" rx="4" ry="2" fill="#fff" opacity="0.28" transform="rotate(-30)" />
                </g>
            );
        case 'sausage':
            return (
                <g>
                    <path d={blob(rand, 6.8, 7, 0.5)} fill={g('sausage')} />
                    <circle cx={(rand() - 0.5) * 4} cy={(rand() - 0.5) * 4} r="1" fill="#4a230f" opacity="0.7" />
                    <circle cx="-1.6" cy="-1.8" r="1.2" fill="#c98a5f" opacity="0.6" />
                </g>
            );
        case 'mushroom':
            return (
                <g>
                    <path
                        d="M-11 1 C-11 -9 11 -9 11 1 C8 2.4 5 2.4 3.4 2.2 L4 8.5 C4 11 -4 11 -4 8.5 L-3.4 2.2 C-5 2.4 -8 2.4 -11 1Z"
                        fill={g('mushroom')}
                        stroke="#8a6440"
                        strokeWidth="1.1"
                    />
                    <path d="M-8 0 Q-4 -3 0 -1 M0 -1 Q4 -3 8 0 M-6 1 Q0 -4 6 1" fill="none" stroke="#b5946c" strokeWidth="0.6" />
                    <path d="M-10.4 -1 C-9 -7.6 9 -7.6 10.4 -1" fill="none" stroke="#6e4c2c" strokeWidth="1.6" opacity="0.7" />
                </g>
            );
        case 'olive':
            return (
                <g>
                    <circle r="5.6" fill="none" stroke="#2b1c2a" strokeWidth="3.6" />
                    <path d="M-4.5 -2.5 A5.4 5.4 0 0 1 1 -5.4" fill="none" stroke="#fff" strokeWidth="0.9" opacity="0.4" strokeLinecap="round" />
                </g>
            );
        case 'pepper': {
            const colour = ['#2f8f3a', '#d33a26', '#f0b81e'][seed % 3];
            return (
                <g>
                    <path d="M-12 3.5 Q0 -11 12 3.5 Q0 -1.5 -12 3.5Z" fill={colour} stroke="rgba(0,0,0,0.35)" strokeWidth="0.7" />
                    <path d="M-9 0.6 Q0 -7.4 9 0.6" fill="none" stroke="#fff" strokeWidth="0.8" opacity="0.4" strokeLinecap="round" />
                </g>
            );
        }
        case 'tomato':
            return (
                <g>
                    <circle r="9.5" fill="#c92e1d" />
                    <circle r="8.2" fill="#ec5a43" />
                    {[0, 1, 2, 3].map((k) => {
                        const a = (k / 4) * Math.PI * 2 + 0.4;
                        return (
                            <g key={k} transform={`translate(${(Math.cos(a) * 4.4).toFixed(1)} ${(Math.sin(a) * 4.4).toFixed(1)}) rotate(${((a * 180) / Math.PI).toFixed(0)})`}>
                                <ellipse rx="2.8" ry="1.9" fill="#f9957a" />
                                <ellipse cx="-0.6" rx="0.7" ry="0.45" fill="#f7e6a6" />
                                <ellipse cx="0.9" cy="0.4" rx="0.7" ry="0.45" fill="#f7e6a6" />
                            </g>
                        );
                    })}
                    <circle r="1.8" fill="#f6b09c" />
                    <ellipse cx="-3.5" cy="-5" rx="3" ry="1.3" fill="#fff" opacity="0.3" transform="rotate(-25)" />
                </g>
            );
        case 'onion':
            return (
                <g fill="none" strokeLinecap="round">
                    <path d="M-9.5 2 A9.5 9.5 0 1 1 6 7.4" stroke="#b86fbf" strokeWidth="1.3" />
                    <path d="M-8.3 2 A8.3 8.3 0 1 1 5.2 6.5" stroke="rgba(245,236,248,0.85)" strokeWidth="1.6" />
                    <path d="M-5.6 1 A5.6 5.6 0 1 1 3.4 4.4" stroke="#c98bd0" strokeWidth="1" />
                    <path d="M-4.6 1 A4.6 4.6 0 1 1 2.8 3.6" stroke="rgba(245,236,248,0.75)" strokeWidth="1.3" />
                </g>
            );
        case 'corn':
            return (
                <g>
                    <path d="M-2.8 -2.4 Q0 -4 2.8 -2.4 L2.4 2.4 Q0 3.6 -2.4 2.4Z" fill={g('corn')} stroke="#d39a00" strokeWidth="0.5" />
                    <ellipse cx="-0.8" cy="-1.4" rx="1" ry="0.6" fill="#fff" opacity="0.55" />
                </g>
            );
        case 'jalapeno':
            return (
                <g>
                    <circle r="6.2" fill="#c7e29b" stroke="#2c7426" strokeWidth="2" />
                    <circle r="2.8" fill="#f2efd6" />
                    {[0, 1, 2, 3].map((k) => {
                        const a = (k / 4) * Math.PI * 2 + rand();
                        return <ellipse key={k} cx={Math.cos(a) * 1.5} cy={Math.sin(a) * 1.5} rx="0.8" ry="0.5" fill="#e3d79a" />;
                    })}
                    <path d="M-4.6 -3 A6 6 0 0 1 0 -5.6" fill="none" stroke="#fff" strokeWidth="0.7" opacity="0.45" />
                </g>
            );
        case 'nutella':
        case 'honey': {
            const choc = shape === 'nutella';
            let d = `M${(-half).toFixed(1)} 0`;
            const steps = Math.max(4, Math.round((half * 2) / 11));
            const step = (half * 2) / steps;
            // A hand-poured line: uneven loops that wander a little off the
            // straight path instead of a regular wave.
            let drift = 0;
            for (let k = 0; k < steps; k++) {
                const amp = (choc ? 5.5 : 4.5) * (0.35 + rand() * 1.1) * (k % 2 ? 1 : -1);
                const nextDrift = Math.max(-4, Math.min(4, drift + (rand() - 0.5) * 3));
                const len = step * (0.8 + rand() * 0.4);
                d += ` q${(len / 2).toFixed(1)} ${amp.toFixed(1)} ${len.toFixed(1)} ${(nextDrift - drift).toFixed(1)}`;
                drift = nextDrift;
            }
            return (
                <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                    <path d={d} stroke={choc ? '#3a1d0e' : '#e5a21f'} strokeWidth={choc ? 4 : 2.8} opacity={choc ? 1 : 0.85} />
                    <path
                        d={d}
                        stroke={choc ? '#8b5a3a' : '#fff1b8'}
                        strokeWidth={choc ? 1.1 : 0.9}
                        opacity={choc ? 0.7 : 0.8}
                        transform="translate(-0.6 -1)"
                    />
                </g>
            );
        }
        case 'lotus':
            return (
                <g>
                    <path d={blob(rand, 3.6, 6, 0.6)} fill="#b8743a" />
                    <circle cx="-0.8" cy="-0.8" r="0.9" fill="#d9a066" />
                    <circle cx="1" cy="0.8" r="0.5" fill="#7d4a1f" />
                </g>
            );
        case 'nuts': {
            const pistachio = seed % 4 === 0;
            return (
                <g>
                    <path d={blob(rand, 3.4, 5, 0.6)} fill={pistachio ? '#8fb34e' : '#cf9a5a'} stroke={pistachio ? '#5f7f2c' : '#8f5d2a'} strokeWidth="0.5" />
                    <path d={blob(rand, 1.6, 5, 0.5)} fill={pistachio ? '#b8d77a' : '#ecc58f'} />
                </g>
            );
        }
        case 'cream':
            return (
                <g>
                    <path d={blob(rand, 8, 8, 0.3)} fill={g('cream')} />
                    <path d="M-4 1 Q-2 -4 2 -2 Q5 0 2 3 Q0 4 -1 2" fill="none" stroke="#efe2c6" strokeWidth="1" strokeLinecap="round" />
                </g>
            );
        case 'banana':
            return (
                <g>
                    <circle r="7.4" fill={g('banana')} stroke="#e3c55c" strokeWidth="0.9" />
                    {Array.from({ length: 7 }, (_, k) => {
                        const a = (k / 7) * Math.PI * 2;
                        return <circle key={k} cx={Math.cos(a) * 2.1} cy={Math.sin(a) * 2.1} r="0.45" fill="#9c7e34" />;
                    })}
                    <circle r="1" fill="#e9d48a" />
                </g>
            );
        default:
            return null;
    }
}

function PizzaBase({ uid }) {
    const rand = seeded('pizza-base');
    const crust = blob(rand, 100, 26, 0.06);
    const sauce = blob(rand, 87, 22, 0.05);
    const cheese = blob(rand, 81, 20, 0.09);
    // Leopard spotting on the crust and browned bubbles on the cheese.
    const char = Array.from({ length: 22 }, () => {
        const a = rand() * Math.PI * 2;
        const r = 89 + rand() * 9;
        return { x: Math.cos(a) * r, y: Math.sin(a) * r, rx: 1.5 + rand() * 3, ry: 1 + rand() * 1.6, rot: rand() * 180 };
    });
    const browned = Array.from({ length: 14 }, () => {
        const a = rand() * Math.PI * 2;
        const r = 75 * Math.sqrt(rand());
        return { x: Math.cos(a) * r, y: Math.sin(a) * r, r: 2.5 + rand() * 5 };
    });
    const sauceSpots = Array.from({ length: 7 }, () => {
        const a = rand() * Math.PI * 2;
        const r = 70 * Math.sqrt(rand());
        return { x: Math.cos(a) * r, y: Math.sin(a) * r, r: 1.6 + rand() * 2.4 };
    });
    return (
        <g>
            <path d={crust} fill={`url(#${uid}-crust)`} />
            {char.map((c, i) => (
                <ellipse
                    key={i}
                    cx={c.x}
                    cy={c.y}
                    rx={c.rx}
                    ry={c.ry}
                    transform={`rotate(${c.rot.toFixed(0)} ${c.x.toFixed(1)} ${c.y.toFixed(1)})`}
                    fill="#4a240f"
                    opacity="0.45"
                />
            ))}
            <path d={sauce} fill="#b02c1c" />
            <path d={cheese} fill={`url(#${uid}-cheese)`} />
            {sauceSpots.map((s, i) => (
                <circle key={`s${i}`} cx={s.x} cy={s.y} r={s.r} fill="#c4412a" opacity="0.7" />
            ))}
            {browned.map((b, i) => (
                <circle key={`b${i}`} cx={b.x} cy={b.y} r={b.r} fill="#d39a45" opacity="0.4" />
            ))}
        </g>
    );
}

function FeteerBase({ sweet, uid }) {
    const rand = seeded('feteer-base');
    const edge = blob(rand, 100, 40, 0.025);
    // Flaky layers: broken golden arcs at a few radii.
    const flakes = Array.from({ length: 26 }, () => {
        const r = 25 + rand() * 70;
        const a = rand() * Math.PI * 2;
        const len = 0.25 + rand() * 0.5;
        const p = (t) => [Math.cos(t) * r, Math.sin(t) * r];
        const [x1, y1] = p(a);
        const [x2, y2] = p(a + len);
        return `M${x1.toFixed(1)} ${y1.toFixed(1)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    });
    return (
        <g>
            <path d={edge} fill={`url(#${uid}-feteer)`} />
            {flakes.map((d, i) => (
                <path
                    key={i}
                    d={d}
                    fill="none"
                    stroke={i % 3 ? 'rgba(140,80,24,0.35)' : 'rgba(255,236,180,0.55)'}
                    strokeWidth={i % 3 ? 1.6 : 1.1}
                    strokeLinecap="round"
                />
            ))}
            <g clipPath={`url(#${uid}-clip)`} stroke="rgba(110,62,18,0.4)" strokeWidth="2">
                {[-50, 0, 50].map((p) => (
                    <g key={p}>
                        <line x1={p} y1="-100" x2={p} y2="100" />
                        <line x1="-100" y1={p} x2="100" y2={p} />
                    </g>
                ))}
            </g>
            {sweet &&
                layout('sugar', 88).map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r={1 + (i % 3) * 0.5} fill="#fff" opacity="0.8" />
                ))}
        </g>
    );
}

/**
 * Where a falling piece starts, straight above its place on the pie. Each
 * piece is already turned and scaled, so "up" is worked out in its own axes.
 */
function fallFrom(p) {
    const a = (p.rotate * Math.PI) / 180;
    const height = (190 + p.y) / (p.scale || 1);
    return { '--fx': `${(-Math.sin(a) * height).toFixed(1)}px`, '--fy': `${(-Math.cos(a) * height).toFixed(1)}px` };
}

/** `rain`: new toppings fall from well above the pie, outside the drawing. */
export default function PizzaBuilder({ base = 'pizza', toppings = [], scale = 1, className = '', animate = true, rain = false }) {
    const uid = `pb${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    // Redraw when the admin's toppings list arrives (new ones, new names).
    const { toppings: toppingList } = useToppings();
    const radius = base === 'pizza' ? 70 : 74;
    const layers = useMemo(
        () =>
            toppings
                .map(toppingById)
                .filter(Boolean)
                // Ones the admin added have no drawn shape: lay out their emoji.
                .map((t) => ({ ...t, pieces: layout(t.shape || `emoji-${t.id}`, radius) })),
        // toppingList: the lookup above reads the current list.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [toppings, radius, toppingList]
    );
    const label = layers.length ? `${base === 'pizza' ? 'بيتزا' : 'فطيرة'} عليها ${layers.map((t) => t.label).join('، ')}` : undefined;

    return (
        <svg
            viewBox="-108 -108 216 216"
            role="img"
            aria-label={label}
            aria-hidden={label ? undefined : true}
            className={className}
            style={{ overflow: rain ? 'visible' : undefined, transform: `scale(${scale})`, transition: 'transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
        >
            <defs>
                <radialGradient id={`${uid}-crust`}>
                    <stop offset="78%" stopColor="#e7a85c" />
                    <stop offset="92%" stopColor="#c9813c" />
                    <stop offset="100%" stopColor="#9c5a22" />
                </radialGradient>
                <radialGradient id={`${uid}-cheese`} cx="45%" cy="40%">
                    <stop offset="0%" stopColor="#fdf0bf" />
                    <stop offset="70%" stopColor="#f6da86" />
                    <stop offset="100%" stopColor="#e9bb55" />
                </radialGradient>
                <radialGradient id={`${uid}-feteer`}>
                    <stop offset="0%" stopColor="#f8dc8c" />
                    <stop offset="80%" stopColor="#e6aa4e" />
                    <stop offset="100%" stopColor="#b87228" />
                </radialGradient>
                <radialGradient id={`${uid}-mozz`} cx="40%" cy="35%">
                    <stop offset="0%" stopColor="#fffbe8" />
                    <stop offset="100%" stopColor="#f3d68a" />
                </radialGradient>
                <radialGradient id={`${uid}-cheddar`} cx="40%" cy="35%">
                    <stop offset="0%" stopColor="#ffc35c" />
                    <stop offset="100%" stopColor="#e07d12" />
                </radialGradient>
                <radialGradient id={`${uid}-pepperoni`} cx="45%" cy="40%">
                    <stop offset="0%" stopColor="#d8503a" />
                    <stop offset="75%" stopColor="#b02e20" />
                    <stop offset="100%" stopColor="#7a1a12" />
                </radialGradient>
                <radialGradient id={`${uid}-sausage`} cx="40%" cy="35%">
                    <stop offset="0%" stopColor="#a8683f" />
                    <stop offset="100%" stopColor="#5e2e15" />
                </radialGradient>
                <linearGradient id={`${uid}-mushroom`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#efe0c4" />
                    <stop offset="100%" stopColor="#d9c09a" />
                </linearGradient>
                <radialGradient id={`${uid}-corn`} cx="40%" cy="35%">
                    <stop offset="0%" stopColor="#ffe680" />
                    <stop offset="100%" stopColor="#f0b000" />
                </radialGradient>
                <radialGradient id={`${uid}-cream`} cx="40%" cy="35%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="100%" stopColor="#f6ecd6" />
                </radialGradient>
                <radialGradient id={`${uid}-banana`}>
                    <stop offset="0%" stopColor="#fff6cc" />
                    <stop offset="100%" stopColor="#f3dc84" />
                </radialGradient>
                <clipPath id={`${uid}-clip`}>
                    <circle r="96" />
                </clipPath>
                <filter id={`${uid}-shadow`} x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="1.2" stdDeviation="1" floodOpacity="0.4" />
                </filter>
            </defs>

            <circle r="102" cy="6" fill="rgba(0,0,0,0.35)" />
            {base === 'pizza' ? <PizzaBase uid={uid} /> : <FeteerBase sweet={base === 'sweet'} uid={uid} />}

            <g filter={`url(#${uid}-shadow)`}>
                {layers.map((t) => (
                    <g key={t.id} data-topping={t.id}>
                        {t.pieces.map((p, i) => (
                            <g
                                key={i}
                                transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.rotate.toFixed(0)})${
                                    p.scale ? ` scale(${p.scale.toFixed(2)})` : ''
                                }`}
                            >
                                <g
                                    className={animate ? (rain ? 'pz-rain' : 'pz-drop') : undefined}
                                    style={animate ? { animationDelay: `${i * 45}ms`, ...(rain && fallFrom(p)) } : undefined}
                                >
                                    {t.shape ? (
                                        <Piece shape={t.shape} seed={p.seed} uid={uid} half={p.half} />
                                    ) : (
                                        <text fontSize="13" textAnchor="middle" dominantBaseline="central">
                                            {t.emoji || '✨'}
                                        </text>
                                    )}
                                </g>
                            </g>
                        ))}
                    </g>
                ))}
            </g>
        </svg>
    );
}
