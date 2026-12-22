/**
 * Username rules.
 *
 * Any language: letters of any script, digits, spaces, underscore and dot,
 * 3–20 characters. Uniqueness is still enforced (case-insensitively) by the
 * caller and the database index.
 */
const USERNAME_PATTERN = /^[\p{L}\p{M}\p{N}_. ]+$/u;

const MIN_LENGTH = 3;
const MAX_LENGTH = 20;

/** Names nobody should be able to claim. */
const RESERVED = new Set([
    'admin', 'administrator', 'root', 'support', 'help', 'system',
    'pizzaazez', 'azez', 'moderator', 'staff', 'owner', 'null', 'undefined',
    'ادمن', 'الادارة', 'الإدارة', 'المدير', 'الدعم', 'بيتزا عزيز',
]);

/**
 * @returns {{ ok: boolean, value?: string, message?: string }}
 *          `value` is the trimmed username with inner spaces collapsed.
 */
function validateUsername(raw) {
    const value = String(raw ?? '').trim().replace(/\s+/g, ' ');

    if (!value) return { ok: false, message: 'لازم تكتب اسم المستخدم' };
    const length = [...value].length;
    if (length < MIN_LENGTH || length > MAX_LENGTH) {
        return { ok: false, message: `اسم المستخدم لازم يكون من ${MIN_LENGTH} لـ${MAX_LENGTH} حرف` };
    }
    if (!USERNAME_PATTERN.test(value)) {
        return {
            ok: false,
            message: 'اسم المستخدم يكون حروف (عربي أو إنجليزي) وأرقام و _ . بس',
        };
    }
    if (RESERVED.has(value.toLowerCase())) {
        return { ok: false, message: 'اسم المستخدم مش متاح' };
    }
    return { ok: true, value };
}

module.exports = { validateUsername, USERNAME_PATTERN, MIN_LENGTH, MAX_LENGTH, RESERVED };
