const { getDb } = require('../config/db');
const sseService = require('./sseService');

/**
 * Opening hours. Customers can browse at any time but can only place an order
 * while the shop is open; orders the admin enters are never blocked.
 *
 * Which hours apply on a given day (Cairo calendar), first match wins:
 *   1. Ramadan (Hijri month 9) and Ramadan hours are set → those
 *   2. that weekday has its own rule → closed all day, or its own hours
 *   3. the normal daily hours → or open all day if none are set
 * A window may run past midnight (12:00 → 02:00): it belongs to the day it
 * opens on, so Thursday's late hours still count at 1 am on Friday.
 */

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const toMinutes = (hhmm) => {
    const m = TIME.exec(hhmm || '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

const DEFAULTS = {
    opens_at: null,
    closes_at: null,
    force_closed: false,
    theme: 'classic',
    weekly_hours: {},
    ramadan_hours: null,
    auto_ramadan: false,
    printers: [],
};

// Keep in step with web/lib/themes.js.
const THEME_IDS = [
    'classic', 'ramadan', 'italian', 'ember', 'sea', 'choco', 'neon',
    'cream', 'mint', 'summer', 'berry',
];

const MAX_PRINTERS = 6;
const PAPERS = ['58', '80', 'a4'];
const TICKETS = ['kitchen', 'receipt'];

const WEEKDAYS_AR = ['الحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const DAY_MS = 86400000;

const CAIRO = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});
// Umm al-Qura calendar; Egypt's moon sighting can differ from it by a day.
const HIJRI = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
    timeZone: 'Africa/Cairo',
    month: 'numeric',
    day: 'numeric',
});

/** Weekday, minutes since midnight and Hijri month/day, all in Cairo. */
function cairoInfo(date) {
    const p = Object.fromEntries(CAIRO.formatToParts(date).map((x) => [x.type, x.value]));
    const h = Object.fromEntries(HIJRI.formatToParts(date).map((x) => [x.type, x.value]));
    return {
        weekday: WEEKDAY_INDEX[p.weekday],
        minutes: (Number(p.hour) % 24) * 60 + Number(p.minute),
        hijriMonth: Number(h.month),
        hijriDay: Number(h.day),
    };
}

const isRamadan = (info) => info.hijriMonth === 9;
/** Ramadan plus the three days of Eid al-Fitr: when the festive theme shows. */
const isRamadanSeason = (info) => info.hijriMonth === 9 || (info.hijriMonth === 10 && info.hijriDay <= 3);

const validWindow = (w) => {
    const o = toMinutes(w?.opens);
    const c = toMinutes(w?.closes);
    return o != null && c != null && o !== c ? { opens: o, closes: c } : null;
};

/** 'all' (open all day), null (closed all day) or { opens, closes } in minutes. */
function windowFor(settings, info) {
    if (isRamadan(info)) {
        const ramadan = validWindow(settings.ramadan_hours);
        if (ramadan) return ramadan;
    }
    const day = (settings.weekly_hours || {})[String(info.weekday)];
    if (day?.closed) return null;
    const own = validWindow(day);
    if (own) return own;
    return validWindow({ opens: settings.opens_at, closes: settings.closes_at }) || 'all';
}

const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

class StoreHoursService {
    async getSettings() {
        const { data, error } = await getDb().from('app_settings').select('*').eq('id', 1).maybeSingle();
        if (error) {
            // No settings table yet: never block orders.
            console.error('store hours unavailable:', error.message);
            return DEFAULTS;
        }
        return { ...DEFAULTS, ...(data || {}) };
    }

