/**
 * Normalizes Arabic text for more flexible searching.
 * Handles common variations like Alef types, Teh Marbuta, and Yaa.
 */
export const normalizeArabic = (text) => {
    if (!text) return '';
    return String(text)
        .toLowerCase()
        // Remove accents (Tashkeel)
        .replace(/[ً-ْ]/g, '')
        // Normalize Alef
        .replace(/[أإآ]/g, 'ا')
        // Normalize Teh Marbuta
        .replace(/ة/g, 'ه')
        // Normalize Yaa
        .replace(/ى/g, 'ي')
        .trim();
};

/** Searches a list of items based on a query string and target fields. */
export const searchFilter = (items, query, fields = ['name', 'description']) => {
    if (!query) return items;
    const normalizedQuery = normalizeArabic(query);

    return items.filter(item =>
        fields.some(field => {
            const value = item[field];
            if (!value) return false;
            return normalizeArabic(String(value)).includes(normalizedQuery);
        })
    );
};

/** Fallback emoji per category, matching the RN card components. */
const CATEGORY_EMOJI = {
    1: '🧀', 2: '🍗', 3: '🥩', 4: '🌯', 5: '🔥',
    6: '🍕', 7: '🥧', 8: '🍫', 9: '🥟', 10: '🍟',
};

export function itemEmoji(item) {
    return (
        item?.categoryIcon ||
        CATEGORY_EMOJI[item?.category_id ?? item?.categoryId] ||
        '🍕'
    );
}

/** Joins conditional class names. */
export function cx(...classes) {
    return classes.filter(Boolean).join(' ');
}

/** Egyptian-pound formatting used across the UI. */
export function egp(value) {
    return `${Math.round(Number(value) || 0)} ج.م`;
}

/**
 * A phone number as typed, reduced to English digits: Arabic-Indic and
 * Persian digits are converted, anything else dropped. Phones are stored this
 * way so one number can't be registered twice in two scripts.
 */
export function englishDigits(value) {
    return String(value ?? '')
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
        .replace(/[^0-9]/g, '');
}

/** Same rules as the API: letters of any language, digits, spaces, _ and . */
export const USERNAME_PATTERN = /^[\p{L}\p{M}\p{N}_. ]{3,20}$/u;

/** Earliest date a birthday picker will accept. */
export const MIN_BIRTHDAY = '1900-01-01';

/**
 * Today as YYYY-MM-DD in Africa/Cairo, for capping a birthday picker.
 *
 * Local rather than UTC so the cap doesn't read as "yesterday" for a couple of
 * hours each night. Returns a stable string, so it is safe as a
 * `useClientSnapshot` getter.
 */
export function todayISO() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Cairo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

/**
 * "قصة" / "قصص" agreeing with the count.
 *
 * Arabic counts 3–10 take the plural; 1, 2 and 11+ take the singular.
 */
export function storyCount(n) {
    const count = Number(n) || 0;
    return `${count} ${count >= 3 && count <= 10 ? 'قصص' : 'قصة'}`;
}

/**
 * Orders, most recent first. `created_at` carries the time; orders placed
 * before it existed only have their day (`date`) and fall back to that.
 */
export function newestFirst(orders) {
    const when = (o) => Date.parse(o?.created_at || o?.date) || 0;
    return [...(orders || [])].sort((a, b) => when(b) - when(a));
}

/**
 * Egyptian Arabic count + noun: 1 → "ساعة", 2 → "ساعتين", 3–10 → "3 ساعات",
 * 11+ → "11 ساعة". `forms` = [one, two, plural].
 */
function countWord(n, [one, two, plural]) {
    if (n === 1) return one;
    if (n === 2) return two;
    return `${n} ${n >= 3 && n <= 10 ? plural : one}`;
}

const CAIRO_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' });
const cairoDayNumber = (d) => Math.floor(Date.parse(CAIRO_DAY.format(d)) / 86400000);

/**
 * How long ago, the way people say it: "دلوقتي", "من 5 دقايق", "من ساعتين",
 * "امبارح", "من 3 أيام", "من أسبوعين", "من شهرين", "من سنة". Days are counted
 * on the Cairo calendar, so "امبارح" means yesterday in Egypt.
 */
export function timeAgo(value, now = Date.now()) {
    const then = new Date(value);
    if (Number.isNaN(then.getTime())) return '';
    const seconds = Math.max(0, (now - then.getTime()) / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (minutes < 1) return 'دلوقتي';
    if (minutes < 60) return `من ${countWord(minutes, ['دقيقة', 'دقيقتين', 'دقايق'])}`;
    if (hours < 24) return `من ${countWord(hours, ['ساعة', 'ساعتين', 'ساعات'])}`;

    const days = Math.max(1, cairoDayNumber(new Date(now)) - cairoDayNumber(then));
    if (days === 1) return 'امبارح';
    if (days < 7) return `من ${countWord(days, ['يوم', 'يومين', 'أيام'])}`;
    if (days < 30) return `من ${countWord(Math.floor(days / 7), ['أسبوع', 'أسبوعين', 'أسابيع'])}`;
    if (days < 365) return `من ${countWord(Math.floor(days / 30), ['شهر', 'شهرين', 'شهور'])}`;
    return `من ${countWord(Math.floor(days / 365), ['سنة', 'سنتين', 'سنين'])}`;
}

/** The full date and time in Egypt, for a tooltip next to timeAgo(). */
export function fullDateTime(value) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('ar-EG-u-nu-latn', {
        timeZone: 'Africa/Cairo',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}
