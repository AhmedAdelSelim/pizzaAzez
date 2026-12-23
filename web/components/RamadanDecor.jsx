'use client';

/**
 * Ramadan theme decorations, drawn after the real thing on Egyptian streets:
 * a "zeena" string of khayamiya-coloured flags across the top, two brass
 * fawanees with coloured glass swinging under it, and a faint eight-point star
 * pattern behind the page. Purely decorative: no pointer events, hidden from
 * screen readers, and still when the user prefers reduced motion.
 */

// Khayamiya (Egyptian tent-making appliqué) palette.
const FLAGS = ['#a3242a', '#1d6f63', '#d39b2a', '#efe3c8', '#2b3a6b'];
const STITCH = ['#efe3c8', '#efe3c8', '#7a1a1f', '#a3242a', '#d39b2a'];

function Garland() {
    const W = 480;
    const sag = 18;
    const count = 15;
    // The string is a quadratic curve from (0,4) to (W,4) through a control
    // point at (W/2, 4 + 2·sag), so it hangs `sag` units low in the middle.
    const point = (t) => [W * t, 4 + 4 * sag * t * (1 - t)];
    const slope = (t) => (4 * sag * (1 - 2 * t)) / W;
    return (
        <svg
            className="rm-garland block h-11 w-full"
            viewBox={`0 0 ${W} 44`}
            preserveAspectRatio="xMidYMin slice"
            aria-hidden
        >
            <path d={`M0 4 Q${W / 2} ${4 + sag * 2} ${W} 4`} fill="none" stroke="#c9a24a" strokeWidth="1" opacity="0.8" />
            {Array.from({ length: count }, (_, i) => {
                const t = (i + 0.5) / count;
                const [x, y] = point(t);
                const angle = (Math.atan(slope(t)) * 180) / Math.PI;
                const fill = FLAGS[i % FLAGS.length];
                const stitch = STITCH[i % STITCH.length];
                return (
                    <g key={i} transform={`translate(${x.toFixed(1)} ${(y - 0.5).toFixed(1)}) rotate(${(-angle).toFixed(1)})`}>
                        <g className="rm-flag" style={{ animationDelay: `${(i % 5) * -0.7}s` }}>
                            <path d="M-10 0 L10 0 L0 18 Z" fill={fill} />
                            {/* appliqué detail: a stitched inner triangle and a small lozenge */}
                            <path
                                d="M-6.5 2.2 L6.5 2.2 L0 13.5 Z"
                                fill="none"
                                stroke={stitch}
                                strokeWidth="0.7"
                                strokeDasharray="1.4 1.1"
                                opacity="0.9"
                            />
                            <path d="M0 4.4 L2 7 L0 9.6 L-2 7 Z" fill={stitch} opacity="0.85" />
                        </g>
                    </g>
                );
            })}
        </svg>
    );
}