    /** Is the shop taking orders right now, when it opens next, and the theme to show. */
    statusFrom(rawSettings, now = new Date()) {
        const settings = { ...DEFAULTS, ...rawSettings };
        const today = cairoInfo(now);
        const yesterday = cairoInfo(new Date(now.getTime() - DAY_MS));
        const t = today.minutes;

        const win = windowFor(settings, today);
        const prev = windowFor(settings, yesterday);
        let withinHours;
        let closesAt = null;
        if (win === 'all') {
            withinHours = true;
        } else if (prev && prev !== 'all' && prev.opens > prev.closes && t < prev.closes) {
            // Still inside yesterday's late-night window.
            withinHours = true;
            closesAt = hhmm(prev.closes);
        } else if (win) {
            withinHours = win.opens < win.closes ? t >= win.opens && t < win.closes : t >= win.opens;
            if (withinHours) closesAt = hhmm(win.closes);
        } else {
            withinHours = false;
        }

        // The next time the doors open, looking up to a week ahead.
        let next = null;
        if (!withinHours) {
            for (let d = 0; d <= 7 && !next; d++) {
                const info = d === 0 ? today : cairoInfo(new Date(now.getTime() + d * DAY_MS));
                const w = windowFor(settings, info);
                if (w === 'all' && d > 0) next = { at: '00:00', d, weekday: info.weekday };
                else if (w && w !== 'all' && (d > 0 || w.opens > t)) next = { at: hhmm(w.opens), d, weekday: info.weekday };
            }
        }

        const baseTheme = THEME_IDS.includes(settings.theme) ? settings.theme : 'classic';
        const autoRamadan = Boolean(settings.auto_ramadan);
        return {
            open: !settings.force_closed && withinHours,
            forceClosed: Boolean(settings.force_closed),
            // When closed: the next opening time and which day it falls on
            // ('' today, 'بكرة', or 'يوم الجمعة').
            opensAt: next?.at || null,
            opensDay: !next ? '' : next.d === 0 ? '' : next.d === 1 ? 'بكرة' : `يوم ${WEEKDAYS_AR[next.weekday]}`,
            closesAt,
            ramadan: isRamadan(today),
            // The customer site's colours ride along, so one request covers both.
            theme: autoRamadan && isRamadanSeason(today) ? 'ramadan' : baseTheme,
            baseTheme,
            autoRamadan,
        };
    }

    async getStatus() {
        return this.statusFrom(await this.getSettings());
    }

    async updateSettings({ opensAt, closesAt, forceClosed, weeklyHours, ramadanHours }) {
        const clean = (v) => (v == null || v === '' ? null : String(v));
        const pair = (o, c, what) => {
            const opens = clean(o);
            const closes = clean(c);
            if ((opens == null) !== (closes == null)) throw new Error(`حدد ساعة الفتح وساعة القفل الاتنين ${what}`);
            if (opens == null) return null;
            if (toMinutes(opens) == null || toMinutes(closes) == null) throw new Error('الساعة لازم تكون بالشكل ده: 14:30');
            if (opens === closes) throw new Error(`ساعة الفتح وساعة القفل مينفعش يبقوا زي بعض ${what}`);
            return { opens, closes };
        };

        const daily = pair(opensAt, closesAt, '');
        const row = {
            id: 1,
            opens_at: daily?.opens ?? null,
            closes_at: daily?.closes ?? null,
            force_closed: Boolean(forceClosed),
            updated_at: new Date().toISOString(),
        };

        if (weeklyHours !== undefined) {
            const week = {};
            for (const [key, rule] of Object.entries(weeklyHours || {})) {
                if (!/^[0-6]$/.test(key) || !rule) continue;
                const name = `يوم ${WEEKDAYS_AR[Number(key)]}`;
                if (rule.closed) week[key] = { closed: true };
                else {
                    const w = pair(rule.opens, rule.closes, name);
                    if (w) week[key] = w;
                }
            }
            row.weekly_hours = week;
        }
        if (ramadanHours !== undefined) {
            row.ramadan_hours = ramadanHours ? pair(ramadanHours.opens, ramadanHours.closes, 'في رمضان') : null;
        }

        const { data, error } = await getDb().from('app_settings').upsert(row).select('*').single();
        if (error) throw new Error(error.message);

        const status = this.statusFrom(data);
        // Every open page updates its banner and checkout button right away.
        sseService.sendToAll('store_status', status);
        return { settings: data, status };
    }

