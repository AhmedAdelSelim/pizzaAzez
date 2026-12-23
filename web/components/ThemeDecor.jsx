'use client';

import { RamadanBackdrop, RamadanTop } from './RamadanDecor';

/**
 * Each theme's own hand-drawn details, so a theme is a place rather than a
 * colour swap: a strip across the top of the page (it takes its own height and
 * never covers text) and, for some, a faint fixed backdrop. All decorative:
 * no pointer events, hidden from screen readers, still under reduced motion.
 *
 * The SVGs are 480 units wide and cropped to the column ("slice"), so the
 * details keep their proportions on any screen.
 */

const W = 480;

function seeded(seed) {
    let h = 2166136261 ^ seed;
    return () => {
        h = Math.imul(h ^ (h >>> 15), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        h ^= h >>> 16;
        return (h >>> 0) / 4294967296;
    };
}

function Strip({ height = 44, className = 'h-11', children }) {
    return (
        <svg className={`block w-full ${className}`} viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="xMidYMin slice">
            {children}
        </svg>
    );
}

/* ── Italian: tablecloth edge cut with pinking shears + olive sprig ─────── */
function ItalianTop() {
    const cell = 12;
    const rows = 2;
    const cols = W / cell;
    // Pinking-shear hem, traced right to left to close the cloth's outline.
    const hem = Array.from({ length: cols * 2 + 1 }, (_, k) => {
        const i = cols * 2 - k;
        return `L${(i * cell) / 2} ${rows * cell + (i % 2 ? 5 : 0)}`;
    }).join(' ');
    return (
        <Strip height={50} className="h-[3.1rem]">
            <defs>
                <clipPath id="it-cloth">
                    <path d={`M0 0 L${W} 0 ${hem} Z`} />
                </clipPath>
            </defs>
            <g clipPath="url(#it-cloth)">
                <rect width={W} height={rows * cell + 6} fill="#f6efe2" />
                {/* gingham: translucent red bands both ways, darker where they cross */}
                {Array.from({ length: cols }, (_, i) =>
                    i % 2 ? null : <rect key={`v${i}`} x={i * cell} width={cell} height={rows * cell + 6} fill="#b8322a" opacity="0.55" />
                )}
                {Array.from({ length: rows + 1 }, (_, j) =>
                    j % 2 ? null : <rect key={`h${j}`} y={j * cell} width={W} height={cell} fill="#b8322a" opacity="0.55" />
                )}
            </g>
            <Sprig x={58} y={22} flip={false} />
            <Sprig x={W - 70} y={24} flip />
        </Strip>
    );
}

function Sprig({ x, y, flip }) {
    const leaves = [
        [4, 4, -35], [10, 9, 30], [16, 13, -40], [22, 17, 25], [28, 20, -30],
    ];
    return (
        <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
            <path d="M0 0 Q14 10 32 22" fill="none" stroke="#5b4a26" strokeWidth="1.1" strokeLinecap="round" />
            {leaves.map(([lx, ly, rot], i) => (
                <g key={i} transform={`translate(${lx} ${ly}) rotate(${rot})`}>
                    <path d="M0 0 Q6 -3.2 13 0 Q6 3.2 0 0Z" fill={i % 2 ? '#6f7f3a' : '#56672c'} />
                    <path d="M0.5 0 L12 0" stroke="#a4b06a" strokeWidth="0.4" />
                </g>
            ))}
            <ellipse cx="17" cy="20" rx="3.4" ry="4.4" fill="#2d2a1c" transform="rotate(-20 17 20)" />
            <ellipse cx="16" cy="18.6" rx="0.9" ry="1.4" fill="#fff" opacity="0.35" transform="rotate(-20 17 20)" />
            <ellipse cx="25" cy="25" rx="3" ry="4" fill="#4a5a24" transform="rotate(15 25 25)" />
        </g>
    );
}

/* ── Ember: firebrick arch of a wood oven, glowing from below ──────────── */
function EmberTop() {
    const rand = seeded(7);
    const rows = [0, 11];
    return (
        <Strip height={46} className="h-[2.9rem]">
            <defs>
                <linearGradient id="em-glow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff7a1a" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#ff7a1a" stopOpacity="0" />
                </linearGradient>
                <clipPath id="em-arch">
                    <path d={`M0 0 L${W} 0 L${W} 22 Q${W / 2} 34 0 22 Z`} />
                </clipPath>
            </defs>
            <path d={`M0 22 Q${W / 2} 34 ${W} 22 L${W} 46 L0 46 Z`} fill="url(#em-glow)" className="em-glow" />
            <g clipPath="url(#em-arch)">
                <rect width={W} height="34" fill="#2a1a14" />
                {rows.map((y, r) =>
                    Array.from({ length: 18 }, (_, i) => {
                        const x = i * 28 - (r ? 14 : 0);
                        const tone = rand();
                        return (
                            <rect
                                key={`${r}-${i}`}
                                x={x + 1}
                                y={y + 1}
                                width="26"
                                height="9.5"
                                rx="1"
                                fill={tone > 0.7 ? '#5a2c1c' : tone > 0.35 ? '#7a3a22' : '#8f4a2a'}
                            />
                        );
                    })
                )}
                {/* soot creeping up from the fire */}
                <rect y="14" width={W} height="20" fill="#120a08" opacity="0.45" />
            </g>
            <path d={`M0 22 Q${W / 2} 34 ${W} 22`} fill="none" stroke="#ffb35c" strokeWidth="1" opacity="0.6" />
        </Strip>
    );
}

function EmberBackdrop() {
    const rand = seeded(11);
    return (
        <div className="td-backdrop">
            {Array.from({ length: 9 }, (_, i) => (
                <span
                    key={i}
                    className="em-spark"
                    style={{
                        insetInlineStart: `${8 + rand() * 84}%`,
                        animationDelay: `${(-rand() * 9).toFixed(1)}s`,
                        animationDuration: `${(7 + rand() * 5).toFixed(1)}s`,
                    }}
                />
            ))}
        </div>
    );
}

/* ── Sea: hand-drawn waves and a small fishing boat ─────────────────────── */
function SeaTop() {
    const wave = (y, amp, len, phase) => {
        let d = `M${-len + phase} ${y}`;
        for (let x = -len + phase; x < W + len; x += len) d += ` q${len / 4} ${-amp} ${len / 2} 0 t${len / 2} 0`;
        return d;
    };
    return (
        <Strip height={44} className="h-11">
            <path d={wave(24, 4.5, 46, 0)} fill="none" stroke="#2ec4b6" strokeWidth="2" strokeLinecap="round" opacity="0.75" />
            <path d={wave(30, 3.5, 34, 11)} fill="none" stroke="#bfe6f2" strokeWidth="1.3" strokeLinecap="round" opacity="0.5" />
            <path d={wave(36, 2.5, 58, 23)} fill="none" stroke="#2ec4b6" strokeWidth="1" strokeLinecap="round" opacity="0.35" />
            <g transform="translate(362 4)">
            <g className="sea-boat">
                {/* hull, mast and a patched lateen sail */}
                <path d="M2 18 L34 18 L29 24 L7 24 Z" fill="#7a4a2a" stroke="#4a2a14" strokeWidth="0.6" />
                <path d="M3 18 L33 18" stroke="#f0643c" strokeWidth="1.4" />
                <line x1="18" y1="18" x2="18" y2="1" stroke="#4a2a14" strokeWidth="0.9" />
                <path d="M18.5 2 Q30 9 31 16 L18.5 16 Z" fill="#efe6d4" stroke="#a89878" strokeWidth="0.5" />
                <path d="M18.5 9 L28 12" stroke="#a89878" strokeWidth="0.4" />
                <path d="M23 13 L27 15 L24 16 Z" fill="#ffc857" opacity="0.8" />
            </g>
            </g>
        </Strip>
    );
}

/* ── Chocolate: melted drip from the top edge ──────────────────────────── */
function ChocoTop() {
    const rand = seeded(23);
    let d = `M0 0 L${W} 0 L${W} 8`;
    let x = W;
    const tips = [];
    while (x > 0) {
        const gap = 10 + rand() * 22;
        const width = 7 + rand() * 7;
        const len = 8 + rand() * 24;
        const x1 = Math.max(0, x - gap);
        d += ` L${x1.toFixed(1)} ${(8 + rand() * 2).toFixed(1)}`;
        if (x1 - width > 0) {
            d += ` C${(x1 - 1).toFixed(1)} ${(8 + len * 0.5).toFixed(1)} ${(x1 - 1).toFixed(1)} ${(8 + len).toFixed(1)} ${(x1 - width / 2).toFixed(1)} ${(8 + len).toFixed(1)}`;
            d += ` C${(x1 - width + 1).toFixed(1)} ${(8 + len).toFixed(1)} ${(x1 - width + 1).toFixed(1)} ${(8 + len * 0.5).toFixed(1)} ${(x1 - width).toFixed(1)} 9`;
            tips.push([x1 - width / 2, 8 + len]);
        }
        x = x1 - width;
    }
    d += ' L0 8 Z';
    return (
        <Strip height={44} className="h-11">
            <defs>
                <linearGradient id="ch-melt" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#5a2e17" />
                    <stop offset="100%" stopColor="#7a4426" />
                </linearGradient>
            </defs>
            <path d={d} fill="url(#ch-melt)" />
            {tips.map(([tx, ty], i) => (
                <ellipse key={i} cx={(tx - 1.2).toFixed(1)} cy={(ty - 3.2).toFixed(1)} rx="0.9" ry="1.8" fill="#d9a77e" opacity="0.55" />
            ))}
            {/* the glossy light catching the top of the melt */}
            <path d={`M0 3.5 C${W * 0.2} 2.5 ${W * 0.35} 5 ${W * 0.55} 3.6 S${W * 0.85} 2.6 ${W} 3.8`} fill="none" stroke="#b07a52" strokeWidth="1.1" opacity="0.6" strokeLinecap="round" />
        </Strip>
    );
}

/* ── Neon night: a string of warm bulbs ─────────────────────────────────── */
function NeonTop() {
    const sag = 14;
    const n = 13;
    return (
        <Strip height={44} className="h-11">
            <defs>
                <radialGradient id="nn-bulb" cx="45%" cy="40%">
                    <stop offset="0%" stopColor="#fff6d8" />
                    <stop offset="55%" stopColor="#ffd27a" />
                    <stop offset="100%" stopColor="#e0902a" />
                </radialGradient>
                <radialGradient id="nn-halo">
                    <stop offset="0%" stopColor="#ffcf70" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#ffcf70" stopOpacity="0" />
                </radialGradient>
            </defs>
            <path d={`M0 6 Q${W / 2} ${6 + sag * 2} ${W} 6`} fill="none" stroke="#34344d" strokeWidth="1.2" />
            {Array.from({ length: n }, (_, i) => {
                const t = (i + 0.5) / n;
                const x = W * t;
                const y = 6 + 4 * sag * t * (1 - t);
                return (
                    <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
                        <rect x="-2.2" y="0" width="4.4" height="4" rx="0.8" fill="#2c2c3e" />
                        <g className={i === 4 ? 'nn-flicker' : undefined}>
                            <circle cy="11" r="11" fill="url(#nn-halo)" />
                            <ellipse cy="9.5" rx="4.2" ry="5.4" fill="url(#nn-bulb)" />
                            <path d="M-1 7 Q0 9.5 1 7" fill="none" stroke="#b5651d" strokeWidth="0.5" />
                        </g>
                    </g>
                );
            })}
        </Strip>
    );
}

/* ── Cream: kraft baking paper, twine and an oven stamp ─────────────────── */
function CreamTop() {
    const rand = seeded(31);
    let edge = `M${W} 0 L0 0 L0 20`;
    for (let x = 0; x <= W; x += 6) edge += ` L${x} ${(20 + rand() * 5 - (x % 12 ? 0 : 2)).toFixed(1)}`;
    edge += ` L${W} 0 Z`;
    return (
        <Strip height={48} className="h-12">
            <defs>
                <pattern id="cr-fiber" width="9" height="9" patternUnits="userSpaceOnUse">
                    <path d="M0 3 L9 4 M2 8 L7 7" stroke="#b08a5a" strokeWidth="0.35" opacity="0.5" />
                </pattern>
            </defs>
            <path d={edge} fill="#d8b98a" />
            <path d={edge} fill="url(#cr-fiber)" />
            {/* baker's twine */}
            <path d={`M0 11 Q${W / 2} 15 ${W} 10`} fill="none" stroke="#fff" strokeWidth="1.6" />
            <path d={`M0 11 Q${W / 2} 15 ${W} 10`} fill="none" stroke="#c0392b" strokeWidth="1.6" strokeDasharray="3 3" />
            {/* stamped label, slightly crooked, ink not quite even */}
            <g transform="translate(400 22) rotate(-8)">
                <circle r="15" fill="#f3e4c6" stroke="#6b3a1c" strokeWidth="1" />
                <circle r="12.4" fill="none" stroke="#6b3a1c" strokeWidth="0.5" strokeDasharray="1.5 1" />
                <text y="-2" textAnchor="middle" fontSize="6.4" fontWeight="800" fill="#6b3a1c" fontFamily="var(--font-cairo), sans-serif">
                    من الفرن
                </text>
                <text y="6" textAnchor="middle" fontSize="4.2" fill="#6b3a1c" opacity="0.8" fontFamily="var(--font-cairo), sans-serif">
                    بيتزا عزيز
                </text>
            </g>
        </Strip>
    );
}

function CreamBackdrop() {
    return <div className="td-backdrop td-flour" />;
}

/* ── Mint: two sprigs at the corners ────────────────────────────────────── */
function MintSprig({ x, flip, scale = 1 }) {
    const leaf = (key, lx, ly, rot, s, shade) => (
        <g key={key} transform={`translate(${lx} ${ly}) rotate(${rot}) scale(${s})`}>
            {/* serrated edge: small bumps along both sides */}
            <path
                d="M0 0 C3 -6 9 -8 14 -7 C15.5 -6 16 -5 18 -4 C19 -2 20 -1 22 0 C20 1 19 2 18 4 C16 5 15.5 6 14 7 C9 8 3 6 0 0Z"
                fill={shade}
            />
            <path d="M0.5 0 L20 0 M6 0 L9 -4 M6 0 L9 4 M11 0 L14 -3.6 M11 0 L14 3.6" stroke="#cfe8d2" strokeWidth="0.45" fill="none" />
        </g>
    );
    return (
        <g transform={`translate(${x} 0) scale(${flip ? -scale : scale} ${scale})`}>
            <path d="M0 0 Q4 14 12 30" fill="none" stroke="#3f7a4c" strokeWidth="1.3" strokeLinecap="round" />
            {leaf('a', 2, 6, -30, 0.75, '#3f8f55')}
            {leaf('b', 4, 12, 210, 0.7, '#2e7d46')}
            {leaf('c', 7, 19, -15, 0.85, '#4fa266')}
            {leaf('d', 9, 24, 195, 0.8, '#3f8f55')}
            {leaf('e', 12, 30, 40, 0.9, '#2e7d46')}
        </g>
    );
}

function MintTop() {
    return (
        <Strip height={48} className="h-12">
            <MintSprig x={30} />
            <MintSprig x={W - 30} flip scale={0.9} />
            <path d={`M0 2 L${W} 2`} stroke="#2a7f51" strokeWidth="0.6" opacity="0.25" />
        </Strip>
    );
}

/* ── Awning (summer, strawberry): striped canvas with a scalloped hem ──── */
function Awning({ colors, trim }) {
    const stripe = 24;
    const n = W / stripe;
    return (
        <Strip height={44} className="h-11">
            <defs>
                <linearGradient id={`aw-fold-${colors[0].slice(1)}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#000" stopOpacity="0.12" />
                    <stop offset="40%" stopColor="#000" stopOpacity="0" />
                    <stop offset="100%" stopColor="#000" stopOpacity="0.06" />
                </linearGradient>
            </defs>
            {Array.from({ length: n }, (_, i) => {
                const x = i * stripe;
                return (
                    <g key={i}>
                        <path
                            d={`M${x} 0 L${x + stripe} 0 L${x + stripe} 26 A${stripe / 2} ${stripe / 2.4} 0 0 1 ${x} 26 Z`}
                            fill={colors[i % 2]}
                        />
                        <path
                            d={`M${x} 0 L${x + stripe} 0 L${x + stripe} 26 A${stripe / 2} ${stripe / 2.4} 0 0 1 ${x} 26 Z`}
                            fill={`url(#aw-fold-${colors[0].slice(1)})`}
                        />
                    </g>
                );
            })}
            <rect width={W} height="4" fill={trim} />
            {/* stitched hem */}
            {Array.from({ length: n }, (_, i) => (
                <path
                    key={i}
                    d={`M${i * stripe + 2} 26 A${stripe / 2 - 2} ${stripe / 2.4 - 2} 0 0 0 ${(i + 1) * stripe - 2} 26`}
                    fill="none"
                    stroke={trim}
                    strokeWidth="0.6"
                    strokeDasharray="1.5 1.5"
                    opacity="0.6"
                />
            ))}
        </Strip>
    );
}

