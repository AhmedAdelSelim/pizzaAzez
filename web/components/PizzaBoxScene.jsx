'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import PizzaBuilder from './PizzaBuilder';
import { cartTarget, landInCart } from '@/lib/flyToCart';

/**
 * The pizza being boxed after it is added: it drops into an open cardboard
 * box, the lid folds shut, the box turns to face you and flies into the cart.
 *
 * Decorative only. The item is already in the cart when this mounts, and it
 * never catches taps, so nothing waits for it. The parent mounts it (not under
 * reduced motion) and unmounts it from onDone.
 *
 * Geometry: .bx-box lies flat, tilted away from the viewer, so its own +Z is
 * "up". Walls and lid are hinged on its edges (see "Pizza box" in globals.css).
 */
export default function PizzaBoxScene({ base, toppings, onDone }) {
    const root = useRef(null);
    const finish = useRef(onDone);

    useEffect(() => {
        finish.current = onDone;
    }, [onDone]);

    useEffect(() => {
        const el = root.current;
        const $ = (name) => el.querySelector(`[data-bx="${name}"]`);
        const running = [];
        const play = (name, frames, delay, duration, easing = 'ease') => {
            const a = $(name).animate(frames, { delay, duration, easing, fill: 'both' });
            running.push(a);
            return a;
        };

        play('veil', [{ opacity: 0 }, { opacity: 1 }], 0, 220);
        play('scene', [{ opacity: 0, transform: 'translateY(50px)' }, { opacity: 1, transform: 'none' }], 60, 320, 'ease-out');
        // Facing the viewer first, then flat as it settles on the cardboard.
        play(
            'pizza',
            [
                { transform: 'translateZ(210px) rotateX(-58deg) scale(1.12)', easing: 'ease-in-out' },
                { transform: 'translateZ(150px) rotateX(-40deg) scale(1.05)', offset: 0.35, easing: 'ease-in' },
                { transform: 'translateZ(4px) rotateX(0deg) scale(1)', offset: 0.8, easing: 'ease-out' },
                { transform: 'translateZ(14px) rotateX(0deg) scale(1)', offset: 0.9, easing: 'ease-in' },
                { transform: 'translateZ(4px) rotateX(0deg) scale(1)' },
            ],
            200,
            850
        );
        play(
            'lid',
            [
                { transform: 'translateZ(36px) rotateX(105deg)' },
                { transform: 'translateZ(36px) rotateX(0deg)' },
            ],
            1150,
            420,
            'cubic-bezier(0.5, 0, 0.75, 0.4)'
        );
        play('box', [{ transform: 'rotateX(58deg)' }, { transform: 'rotateX(0deg)' }], 1560, 380, 'cubic-bezier(0.3, 0, 0.2, 1)');

        const target = cartTarget();
        const from = $('flight').getBoundingClientRect();
        const to = target?.getBoundingClientRect();
        const dx = to ? to.left + to.width / 2 - (from.left + from.width / 2) : 0;
        const dy = to ? to.top + to.height / 2 - (from.top + from.height / 2) : 0;
        play('veil-out', [{ opacity: 1 }, { opacity: 0 }], 2000, 450);
        const flight = play(
            'flight',
            [
                { transform: 'none', opacity: 1, easing: 'ease-out' },
                { transform: 'translateY(-36px) scale(1.06)', opacity: 1, offset: 0.25, easing: 'ease-in' },
                { transform: `translate(${dx}px, ${dy}px) scale(0.1) rotate(-25deg)`, opacity: to ? 0.9 : 0 },
            ],
            2000,
            620
        );
        flight.finished.then(
            () => {
                if (target) landInCart(target);
                finish.current();
            },
            () => {} // cancelled by leaving the page
        );

        return () => running.forEach((a) => a.cancel());
    }, []);

    return createPortal(
        <div ref={root} aria-hidden className="pointer-events-none fixed inset-0 z-[9998] overflow-hidden">
            <div data-bx="veil-out" className="absolute inset-0">
                <div data-bx="veil" className="absolute inset-0 bg-background/90" />
            </div>
            <div className="absolute inset-0 grid place-items-center">
                <div data-bx="flight">
                    <div data-bx="scene" className="bx-scene">
                        <div data-bx="box" className="bx-box">
                            <div className="bx-face bx-floor" />
                            <div className="bx-face bx-wall bx-back" />
                            <div className="bx-face bx-wall bx-left" />
                            <div className="bx-face bx-wall bx-right" />
                            <div data-bx="pizza" className="bx-pizza">
                                <PizzaBuilder base={base} toppings={toppings} animate={false} className="size-full" />
                            </div>
                            <div className="bx-face bx-wall bx-front" />
                            <div data-bx="lid" className="bx-lid">
                                <div className="bx-face bx-lid-in" />
                                <div className="bx-face bx-lid-out">
                                    <span className="bx-stamp">
                                        <span className="text-4xl">🍕</span>
                                        بيتزا عزيز
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
