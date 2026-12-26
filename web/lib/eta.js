/**
 * How long delivery takes to an area, as the customer reads it. Same wording
 * as the server (backend/src/utils/eta.js), which stores it on each order.
 */
export const DEFAULT_ETA = '٣٠-٤٥ دقيقة';

const ar = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

export function etaText(zone) {
    const min = Number(zone?.eta_min);
    const max = Number(zone?.eta_max);
    if (min > 0 && max > 0) return min === max ? `${ar(min)} دقيقة` : `${ar(min)}-${ar(max)} دقيقة`;
    if (max > 0) return `لحد ${ar(max)} دقيقة`;
    return DEFAULT_ETA;
}
