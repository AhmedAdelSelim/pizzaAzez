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

const CLOCK = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});

/** Minutes since midnight in Egypt right now (0–1439). */
function cairoMinutes(now = new Date()) {
    const parts = Object.fromEntries(CLOCK.formatToParts(now).map((p) => [p.type, p.value]));
    return (Number(parts.hour) % 24) * 60 + Number(parts.minute);
}

module.exports = { cairoToday, cairoMinutes };
