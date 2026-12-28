/**
 * Toppings a customer can add on top of a pizza or a feteer.
 *
 * The admin edits the list (names, prices, a price per size, hidden or not)
 * from /admin/toppings; the server keeps it and charges from it. This module
 * holds the list the site shows: the built-in one until the server's arrives
 * (loadToppings), then the server's. Components that show toppings or prices
 * call useToppings() so they redraw when it arrives or changes.
 *
 * Built-in toppings are drawn on the live preview (components/PizzaBuilder)
 * by `shape`; ones the admin adds have no shape and are drawn as their emoji.
 */
import { useSyncExternalStore } from 'react';
import api from '@/lib/api';
import { normalizeArabic } from '@/lib/utils';

export const TOPPING_SIZES = ['S', 'M', 'L', 'XL'];

/** Same as the server's built-in list (backend/src/utils/toppings.js). */
export const DEFAULT_TOPPINGS = {
    savory: [
        { id: 'cheese', label: 'موتزاريلا زيادة', price: 20, emoji: '🧀', shape: 'cheese' },
        { id: 'cheddar', label: 'شيدر', price: 20, emoji: '🟠', shape: 'cheddar' },
        { id: 'pepperoni', label: 'ببروني', price: 25, emoji: '🍕', shape: 'pepperoni' },
        { id: 'sausage', label: 'سجق', price: 25, emoji: '🌭', shape: 'sausage' },
        { id: 'mushroom', label: 'مشروم', price: 15, emoji: '🍄', shape: 'mushroom' },
        { id: 'olive', label: 'زيتون', price: 10, emoji: '🫒', shape: 'olive' },
        { id: 'pepper', label: 'فلفل ألوان', price: 10, emoji: '🫑', shape: 'pepper' },
        { id: 'tomato', label: 'طماطم', price: 10, emoji: '🍅', shape: 'tomato' },
        { id: 'onion', label: 'بصل', price: 5, emoji: '🧅', shape: 'onion' },
        { id: 'corn', label: 'ذرة', price: 10, emoji: '🌽', shape: 'corn' },
        { id: 'jalapeno', label: 'هالابينو', price: 10, emoji: '🌶️', shape: 'jalapeno' },
    ],
    sweet: [
        { id: 'nutella', label: 'نوتيلا زيادة', price: 20, emoji: '🍫', shape: 'nutella' },
        { id: 'lotus', label: 'لوتس', price: 20, emoji: '🍪', shape: 'lotus' },
        { id: 'nuts', label: 'مكسرات', price: 25, emoji: '🥜', shape: 'nuts' },
        { id: 'honey', label: 'عسل', price: 10, emoji: '🍯', shape: 'honey' },
        { id: 'cream', label: 'قشطة', price: 15, emoji: '🥛', shape: 'cream' },
        { id: 'banana', label: 'موز', price: 10, emoji: '🍌', shape: 'banana' },
    ],
};

/** Category id → what the preview draws and which group of toppings it offers. */
const BY_CATEGORY = {
    6: { base: 'pizza', title: 'زوّد على البيتزا', group: 'savory' },
    7: { base: 'feteer', title: 'زوّد على الفطيرة', group: 'savory' },
    8: { base: 'sweet', title: 'زوّد على الفطيرة', group: 'sweet' },
};

let current = DEFAULT_TOPPINGS;
let loaded = false;
let version = 0;
const listeners = new Set();

function publish(next, isLoaded) {
    current = next;
    loaded = isLoaded;
    version++;
    listeners.forEach((fn) => fn());
}

/** Use the list the server sent (or the admin just saved). */
export function setToppings(next) {
    if (next && typeof next === 'object') {
        publish({ savory: next.savory || [], sweet: next.sweet || [] }, true);
    }
}

let loading = null;
/** Fetch the server's list once per visit; the built-in one shows meanwhile. */
export function loadToppings() {
    if (!loading) {
        loading = api
            .getToppings()
            .then((data) => setToppings(data?.toppings))
            .catch(() => {
                // Keep the built-in list; allow another try later.
                loading = null;
                publish(current, true);
            });
    }
    return loading;
}

const subscribe = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
};

/**
 * Redraw when the toppings list arrives or changes. `loaded` says whether
 * the server's list has arrived (prices may still change until then).
 */
export function useToppings() {
    useSyncExternalStore(
        subscribe,
        () => version,
        () => 0
    );
    return { toppings: current, loaded };
}

export const toppingsLoaded = () => loaded;

/** The builder setup for an item, or null when it takes no toppings. */
export function builderFor(item) {
    const categoryId = item?.category_id ?? item?.categoryId;
    const setup = BY_CATEGORY[categoryId];
    if (!setup) return null;
    const toppings = (current[setup.group] || []).filter((t) => t.available !== false);
    return { base: setup.base, title: setup.title, toppings };
}

// Words in a pizza's name, description or ingredients → toppings to draw on it.
const SIGNATURE = [
    [['ببروني', 'بيبروني'], ['pepperoni']],
    [['لحوم', 'كفته', 'سجق', 'سوسيس'], ['sausage']],
    [['خضروات', 'خضار'], ['pepper', 'olive', 'tomato']],
    [['مارمريتا', 'مارجريتا', 'مارغريتا'], ['cheese', 'tomato']],
    [['شيدر'], ['cheddar']],
    [['مشروم'], ['mushroom']],
    [['زيتون'], ['olive']],
    [['فلفل'], ['pepper']],
    [['بصل'], ['onion']],
    [['ذره'], ['corn']],
    [['هالابينو'], ['jalapeno']],
];

/**
 * Toppings that make the drawn pizza look like this item. Only a picture:
 * they are not selected, charged or sent with an order.
 */
export function signatureToppings(item) {
    const text = normalizeArabic([item?.name, item?.description, item?.ingredients].flat().filter(Boolean).join(' '));
    const ids = SIGNATURE.filter(([words]) => words.some((w) => text.includes(w))).flatMap(([, t]) => t);
    return [...new Set(['cheese', ...ids])];
}

/** Any topping by id, hidden ones included (so old cart lines still read right). */
export function toppingById(id) {
    return current.savory.find((t) => t.id === id) || current.sweet.find((t) => t.id === id) || null;
}

/** What one topping costs on an item of this size (S/M/L/XL, or none). */
export function toppingPrice(topping, sizeName) {
    const own = sizeName ? topping?.prices?.[sizeName] : undefined;
    return Number(own ?? topping?.price) || 0;
}

/** Total for these toppings on one item; hidden ones cost nothing (the server drops them). */
export function toppingsTotal(ids = [], sizeName = null) {
    return ids.reduce((sum, id) => {
        const t = toppingById(id);
        return t && t.available !== false ? sum + toppingPrice(t, sizeName) : sum;
    }, 0);
}
