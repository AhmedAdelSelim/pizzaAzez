/**
 * Toppings a customer can add to a pizza or a feteer.
 *
 * The admin edits them from the admin panel (saved in app_settings.toppings);
 * until then, or if that is missing, the built-in list below is used. The
 * website shows whatever GET /api/toppings returns, and the server charges
 * from the same list, so a price changes in one place.
 *
 * A topping has one price, and may have its own price per size
 * (`prices: { S, M, L, XL }`); a size with no price of its own uses `price`.
 * `shape` is what the live preview draws; toppings the admin adds have none
 * and are drawn as their emoji.
 */

const SIZES = ['S', 'M', 'L', 'XL'];
const GROUPS = ['savory', 'sweet'];
const MAX_PER_GROUP = 30;

const DEFAULT_TOPPINGS = {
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

/** The shapes the preview knows how to draw. */
const SHAPES = new Set(Object.values(DEFAULT_TOPPINGS).flat().map((t) => t.shape));

/** Category id → which group of toppings it offers. */
const GROUP_BY_CATEGORY = { 6: 'savory', 7: 'savory', 8: 'sweet' };

const money = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 && n <= 1000 ? Math.round(n * 100) / 100 : null;
};

/**
 * Check and clean a toppings list sent by the admin. Throws a message the
 * admin can act on; returns the list as it will be stored.
 */
function normalizeToppings(input) {
    if (!input || typeof input !== 'object') throw new Error('بيانات الإضافات مش مظبوطة');
    const seenIds = new Set();
    const out = {};
    for (const group of GROUPS) {
        const list = Array.isArray(input[group]) ? input[group] : [];
        if (list.length > MAX_PER_GROUP) throw new Error(`أقصى عدد ${MAX_PER_GROUP} إضافة في كل نوع`);
        const seenLabels = new Set();
        out[group] = list.map((t, i) => {
            const label = String(t?.label ?? '').trim().slice(0, 30);
            if (!label) throw new Error(`اكتب اسم الإضافة رقم ${i + 1}`);
            if (seenLabels.has(label)) throw new Error(`في إضافتين بنفس الاسم: ${label}`);
            seenLabels.add(label);

            const price = money(t?.price);
            if (price == null) throw new Error(`سعر "${label}" مش مظبوط`);
            const prices = {};
            for (const size of SIZES) {
                const raw = t?.prices?.[size];
                if (raw === '' || raw == null) continue;
                const p = money(raw);
                if (p == null) throw new Error(`سعر "${label}" لحجم ${size} مش مظبوط`);
                prices[size] = p;
            }

            let id = /^[a-z0-9_-]{1,30}$/i.test(String(t?.id || '')) ? String(t.id) : null;
            if (!id || seenIds.has(id)) id = `t${Date.now().toString(36)}${group[0]}${i}`;
            seenIds.add(id);

            const emoji = String(t?.emoji ?? '').trim().slice(0, 8) || '✨';
            const shape = SHAPES.has(t?.shape) ? t.shape : null;
            return {
                id,
                label,
                price,
                ...(Object.keys(prices).length ? { prices } : {}),
                emoji,
                ...(shape ? { shape } : {}),
                available: t?.available !== false,
            };
        });
    }
    return out;
}

/** The stored list if it is usable, else the built-in one. */
function effectiveToppings(stored) {
    if (stored && typeof stored === 'object') {
        try {
            return normalizeToppings(stored);
        } catch {
            // A broken saved list must never stop orders; fall back.
        }
    }
    return DEFAULT_TOPPINGS;
}

/** What one topping costs on an item of this size. */
function toppingPrice(topping, sizeName) {
    const own = sizeName ? topping?.prices?.[sizeName] : undefined;
    return Number(own ?? topping?.price) || 0;
}

/** The toppings an item of this category may carry, by id (available ones only). */
function toppingsForCategory(config, categoryId) {
    const group = GROUP_BY_CATEGORY[categoryId];
    const list = group ? config?.[group] || [] : [];
    return new Map(list.filter((t) => t.available !== false).map((t) => [t.id, t]));
}

module.exports = {
    DEFAULT_TOPPINGS,
    GROUP_BY_CATEGORY,
    SIZES,
    normalizeToppings,
    effectiveToppings,
    toppingPrice,
    toppingsForCategory,
};
