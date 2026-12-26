/**
 * How long delivery takes to an area, as the customer reads it.
 * Areas with no time set get the shop's usual estimate.
 */
const DEFAULT_ETA = '٣٠-٤٥ دقيقة';

const toArabicDigits = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

function etaText(zone) {
    const min = Number(zone?.eta_min);
    const max = Number(zone?.eta_max);
    if (min > 0 && max > 0) {
        return min === max ? `${toArabicDigits(min)} دقيقة` : `${toArabicDigits(min)}-${toArabicDigits(max)} دقيقة`;
    }
    if (max > 0) return `لحد ${toArabicDigits(max)} دقيقة`;
    return DEFAULT_ETA;
}

/** Check the minutes an admin typed for an area; null clears them. */
function cleanEta(value, label) {
    if (value === '' || value == null) return null;
    const n = Math.round(Number(value));
    if (!(n >= 5 && n <= 240)) throw new Error(`${label} لازم يكون بين ٥ و ٢٤٠ دقيقة`);
    return n;
}

module.exports = { etaText, cleanEta, DEFAULT_ETA };
