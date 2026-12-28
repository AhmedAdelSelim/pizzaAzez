'use client';

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import PizzaBoard from './PizzaBoard';
import PizzaBuilder from './PizzaBuilder';
import { reducedMotion } from '@/lib/motion';
import { builderFor, signatureToppings } from '@/lib/toppings';
import { egp } from '@/lib/utils';

// The pies are heavy SVGs: dragging only moves their wrappers, never redraws them.
const Pie = memo(PizzaBuilder);

const PIE = 0.6; // pie width as a share of the carousel's
const GAP = 0.53; // distance between neighbouring pies, same unit
const LEAVE_MS = 320;

/**
 * Swipe to choose a pizza: the board stays put while pizzas roll on and off
 * it, the neighbours peeking in from the sides. Tapping the one on the board
 * zooms into its page. The page reads right to left, so the next pizza waits
 * on the left and is pulled in by swiping right.
 */
export default function PizzaCarousel({ items }) {
    const pizzas = useMemo(
        () =>
            items
                .filter((i) => i.is_available !== false && builderFor(i)?.base === 'pizza')
                .map((item) => ({ item, toppings: signatureToppings(item) })),
        [items]
    );
    const router = useRouter();
    const [index, setIndex] = useState(0);
    const [drag, setDrag] = useState(0); // in pies, while a finger is down
    const [dragging, setDragging] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const box = useRef(null);
    const gesture = useRef(null);
    const swiped = useRef(false);
    const leaveTimer = useRef(null);

    useEffect(() => () => clearTimeout(leaveTimer.current), []);

    if (pizzas.length < 2) return null;

    const last = pizzas.length - 1;
    const active = Math.min(index, last);
    const position = active + drag;
    const current = pizzas[active].item;

    const go = (to) => setIndex(Math.max(0, Math.min(last, to)));

    const open = () => {
        if (leaving) return;
        if (reducedMotion()) {
            router.push(`/item/${current.id}`);
            return;
        }
        setLeaving(true);
        leaveTimer.current = setTimeout(() => router.push(`/item/${current.id}`), LEAVE_MS);
    };

    const onPointerDown = (e) => {
        if (leaving || (e.pointerType === 'mouse' && e.button !== 0)) return;
        swiped.current = false;
        gesture.current = { id: e.pointerId, x: e.clientX, t: e.timeStamp, step: box.current.clientWidth * GAP };
    };
    const onPointerMove = (e) => {
        const g = gesture.current;
        if (!g || g.id !== e.pointerId) return;
        const dx = e.clientX - g.x;
        if (!swiped.current) {
            if (Math.abs(dx) < 6) return;
            swiped.current = true;
            // Only once it is a swipe, so a plain tap still reaches the pizza.
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
        }
        let d = Math.max(-1.2, Math.min(1.2, dx / g.step));
        // Past either end it stretches instead of moving freely.
        if (active + d < 0 || active + d > last) d *= 0.25;
        setDrag(d);
    };
    const onPointerEnd = (e) => {
        const g = gesture.current;
        if (!g || g.id !== e.pointerId) return;
        gesture.current = null;
        if (!swiped.current) return;
        const dx = e.clientX - g.x;
        const speed = dx / Math.max(1, e.timeStamp - g.t); // px per ms
        if (e.type === 'pointerup' && (Math.abs(dx) > g.step * 0.3 || Math.abs(speed) > 0.4)) {
            go(active + Math.sign(dx));
        }
        setDrag(0);
        setDragging(false);
    };

    return (
        <section aria-label="اختار البيتزا" data-testid="pizza-carousel" className="mb-6 overflow-hidden pt-2">
            <h2 className="px-6 text-xl font-extrabold text-text">
                نفسك في إيه؟ <span className="font-medium text-muted">اسحب واختار</span>
            </h2>

            <div
                ref={box}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
                className="relative mx-auto mt-4 max-w-md cursor-grab touch-pan-y select-none active:cursor-grabbing"
                style={{ aspectRatio: '1 / 0.76' }}
            >
                <div
                    className="absolute left-1/2 top-[3%] w-[66%] -translate-x-1/2 transition duration-300 ease-out"
                    style={{ scale: leaving ? '1.18' : '1' }}
                >
                    <PizzaBoard />
                </div>

                {pizzas.map(({ item, toppings }, i) => {
                    const d = i - position;
                    if (Math.abs(i - active) > 2) return null;
                    const away = Math.min(Math.abs(d), 2);
                    const zoom = i === active && leaving ? 1.18 : 1 - 0.42 * Math.min(away, 1);
                    return (
                        <div
                            key={item.id}
                            aria-hidden
                            className="absolute left-1/2 top-[7%]"
                            style={{
                                width: `${PIE * 100}%`,
                                marginLeft: `${-PIE * 50}%`,
                                transform: `translateX(${(-d * GAP * 100) / PIE}%) rotate(${-d * 130}deg) scale(${zoom})`,
                                opacity: leaving && i !== active ? 0 : 1 - Math.max(0, away - 1),
                                transition: dragging
                                    ? 'none'
                                    : `transform ${leaving ? 0.32 : 0.55}s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease-out`,
                            }}
                        >
                            <Pie base="pizza" toppings={toppings} animate={false} className="size-full" />
                        </div>
                    );
                })}

                {/* The tap target is its own round button, so the pies stay decorative. */}
                <button
                    type="button"
                    aria-label={`افتح ${current.name}`}
                    onClick={() => !swiped.current && open()}
                    onKeyDown={(e) => {
                        swiped.current = false;
                        if (e.key === 'ArrowLeft') go(active + 1);
                        if (e.key === 'ArrowRight') go(active - 1);
                    }}
                    className="absolute left-1/2 top-[7%] aspect-square w-[60%] -translate-x-1/2 rounded-full"
                />
            </div>

            <div className="flex items-center justify-between gap-2 px-4">
                <StepButton icon="chevron-forward" label="البيتزا اللي قبلها" disabled={active === 0} onClick={() => go(active - 1)} />
                <div key={current.id} aria-live="polite" className="min-w-0 flex-1 text-center animate-fade-slide">
                    <h3 className="truncate text-lg font-extrabold text-text">{current.name}</h3>
                    <p className="truncate text-xs text-muted">{current.description || '\u00A0'}</p>
                </div>
                <StepButton icon="chevron-back" label="البيتزا اللي بعدها" disabled={active === last} onClick={() => go(active + 1)} />
            </div>

            <div className="mt-4 px-6">
                <button
                    type="button"
                    onClick={open}
                    className="mx-auto flex w-full max-w-md items-center justify-between rounded-full bg-gradient-to-l from-primary to-primary-dark py-3.5 pe-5 ps-6 font-bold text-white glow-primary"
                >
                    <span>ظبّطها على مزاجك</span>
                    <span>{current.sizes?.length ? `من ${egp(current.price)}` : egp(current.price)}</span>
                </button>
            </div>
        </section>
    );
}

function StepButton({ icon, label, disabled, onClick }) {
    return (
        <button
            type="button"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-text transition disabled:opacity-30"
        >
            <Icon name={icon} size={20} />
        </button>
    );
}
