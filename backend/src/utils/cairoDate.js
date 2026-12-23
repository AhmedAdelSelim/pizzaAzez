/**
 * Today's date in Egypt. The API runs on UTC servers, two hours behind Cairo,
 * so "today" read from the server clock is yesterday for the first two hours
 * of every Egyptian day.
 */
const FORMAT = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

/** @returns {{ year: number, month: number, day: number }} month is 1–12 */
function cairoToday(now = new Date()) {
    const parts = Object.fromEntries(FORMAT.formatToParts(now).map((p) => [p.type, p.value]));
    return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

module.exports = { cairoToday };
