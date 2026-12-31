'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useClientSnapshot } from '@/lib/localStore';
import { reducedMotion } from '@/lib/motion';
import { markSplashSeen, splashSeen } from '@/lib/splash';
import { cx } from '@/lib/utils';

/**
 * The opening scene for a signed-out visitor: eight slices fly in and lock into
 * a pizza, the name lands under it, then the screen opens like an iris onto the
 * login page, which has been loading underneath the whole time.
 *
 * Once per visit (lib/splash.js), and any tap or key skips it. Mounted beside
 * AppShell, not inside it: AppShell swaps its tree during the redirect to
 * /login, which would restart the scene halfway through.
 *
 * All motion is CSS (see "Opening splash" in globals.css).
 */
const HOLD_MS = 3000;
const HOLD_REDUCED_MS = 1400;
const LEAVE_MS = 700; // keep in step with .sp-leaving in globals.css

const SLICES = 8;
const STEP = 360 / SLICES;

const polar = (deg, r) => {
    const rad = (deg * Math.PI) / 180;
    return [r * Math.cos(rad), r * Math.sin(rad)].map((n) => Number(n.toFixed(2)));
};

/** A wedge from the centre, slightly narrower than its share so the cuts show. */
const wedge = (mid, r) => {
    const half = STEP / 2 - 0.6;
    return `M0 0 L${polar(mid - half, r).join(' ')} A${r} ${r} 0 0 1 ${polar(mid + half, r).join(' ')} Z`;
};

const PIECES = Array.from({ length: SLICES }, (_, i) => {
    const mid = -90 + STEP * i;
    const [fx, fy] = polar(mid, 170);
    const flip = i % 2 ? 1 : -1;
    return {
        mid,
        crust: wedge(mid, 46),
        sauce: wedge(mid, 39.5),
        cheese: wedge(mid, 37.5),
        pepperoni: [polar(mid + 5 * flip, 28), polar(mid - 6 * flip, 15)],
        olive: polar(mid - 13 * flip, 31),
        basil: polar(mid + 9 * flip, 20.5),
        style: {
            '--fx': `${fx}px`,
            '--fy': `${fy}px`,
            '--spin': `${flip * 200}deg`,
            '--d': `${100 + i * 75}ms`,
        },
    };
});

/** Sparks thrown out as the last slice lands. */
const SPARKS = Array.from({ length: 14 }, (_, i) => {
    const [x, y] = polar((360 / 14) * i + (i % 3) * 7, 150 + (i % 4) * 22);
    return { '--sx': `${x}px`, '--sy': `${y}px`, '--d': `${1180 + (i % 3) * 40}ms` };
});

/** Oven embers rising up the whole screen. */
const EMBERS = [
    [6, 5, 0], [15, 3, 1.3], [24, 4, 0.5], [35, 3, 2], [46, 5, 1], [57, 3, 0.2],
    [66, 4, 1.7], [76, 5, 0.7], [85, 3, 1.5], [94, 4, 0.3],
].map(([left, size, delay]) => ({
    left: `${left}%`,
    width: size,
    height: size,
    '--d': `${delay}s`,
}));

const NAME = [...'PIZZA AZIZ'];

function Pizza() {
    return (
        <svg viewBox="-50 -50 100 100" aria-hidden className="sp-pizza size-full overflow-visible">
            {PIECES.map((p) => (
                <g key={p.mid} className="sp-slice" style={p.style}>
                    <path d={p.crust} fill="#D98F45" />
                    <path d={p.sauce} fill="#A8321A" />
                    <path d={p.cheese} fill="#FFC95E" />
                    {p.pepperoni.map(([x, y]) => (
                        <g key={`${x},${y}`}>
                            <circle cx={x} cy={y} r="4.4" fill="#B3261E" />
                            <circle cx={x - 1.2} cy={y - 1.2} r="1.3" fill="#DD5545" />
                        </g>
                    ))}
                    <circle cx={p.olive[0]} cy={p.olive[1]} r="1.9" fill="none" stroke="#2E2A26" strokeWidth="1.3" />
                    <ellipse
                        cx={p.basil[0]}
                        cy={p.basil[1]}
                        rx="2.9"
                        ry="1.5"
                        fill="#3E8E41"
                        transform={`rotate(${p.mid + 35} ${p.basil[0]} ${p.basil[1]})`}
                    />
                </g>
            ))}
        </svg>
    );
}

function Scene({ onDone }) {
    const [leaving, setLeaving] = useState(false);
    const finish = useRef(onDone);

    useEffect(() => {
        finish.current = onDone;
    }, [onDone]);

    useEffect(() => {
        const leave = () => setLeaving(true);
        const timer = setTimeout(leave, reducedMotion() ? HOLD_REDUCED_MS : HOLD_MS);
        window.addEventListener('keydown', leave);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('keydown', leave);
        };
    }, []);

    useEffect(() => {
        if (!leaving) return;
        const timer = setTimeout(() => finish.current(), reducedMotion() ? 0 : LEAVE_MS);
        return () => clearTimeout(timer);
    }, [leaving]);

    return (
        <div
            data-testid="splash"
            onClick={() => setLeaving(true)}
            className={cx('sp-root fixed inset-0 z-[150] overflow-hidden bg-background', leaving && 'sp-leaving')}
        >
            <div aria-hidden className="sp-oven absolute inset-0" />
            {EMBERS.map((style) => (
                <span key={style.left} aria-hidden className="sp-ember" style={style} />
            ))}

            <div className="sp-content absolute inset-0 flex flex-col items-center justify-center px-6">
                <div className="relative size-[min(62vw,38vh,18rem)]">
                    <span aria-hidden className="sp-ring" />
                    {SPARKS.map((style) => (
                        <span key={style['--sx'] + style['--sy']} aria-hidden className="sp-spark" style={style} />
                    ))}
                    <div className="sp-thump size-full">
                        <Pizza />
                    </div>
                </div>

                <p dir="ltr" aria-hidden className="mt-10 flex text-4xl font-extrabold tracking-[0.14em] sm:text-5xl">
                    {NAME.map((letter, i) => (
                        <span
                            key={i}
                            className="sp-letter"
                            style={{
                                '--d': `${1300 + i * 55}ms`,
                                color: `color-mix(in srgb, var(--color-secondary) ${i * 11}%, var(--color-primary))`,
                            }}
                        >
                            {letter === ' ' ? '\u00A0' : letter}
                        </span>
                    ))}
                </p>
                <p className="rise-in mt-3 text-2xl font-extrabold text-text" style={{ '--d': '1850ms' }}>
                    بيتزا عزيز
                </p>
                <p className="rise-in mt-1 text-sm text-text-secondary" style={{ '--d': '2000ms' }}>
                    من الفرن لحد باب بيتك
                </p>
            </div>

            <button
                type="button"
                className="sp-content safe-bottom absolute inset-x-0 bottom-4 mx-auto w-fit px-6 py-3 text-sm font-semibold text-text-secondary"
            >
                تخطي
            </button>
        </div>
    );
}

export default function SplashScreen() {
    const { token, isInitialLoading } = useAuth();
    const seen = useClientSnapshot(splashSeen, true);
    const [done, setDone] = useState(false);

    // Someone who arrived signed in shouldn't get the opening on signing out.
    useEffect(() => {
        if (token) markSplashSeen();
    }, [token]);

    if (isInitialLoading || token || seen || done) return null;

    return (
        <Scene
            onDone={() => {
                markSplashSeen();
                setDone(true);
            }}
        />
    );
}
