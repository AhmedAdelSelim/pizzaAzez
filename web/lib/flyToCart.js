/**
 * The "into the cart" moment: toppings burst out of whatever was tapped, the
 * dish arcs across the screen into the cart tab, and the cart gives a little
 * jump as it lands.
 *
 * Purely decorative and fire-and-forget: built from throwaway fixed elements
 * animated with the Web Animations API, so it needs no React state and leaves
 * nothing behind. Skipped entirely for people who ask for reduced motion.
 */

import { reducedMotion } from '@/lib/motion';

const TOPPINGS = ['🍅', '🧀', '🌿', '🫒', '🍄', '🌶️', '🧅', '🥓'];

function centerOf(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function fixedLayer(x, y, size) {
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, {
        position: 'fixed',
        left: `${x - size / 2}px`,
        top: `${y - size / 2}px`,
        width: `${size}px`,
        height: `${size}px`,
        pointerEvents: 'none',
        zIndex: '9999',
    });
    document.body.append(el);
    return el;
}

/** Toppings flung outward from (x, y), then falling under "gravity". */
export function toppingBurst(x, y, count = 9) {
    if (typeof window === 'undefined' || reducedMotion()) return;
    for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const distance = 45 + Math.random() * 45;
        const dx = Math.cos(angle) * distance;
        const dy = Math.sin(angle) * distance;
        const el = fixedLayer(x, y, 24);
        Object.assign(el.style, { display: 'grid', placeItems: 'center', fontSize: '18px' });
        el.textContent = TOPPINGS[(i + Math.floor(Math.random() * TOPPINGS.length)) % TOPPINGS.length];
        const spin = (Math.random() - 0.5) * 540;
        el.animate(
            [
                { transform: 'translate(0, 0) scale(0.3) rotate(0deg)', opacity: 1 },
                { transform: `translate(${dx}px, ${dy}px) scale(1.1) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.45 },
                { transform: `translate(${dx * 1.15}px, ${dy + 70}px) scale(0.8) rotate(${spin}deg)`, opacity: 0 },
            ],
            { duration: 750 + Math.random() * 250, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' }
        ).finished.then(() => el.remove(), () => el.remove());
    }
}

/** The cart tab on screen (only one is shown; it carries data-cart-target). */
export function cartTarget() {
    return [...document.querySelectorAll('[data-cart-target]')].find((el) => el.getClientRects().length > 0);
}

/** The cart's little jump, and a few toppings, as something lands in it. */
export function landInCart(target) {
    const at = centerOf(target);
    target.animate(
        [
            { transform: 'scale(1) rotate(0deg)' },
            { transform: 'scale(1.35) rotate(-12deg)' },
            { transform: 'scale(0.9) rotate(8deg)' },
            { transform: 'scale(1.1) rotate(-4deg)' },
            { transform: 'scale(1) rotate(0deg)' },
        ],
        { duration: 550, easing: 'ease-out' }
    );
    toppingBurst(at.x, at.y - 6, 5);
}

/**
 * @param {Element} fromEl  what was tapped (the card photo or the button)
 * @param {object}  dish
 * @param {string}  [dish.image]  photo to fly, already loaded on the page
 * @param {string}  [dish.emoji]  fallback when the dish has no photo
 */
export function flyToCart(fromEl, { image, emoji = '🍕' } = {}) {
    if (typeof window === 'undefined' || !fromEl || reducedMotion()) return;

    const start = centerOf(fromEl);
    toppingBurst(start.x, start.y);

    const target = cartTarget();
    if (!target) return;
    const end = centerOf(target);
    const dx = end.x - start.x;
    const dy = end.y - start.y;

    // Two layers so the path is a true arc: the outer one slides across at an
    // even pace while the inner one rises then drops, like a tossed dough ball.
    const size = 56;
    const outer = fixedLayer(start.x, start.y, size);
    const inner = document.createElement('div');
    Object.assign(inner.style, {
        width: '100%',
        height: '100%',
        borderRadius: '9999px',
        display: 'grid',
        placeItems: 'center',
        fontSize: '34px',
        boxShadow: '0 10px 25px rgba(232, 93, 44, 0.55), 0 0 0 3px rgba(255, 255, 255, 0.9)',
        background: image ? `center / cover no-repeat url("${image.replace(/"/g, '%22')}")` : '#2d3561',
    });
    if (!image) inner.textContent = emoji;
    outer.append(inner);

    const duration = 900;
    const lift = Math.min(dy, 0) - 140;
    outer.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dx}px)` }], {
        duration,
        easing: 'cubic-bezier(0.45, 0, 0.55, 1)',
    });
    inner
        .animate(
            [
                { transform: 'translateY(0) scale(1) rotate(0deg)', easing: 'cubic-bezier(0.2, 0.8, 0.4, 1)' },
                { transform: `translateY(${lift}px) scale(1.15) rotate(200deg)`, offset: 0.42, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
                { transform: `translateY(${dy}px) scale(0.3) rotate(400deg)`, opacity: 0.85 },
            ],
            { duration }
        )
        .finished.then(
            () => {
                outer.remove();
                landInCart(target);
            },
            () => outer.remove()
        );
}