/** A brass Egyptian fanous with coloured glass panes. */
function Fanous({ className, delay = 0, glass = ['#b3262b', '#1f7a6c', '#d99a2b'] }) {
    return (
        <div className={`rm-fanous ${className}`} style={{ animationDelay: `${delay}s` }}>
            <svg viewBox="0 0 40 96" className="h-full w-full overflow-visible">
                <defs>
                    <radialGradient id={`rm-flame-${delay}`} cx="50%" cy="55%" r="55%">
                        <stop offset="0%" stopColor="#ffe9a8" stopOpacity="0.95" />
                        <stop offset="60%" stopColor="#ffb547" stopOpacity="0.35" />
                        <stop offset="100%" stopColor="#ffb547" stopOpacity="0" />
                    </radialGradient>
                    <linearGradient id={`rm-brass-${delay}`} x1="0" x2="1">
                        <stop offset="0%" stopColor="#8a6a26" />
                        <stop offset="45%" stopColor="#e2c06a" />
                        <stop offset="100%" stopColor="#8a6a26" />
                    </linearGradient>
                </defs>
                {/* chain and ring */}
                <line x1="20" y1="0" x2="20" y2="11" stroke="#c9a24a" strokeWidth="0.8" />
                <circle cx="20" cy="13" r="2.6" fill="none" stroke="#c9a24a" strokeWidth="1.1" />
                {/* domed cap with finial */}
                <path d="M11 27 Q12 19 20 16 Q28 19 29 27 Z" fill={`url(#rm-brass-${delay})`} stroke="#6e521b" strokeWidth="0.6" />
                <path d="M14 27 Q15 22 20 19.5 Q25 22 26 27" fill="none" stroke="#6e521b" strokeWidth="0.5" opacity="0.7" />
                <rect x="9.5" y="27" width="21" height="3.4" rx="0.6" fill={`url(#rm-brass-${delay})`} stroke="#6e521b" strokeWidth="0.5" />
                {/* pierced band */}
                {[12.5, 16, 19.5, 23, 26.5].map((cx) => (
                    <circle key={cx} cx={cx + 0.5} cy="28.7" r="0.6" fill="#3a2a0c" />
                ))}
                {/* glass body: three visible panes in a brass frame */}
                <path d="M11 30.4 L29 30.4 L31 44 L26.5 61 L13.5 61 L9 44 Z" fill="#2a1d0c" />
                <path d="M11.8 31.4 L16.4 31.4 L15.6 60 L14.2 60 L10 44 Z" fill={glass[0]} opacity="0.85" />
                <path d="M17.6 31.4 L22.4 31.4 L23 60 L17 60 Z" fill={glass[1]} opacity="0.85" />
                <path d="M23.6 31.4 L28.2 31.4 L30 44 L25.8 60 L24.4 60 Z" fill={glass[2]} opacity="0.85" />
                <ellipse className="rm-flicker" cx="20" cy="46" rx="9" ry="12" fill={`url(#rm-flame-${delay})`} />
                {/* frame bars and the lattice across the glass */}
                <path
                    d="M11 30.4 L29 30.4 L31 44 L26.5 61 L13.5 61 L9 44 Z M17 30.4 L16.4 61 M23 30.4 L23.6 61 M9 44 L31 44"
                    fill="none"
                    stroke="#c9a24a"
                    strokeWidth="0.9"
                    strokeLinejoin="round"
                />
                <path d="M11.5 37 L15.8 37 M17.3 37 L22.7 37 M24.2 37 L28.8 37 M10.5 52 L15.3 52 M17 52 L23.2 52 M24.7 52 L29.5 52" stroke="#c9a24a" strokeWidth="0.45" opacity="0.8" />
                {/* bottom band and drop */}
                <rect x="12.5" y="61" width="15" height="3" rx="0.6" fill={`url(#rm-brass-${delay})`} stroke="#6e521b" strokeWidth="0.5" />
                <path d="M13.5 64 L26.5 64 L20 76 Z" fill={`url(#rm-brass-${delay})`} stroke="#6e521b" strokeWidth="0.5" />
                <line x1="20" y1="76" x2="20" y2="80" stroke="#c9a24a" strokeWidth="0.8" />
                <path d="M20 80 L22 83.5 L20 87 L18 83.5 Z" fill="#d6b45a" />
            </svg>
        </div>
    );
}

/**
 * Flags across the top of the page with two small fawanees at the edges. It
 * takes its own strip of height (nothing is drawn over the page's text) and
 * scrolls away with the content.
 */
export function RamadanTop() {
    return (
        <div aria-hidden className="pointer-events-none relative h-[3.9rem] shrink-0 select-none overflow-visible">
            <Garland />
            <Fanous className="absolute start-[5%] top-[0.35rem] h-[3.5rem] w-[1.55rem]" delay={0} />
            <Fanous
                className="absolute end-[6%] top-[0.55rem] h-[3.1rem] w-[1.4rem]"
                delay={-2.3}
                glass={['#1f7a6c', '#d99a2b', '#b3262b']}
            />
        </div>
    );
}

/** Fixed backdrop: faint star lattice and a slim crescent, behind everything. */
export function RamadanBackdrop() {
    return (
        <div aria-hidden className="rm-backdrop">
            <svg className="rm-crescent" viewBox="0 0 60 60">
                <path d="M38 6 A24 24 0 1 0 54 44 A19 19 0 1 1 38 6 Z" fill="#e8c66a" opacity="0.55" />
            </svg>
        </div>
    );
}
