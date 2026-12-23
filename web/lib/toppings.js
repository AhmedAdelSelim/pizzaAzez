/**
 * Toppings a customer can add on top of a pizza or a feteer. Each one is also
 * drawn onto the live preview (components/PizzaBuilder), keyed by `shape`.
 *
 * Prices are per piece, the same for every size. Edit them here AND in
 * backend/src/utils/pricing.js — the server charges its own copy.
 */

const SAVORY = [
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
];

const SWEET = [
    { id: 'nutella', label: 'نوتيلا زيادة', price: 20, emoji: '🍫', shape: 'nutella' },
    { id: 'lotus', label: 'لوتس', price: 20, emoji: '🍪', shape: 'lotus' },
    { id: 'nuts', label: 'مكسرات', price: 25, emoji: '🥜', shape: 'nuts' },
    { id: 'honey', label: 'عسل', price: 10, emoji: '🍯', shape: 'honey' },
    { id: 'cream', label: 'قشطة', price: 15, emoji: '🥛', shape: 'cream' },
    { id: 'banana', label: 'موز', price: 10, emoji: '🍌', shape: 'banana' },
];

/** Category id → what the preview draws and which toppings it offers. */
const BY_CATEGORY = {
    6: { base: 'pizza', title: 'زوّد على البيتزا', toppings: SAVORY },
    7: { base: 'feteer', title: 'زوّد على الفطيرة', toppings: SAVORY },
    8: { base: 'sweet', title: 'زوّد على الفطيرة', toppings: SWEET },
};

/** The builder setup for an item, or null when it takes no toppings. */
export function builderFor(item) {
    const categoryId = item?.category_id ?? item?.categoryId;
    return BY_CATEGORY[categoryId] || null;
}

const ALL = [...SAVORY, ...SWEET];

export function toppingById(id) {
    return ALL.find((t) => t.id === id) || null;
}

export function toppingsTotal(ids = []) {
    return ids.reduce((sum, id) => sum + (toppingById(id)?.price || 0), 0);
}