    async setTheme({ theme, autoRamadan } = {}) {
        const row = { id: 1, updated_at: new Date().toISOString() };
        if (theme !== undefined) {
            if (!THEME_IDS.includes(theme)) throw new Error('الثيم ده مش موجود');
            row.theme = theme;
        }
        if (autoRamadan !== undefined) row.auto_ramadan = Boolean(autoRamadan);
        const { data, error } = await getDb().from('app_settings').upsert(row).select('*').single();
        if (error) throw new Error(error.message);
        const status = this.statusFrom(data);
        // Open customer pages repaint straight away.
        sseService.sendToAll('store_status', status);
        return { settings: data, status };
    }

    /** The restaurant's printers, cleaned up for the admin screens. */
    async getPrinters() {
        const settings = await this.getSettings();
        return Array.isArray(settings.printers) ? settings.printers : [];
    }

    async setPrinters(list) {
        if (!Array.isArray(list)) throw new Error('بيانات الطابعات مش مظبوطة');
        if (list.length > MAX_PRINTERS) throw new Error(`أقصى عدد ${MAX_PRINTERS} طابعات`);
        const seen = new Set();
        const printers = list.map((p, i) => {
            const name = String(p?.name ?? '').trim().slice(0, 30);
            if (!name) throw new Error(`اكتب اسم الطابعة رقم ${i + 1}`);
            if (seen.has(name)) throw new Error(`في طابعتين بنفس الاسم: ${name}`);
            seen.add(name);
            const id = /^[a-z0-9-]{1,40}$/i.test(String(p?.id || '')) ? String(p.id) : `p${Date.now().toString(36)}${i}`;
            return {
                id,
                name,
                paper: PAPERS.includes(p?.paper) ? p.paper : '80',
                ticket: TICKETS.includes(p?.ticket) ? p.ticket : 'receipt',
                copies: Math.min(3, Math.max(1, Math.round(Number(p?.copies) || 1))),
                preselected: p?.preselected !== false,
            };
        });
        const { error } = await getDb()
            .from('app_settings')
            .upsert({ id: 1, printers, updated_at: new Date().toISOString() });
        if (error) throw new Error(error.message);
        return printers;
    }

    /** The toppings in force: the admin's list, or the built-in one. */
    async getToppings() {
        const { effectiveToppings } = require('../utils/toppings');
        const settings = await this.getSettings();
        return effectiveToppings(settings.toppings);
    }

    async setToppings(input) {
        const { normalizeToppings } = require('../utils/toppings');
        const toppings = normalizeToppings(input);
        const { error } = await getDb()
            .from('app_settings')
            .upsert({ id: 1, toppings, updated_at: new Date().toISOString() });
        if (error) throw new Error(error.message);
        return toppings;
    }

    /** Throws the message a customer sees when ordering while closed. */
    async assertOpen() {
        const status = await this.getStatus();
        if (status.open) return;
        if (status.forceClosed || !status.opensAt) {
            throw new Error('المطعم مش بياخد طلبات دلوقتي. جرّب تاني بعد شوية 🙏');
        }
        const when = status.opensDay ? `${status.opensDay} ` : '';
        throw new Error(`المطعم مقفول دلوقتي 🌙 بنفتح ${when}الساعة ${formatTime(status.opensAt)}`);
    }
}

/** '14:30' → '2:30 م' */
function formatTime(value) {
    const minutes = toMinutes(value);
    if (minutes == null) return value;
    const h = Math.floor(minutes / 60);
    const m = String(minutes % 60).padStart(2, '0');
    return `${h % 12 || 12}:${m} ${h < 12 ? 'ص' : 'م'}`;
}

module.exports = new StoreHoursService();
module.exports.cairoInfo = cairoInfo;
