/**
 * Egyptian phone numbers only.
 *
 * Whatever the customer types (spaces, dashes, Arabic digits ٠١٢, +20 / 0020 /
 * 20 in front), it is stored in one form, 01XXXXXXXXX, so the same number can
 * never be registered twice in two spellings.
 *
 * - Accounts need an Egyptian mobile: 010 / 011 / 012 / 015 + 8 digits.
 * - An order's contact number may also be an Egyptian landline
 *   (02 / 03 + 8 digits for Cairo and Alexandria, 0XX + 7 digits elsewhere).
 */
const MOBILE = /^01[0125][0-9]{8}$/;
const LANDLINE = /^0(?:[23][0-9]{8}|[4-9][0-9]{8})$/;

const MOBILE_MESSAGE = 'اكتب رقم موبايل مصري صحيح — 11 رقم بيبدأ بـ 010 أو 011 أو 012 أو 015';
const ANY_MESSAGE = 'اكتب رقم تليفون مصري صحيح — موبايل (010 / 011 / 012 / 015) أو أرضي بكود المحافظة';

/** Arabic and Persian digits → 0-9, and drop spaces, dashes, dots and brackets. */
function clean(raw) {
    return String(raw ?? '')
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
        .replace(/[\s\-.()\u200e\u200f]/g, '')
        .trim();
}

/** The number in its stored form (0…), or null if it isn't an Egyptian number. */
function normalizeEgyptPhone(raw) {
    let n = clean(raw);
    if (n.startsWith('+')) n = n.slice(1);
    if (n.startsWith('0020')) n = n.slice(4);
    else if (n.startsWith('20') && n.length >= 11) n = n.slice(2);
    if (!/^[0-9]+$/.test(n)) return null;
    if (!n.startsWith('0')) n = `0${n}`;
    return MOBILE.test(n) || LANDLINE.test(n) ? n : null;
}

/**
 * Check a phone number. `landline: true` also accepts Egyptian landlines
 * (order contact numbers); otherwise only a mobile (accounts).
 */
function validatePhone(raw, { landline = false } = {}) {
    if (!clean(raw)) return { ok: false, message: 'لازم تكتب رقم التليفون' };
    const value = normalizeEgyptPhone(raw);
    if (!value || (!landline && !MOBILE.test(value))) {
        return { ok: false, message: landline ? ANY_MESSAGE : MOBILE_MESSAGE };
    }
    return { ok: true, value };
}

/**
 * The spellings an existing account might be stored under, for signing in:
 * the normal form first, then older ones saved with the country code.
 */
function loginCandidates(raw) {
    const typed = clean(raw);
    const normal = normalizeEgyptPhone(raw);
    const out = new Set();
    if (normal) {
        out.add(normal);
        out.add(`20${normal.slice(1)}`);
        out.add(`+20${normal.slice(1)}`);
    }
    if (typed) out.add(typed);
    // Only plain numbers go into the lookup, never other typed characters.
    return [...out].filter((p) => /^\+?[0-9]{6,15}$/.test(p));
}

module.exports = { validatePhone, normalizeEgyptPhone, loginCandidates, MOBILE };
