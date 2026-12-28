'use client';

import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { cx } from '@/lib/utils';

const KNOB = 48;
const PAD = 5;

/**
 * "Slide to bag": drag the knob across (right to left, the way the page
 * reads) to add to the cart. It is still a real button, so a plain tap, Enter
 * or a screen reader does the same thing and the knob runs across by itself.
 */
export default function SlideToCart({ title, doneTitle, done, disabled, onComplete }) {
    const [offset, setOffset] = useState(0);
    const [dragging, setDragging] = useState(false);
    const track = useRef(null);
    const gesture = useRef(null);
    const dragged = useRef(false);
    const busy = useRef(false);
    const timer = useRef(null);

    useEffect(() => () => clearTimeout(timer.current), []);

    const travel = () => track.current.clientWidth - KNOB - PAD * 2;

    const complete = () => {
        if (busy.current) return;
        busy.current = true;
        setOffset(travel());
        onComplete();
        timer.current = setTimeout(() => {
            busy.current = false;
            setOffset(0);
        }, 900);
    };

    const onPointerDown = (e) => {
        dragged.current = false;
        if (disabled || busy.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
        gesture.current = { id: e.pointerId, x: e.clientX, by: 0 };
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e) => {
        const g = gesture.current;
        if (!g || g.id !== e.pointerId) return;
        const by = g.x - e.clientX;
        if (!dragged.current && Math.abs(by) < 6) return;
        dragged.current = true;
        g.by = Math.max(0, Math.min(travel(), by));
        setDragging(true);
        setOffset(g.by);
    };
    const onPointerEnd = (e) => {
        const g = gesture.current;
        if (!g || g.id !== e.pointerId) return;
        gesture.current = null;
        setDragging(false);
        if (!dragged.current) return; // a tap: the click event handles it
        if (e.type === 'pointerup' && g.by > travel() * 0.65) complete();
        else setOffset(0);
    };

    return (
        <button
            ref={track}
            type="button"
            disabled={disabled}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onClick={(e) => {
                // detail 0 = keyboard or assistive tech, never the end of a drag.
                if (e.detail === 0 || !dragged.current) complete();
            }}
            className={cx(
                'relative block w-full touch-pan-y select-none overflow-hidden rounded-full font-bold active:scale-100 active:brightness-100',
                disabled
                    ? 'cursor-not-allowed border-[1.5px] border-border bg-surface-light text-muted'
                    : 'bg-gradient-to-l from-primary to-primary-dark text-white animate-breathe'
            )}
            style={{ height: KNOB + PAD * 2 }}
        >
            <span
                className="absolute inset-0 grid place-items-center ps-12 transition-opacity"
                style={{ opacity: offset > 40 && !done ? 0.35 : 1 }}
            >
                <span className="flex items-center gap-1.5">
                    {done ? doneTitle : title}
                    {!done && !disabled && (
                        <span aria-hidden className="slide-hint flex">
                            <Icon name="chevron-back" size={14} />
                            <Icon name="chevron-back" size={14} />
                        </span>
                    )}
                </span>
            </span>
            <span
                aria-hidden
                className={cx(
                    'absolute grid place-items-center rounded-full shadow-md-soft',
                    disabled ? 'bg-border text-muted' : 'bg-white text-primary-dark'
                )}
                style={{
                    width: KNOB,
                    height: KNOB,
                    top: disabled ? PAD - 1.5 : PAD,
                    right: PAD,
                    transform: `translateX(${-offset}px)`,
                    transition: dragging ? 'none' : 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
            >
                <Icon name={done ? 'checkmark' : 'cart-outline'} size={22} />
            </span>
        </button>
    );
}
