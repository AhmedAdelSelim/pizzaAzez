/**
 * Egyptian phone numbers only; the same rules as the server
 * (backend/src/utils/phone.js), checked here first so the customer sees the
 * problem before sending. Stored form: 01XXXXXXXXX.
 */
const MOBILE = /^01[0125][0-9]{8}$/;
const LANDLINE = /^0(?:[23][0-9]{8}|[4-9][0-9]{8})$/;

export const MOBILE_MESSAGE = 'اكتب رقم موبايل مصري صحيح — 11 رقم بيبدأ بـ 010 أو 011 أو 012 أو 015';
export const ANY_PHONE_MESSAGE = 'اكتب رقم تليفون مصري صحيح — موبايل (010 / 011 / 012 / 015) أو أرضي بكود المحافظة';

/** 01…, +20 1…, 0020 1…, ٠١… → 01…; null if it isn't an Egyptian number. */
export function normalizeEgyptPhone(raw) {
    let n = String(raw ?? '')
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
        .replace(/[^0-9]/g, '');
    if (n.startsWith('0020')) n = n.slice(4);
    else if (n.startsWith('20') && n.length >= 11) n = n.slice(2);
    if (!n) return null;
    if (!n.startsWith('0')) n = `0${n}`;
    return MOBILE.test(n) || LANDLINE.test(n) ? n : null;
}

/** { ok, value } or { ok: false, message }. `landline` also allows home numbers (orders). */
export function checkPhone(raw, { landline = false } = {}) {
    if (!String(raw ?? '').trim()) return { ok: false, message: 'اكتب رقم التليفون' };
    const value = normalizeEgyptPhone(raw);
    if (!value || (!landline && !MOBILE.test(value))) {
        return { ok: false, message: landline ? ANY_PHONE_MESSAGE : MOBILE_MESSAGE };
    }
    return { ok: true, value };
}