function BerryBackdrop() {
    return <div className="td-backdrop td-berries" />;
}

const DECOR = {
    ramadan: { Top: RamadanTop, Backdrop: RamadanBackdrop },
    italian: { Top: ItalianTop },
    ember: { Top: EmberTop, Backdrop: EmberBackdrop },
    sea: { Top: SeaTop },
    choco: { Top: ChocoTop },
    neon: { Top: NeonTop },
    cream: { Top: CreamTop, Backdrop: CreamBackdrop },
    mint: { Top: MintTop },
    summer: { Top: () => <Awning colors={['#f2b705', '#fffaf0']} trim="#0a7f9e" /> },
    berry: { Top: () => <Awning colors={['#d6336c', '#fff7f9']} trim="#a8244f" />, Backdrop: BerryBackdrop },
};

/** Ramadan's own top strip already wraps itself; the others share this frame. */
export default function ThemeDecor({ theme, backdrop = true }) {
    const decor = DECOR[theme];
    if (!decor) return null;
    const { Top, Backdrop } = decor;
    return (
        <>
            {backdrop && Backdrop && (
                <div aria-hidden className="contents">
                    <Backdrop />
                </div>
            )}
            {theme === 'ramadan' ? (
                <Top />
            ) : (
                <div aria-hidden className="pointer-events-none relative shrink-0 select-none">
                    <Top />
                </div>
            )}
        </>
    );
}

export { DECOR };
