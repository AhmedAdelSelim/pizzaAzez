/**
 * Phone numbers are stored with English digits only, so the same number can
 * never be registered twice in two scripts (٠١٠… and 010…).
 */
const PHONE_PATTERN = /^[0-9]{8,15}$/;

function validatePhone(raw) {
    const value = String(raw ?? '').trim();
    if (!value) return { ok: false, message: 'لازم تكتب رقم التليفون' };
    if (!PHONE_PATTERN.test(value)) {
        return { ok: false, message: 'رقم التليفون لازم يكون أرقام إنجليزي بس (0-9)' };
    }
    return { ok: true, value };
}

module.exports = { validatePhone, PHONE_PATTERN };
