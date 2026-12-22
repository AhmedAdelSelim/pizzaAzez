'use client';

import { useEffect, useId, useState } from 'react';

/**
 * Loading indicator in the restaurant's own language: a pizza turning slowly
 * on the peel while one slice is pulled out and pushed back, steam rising off
 * the top, and a caption that walks through the kitchen.
 *
 * Plain SVG and CSS keyframes (see globals.css, "Pizza loader"), so it costs
 * nothing to ship and stills itself under reduced motion like everything else.
 */

const C = 50; // centre of the 100×100 viewBox
const R = 36; // radius of the topped area
const SLICES = 8;

const point = (deg, r = R) => {
    const rad = (deg * Math.PI) / 180;
    return [C + r * Math.cos(rad), C + r * Math.sin(rad)].map((n) => n.toFixed(2)).join(' ');
};

// Each slice as a wedge from the centre. Slice 0 points straight up.
const slices = Array.from({ length: SLICES }, (_, i) => {
    const from = -90 - 180 / SLICES + (360 / SLICES) * i;
    const to = from + 360 / SLICES;
    return `M${C} ${C} L${point(from)} A${R} ${R} 0 0 1 ${point(to)} Z`;
});

// Toppings in polar coordinates [angle, distance, kind], laid out by hand so
// every slice, including the one pulled out, gets some.
const TOPPINGS = [
    [-90, 22, 'pep'], [-70, 11, 'olive'], [-112, 30, 'basil'],
    [-45, 26, 'pep'], [-20, 14, 'basil'], [0, 28, 'olive'],
    [25, 22, 'pep'], [55, 30, 'basil'], [70, 13, 'pep'],
    [100, 26, 'olive'], [130, 20, 'pep'], [150, 31, 'basil'],
    [180, 16, 'pep'], [205, 29, 'olive'], [230, 22, 'pep'], [255, 12, 'basil'],
];

function Topping({ angle, distance, kind }) {
    const [x, y] = point(angle, distance).split(' ').map(Number);
    if (kind === 'pep') {
        return (
            <g>
                <circle cx={x} cy={y} r="5" fill="#B3261E" />
                <circle cx={x - 1.3} cy={y - 1.3} r="1.4" fill="#D8483B" />
            </g>
        );
    }
    if (kind === 'olive') {
        return <circle cx={x} cy={y} r="2.6" fill="none" stroke="#2E2A26" strokeWidth="1.6" />;
    }
    return <ellipse cx={x} cy={y} rx="3.4" ry="1.7" fill="#3E8E41" transform={`rotate(${angle + 40} ${x} ${y})`} />;
}

function PizzaArt({ size }) {
    // Toppings that sit inside slice 0 move with it.
    const inFirst = (a) => a >= -112.5 && a < -67.5;
    // Gradient ids must be unique per instance; useId's punctuation would
    // break the url(#…) reference, so keep only safe characters.
    const uid = `pz${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    const crust = `url(#${uid}-crust)`;
    const cheese = `url(#${uid}-cheese)`;
    return (
        <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="overflow-visible">
            <defs>
                <radialGradient id={`${uid}-crust`} cx="50%" cy="45%" r="55%">
                    <stop offset="80%" stopColor="#E9A75A" />
                    <stop offset="100%" stopColor="#B86E2C" />
                </radialGradient>
                <radialGradient id={`${uid}-cheese`} cx="45%" cy="40%" r="60%">
                    <stop offset="0%" stopColor="#FFE38A" />
                    <stop offset="100%" stopColor="#F4B942" />
                </radialGradient>
            </defs>

            {/* Steam, drawn outside the spinning group so it always rises upward. */}
            <g stroke="rgba(255,255,255,0.55)" strokeWidth="2.2" fill="none" strokeLinecap="round">
                <path className="animate-steam" d="M38 6 q-4 -5 0 -10 q4 -5 0 -10" style={{ animationDelay: '0s' }} />
                <path className="animate-steam" d="M50 4 q-4 -5 0 -10 q4 -5 0 -10" style={{ animationDelay: '1.1s' }} />
                <path className="animate-steam" d="M62 6 q-4 -5 0 -10 q4 -5 0 -10" style={{ animationDelay: '2.2s' }} />
            </g>

            <g className="pz-spin">
                <circle cx={C} cy={C} r="45" fill={crust} />
                {/* Base with a gap: the shadow left where the slice was. */}
                <circle cx={C} cy={C} r={R + 1} fill="#7A2E17" />
                {slices.slice(1).map((d) => (
                    <path key={d} d={d} fill={cheese} stroke="#E79A35" strokeWidth="0.7" />
                ))}
                {TOPPINGS.filter(([a]) => !inFirst(a)).map(([a, d, k]) => (
                    <Topping key={`${a}-${d}`} angle={a} distance={d} kind={k} />
                ))}

                {/* Cheese stretching between the pizza and the slice as it slides out. */}
                <rect x="47.6" y="40" width="4.8" height="10" rx="2" fill="#FFD966" className="pz-cheese-pull" />

                {/* The slice being served. */}
                <g className="pz-slice">
                    <path d={`${slices[0]}`} fill={cheese} stroke="#E79A35" strokeWidth="0.7" />
                    <path d={`M${point(-112.5, 45)} A45 45 0 0 1 ${point(-67.5, 45)} L${point(-67.5, R)} A${R} ${R} 0 0 0 ${point(-112.5, R)} Z`} fill={crust} />
                    {TOPPINGS.filter(([a]) => inFirst(a)).map(([a, d, k]) => (
                        <Topping key={`${a}-${d}`} angle={a} distance={d} kind={k} />
                    ))}
                </g>
            </g>
        </svg>
    );
}

const CAPTIONS = ['بنفرد العجينة…', 'بنرش الجبنة 🧀', 'الفرن سخن 🔥', 'لحظة وتكون جاهزة 🍕'];

export default function PizzaLoader({ size = 84, caption = true }) {
    const [step, setStep] = useState(0);

    useEffect(() => {
        if (!caption) return;
        const timer = setInterval(() => setStep((s) => (s + 1) % CAPTIONS.length), 1400);
        return () => clearInterval(timer);
    }, [caption]);

    return (
        <div role="status" aria-label="جاري التحميل" className="flex flex-col items-center gap-3">
            <div className="relative">
                {/* Oven glow under the pizza. */}
                <span aria-hidden className="absolute inset-2 rounded-full bg-primary/40 blur-2xl animate-pulse" />
                <div className="relative">
                    <PizzaArt size={size} />
                </div>
            </div>
            {caption && (
                <p key={step} aria-hidden className="animate-fade-in text-xs font-semibold text-text-secondary/80">
                    {CAPTIONS[step]}
                </p>
            )}
        </div>
    );
}
