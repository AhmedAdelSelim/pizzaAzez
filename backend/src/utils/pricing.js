/**
 * Server-side prices for an order. The customer's browser sends what is in the
 * cart; every price is looked up here again, so a tampered request cannot
 * change what the order costs.
 *
 * KEEP IN SYNC with the website:
 *   - toppings  → web/lib/toppings.js
 *   - combos    → web/lib/restaurant.js (COMBO_OPTIONS)
 *   - free delivery thresholds → web/lib/restaurant.js
 *   - birthday percent → backend/src/services/loyaltyService.js
 */

const SAVORY = {
    cheese: { label: 'موتزاريلا زيادة', price: 20 },
    cheddar: { label: 'شيدر', price: 20 },
    pepperoni: { label: 'ببروني', price: 25 },
    sausage: { label: 'سجق', price: 25 },
    mushroom: { label: 'مشروم', price: 15 },
    olive: { label: 'زيتون', price: 10 },
    pepper: { label: 'فلفل ألوان', price: 10 },
    tomato: { label: 'طماطم', price: 10 },
    onion: { label: 'بصل', price: 5 },
    corn: { label: 'ذرة', price: 10 },
    jalapeno: { label: 'هالابينو', price: 10 },
};

const SWEET = {
    nutella: { label: 'نوتيلا زيادة', price: 20 },
    lotus: { label: 'لوتس', price: 20 },
    nuts: { label: 'مكسرات', price: 25 },
    honey: { label: 'عسل', price: 10 },
    cream: { label: 'قشطة', price: 15 },
    banana: { label: 'موز', price: 10 },
};

/** Category id → the toppings it may carry. */
const TOPPINGS_BY_CATEGORY = { 6: SAVORY, 7: SAVORY, 8: SWEET };

/** "Complete your meal" add-ons, added to the cart as `combo-<id>`. */
const COMBOS = {
    drink: { label: 'مشروب غازي', price: 15 },
    fries: { label: 'بطاطس مقلية', price: 20 },
    coleslaw: { label: 'كولسلو', price: 12 },
    dessert: { label: 'كيكة الشوكولاتة', price: 25 },
};

/** Delivery is free once the food reaches this; VIP members much sooner. */
const FREE_DELIVERY_OVER = 1000;
const VIP_FREE_DELIVERY_OVER = 100;
const MAX_LINES = 50;
const MAX_QUANTITY = 99;

const sizeName = (size) => (size && typeof size === 'object' ? size.name : size) || null;

/**
 * Re-prices every cart line from the menu.
 * @param {Array} lines   cart lines as the client sent them
 * @param {Map} menuById  menu item id → menu row
 * @returns {{ items: Array, subtotal: number }}
 */
function priceLines(lines, menuById) {
    if (!Array.isArray(lines) || lines.length === 0) throw new Error('مفيش أصناف في الطلب');
    if (lines.length > MAX_LINES) throw new Error('الطلب فيه أصناف كتير قوي');

    const items = lines.map((line) => {
        const quantity = Math.floor(Number(line?.quantity));
        if (!(quantity >= 1 && quantity <= MAX_QUANTITY)) throw new Error('الكمية مش صحيحة');
        const id = String(line?.id ?? '');

        if (id.startsWith('combo-')) {
            const combo = COMBOS[id.slice('combo-'.length)];
            if (!combo) throw new Error('فيه صنف في السلة مش موجود، شيله وجرّب تاني');
            return { id, name: combo.label, price: combo.price, quantity, selectedSize: null, selectedExtras: [] };
        }

        const item = menuById.get(id);
        if (!item) throw new Error('فيه صنف في السلة مش موجود في المنيو دلوقتي، شيله وجرّب تاني');
        if (item.is_available === false) throw new Error(`${item.name} مش متاح دلوقتي، شيله من السلة وجرّب تاني`);

        let base;
        const wantedSize = sizeName(line.selectedSize);
        if (Array.isArray(item.sizes) && item.sizes.length > 0) {
            const size = item.sizes.find((s) => s.name === wantedSize);
            if (!size) throw new Error(`اختار حجم ${item.name} تاني من صفحة الصنف`);
            base = Number(size.price) || 0;
        } else {
            base = Number(item.price) || 0;
        }

        // Toppings for pizza and feteer, priced from the server's own list.
        const allowed = TOPPINGS_BY_CATEGORY[item.category_id] || {};
        const toppings = [...new Set(Array.isArray(line.toppings) ? line.toppings.map(String) : [])].filter(
            (t) => allowed[t]
        );
        let extras = toppings.map((t) => allowed[t].label);
        let extrasPrice = toppings.reduce((sum, t) => sum + allowed[t].price, 0);
        // Free extras configured on the item itself (no price).
        if (toppings.length === 0 && Array.isArray(item.extras) && Array.isArray(line.selectedExtras)) {
            extras = line.selectedExtras.filter((e) => item.extras.includes(e));
            extrasPrice = 0;
        }

        return {
            id: item.id,
            name: item.name,
            price: base + extrasPrice,
            quantity,
            selectedSize: wantedSize && item.sizes?.length ? wantedSize : null,
            selectedExtras: extras,
            toppings,
            category_id: item.category_id,
            image: item.image || null,
        };
    });

    const subtotal = items.reduce((sum, line) => sum + line.price * line.quantity, 0);
    return { items, subtotal };
}

function couponDiscount(coupon, subtotal) {
    if (!coupon) return 0;
    const value = Number(coupon.value) || 0;
    const raw = coupon.type === 'percentage' ? (subtotal * value) / 100 : value;
    return Math.min(Math.max(0, raw), subtotal);
}

function deliveryFeeFor(zone, subtotal, { vip = false } = {}) {
    if (!zone) return 0;
    const freeFrom = vip ? VIP_FREE_DELIVERY_OVER : FREE_DELIVERY_OVER;
    return subtotal >= freeFrom ? 0 : Number(zone.price) || 0;
}

const round2 = (n) => Math.round(n * 100) / 100;

module.exports = { priceLines, couponDiscount, deliveryFeeFor, round2, COMBOS, TOPPINGS_BY_CATEGORY };
