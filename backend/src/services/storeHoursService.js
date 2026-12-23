const { getDb } = require('../config/db');
const sseService = require('./sseService');
const { cairoMinutes } = require('../utils/cairoDate');

/**
 * Opening hours. Customers can browse at any time but can only place an order
 * while the shop is open; orders the admin enters are never blocked.
 */

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const toMinutes = (hhmm) => {
    const m = TIME.exec(hhmm || '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

const DEFAULTS = { opens_at: null, closes_at: null, force_closed: false, theme: 'classic' };

// Keep in step with web/lib/themes.js.
const THEME_IDS = [
    'classic', 'ramadan', 'italian', 'ember', 'sea', 'choco', 'neon',
    'cream', 'mint', 'summer', 'berry',
];

class StoreHoursService {
    async getSettings() {
        const { data, error } = await getDb().from('app_settings').select('*').eq('id', 1).maybeSingle();
        if (error) {
            // No settings table yet (migration 014 not run): never block orders.
            console.error('store hours unavailable:', error.message);
            return DEFAULTS;
        }
        return data || DEFAULTS;
    }

    /** Is the shop taking orders right now, and when does it open next. */
    statusFrom(settings, now = new Date()) {
        const opens = toMinutes(settings.opens_at);
        const closes = toMinutes(settings.closes_at);
        const hasHours = opens != null && closes != null && opens !== closes;
        let withinHours = true;
        if (hasHours) {
            const t = cairoMinutes(now);
            withinHours = opens < closes ? t >= opens && t < closes : t >= opens || t < closes;
        }
        return {
            open: !settings.force_closed && withinHours,
            forceClosed: Boolean(settings.force_closed),
            opensAt: hasHours ? settings.opens_at : null,
            closesAt: hasHours ? settings.closes_at : null,
            // The customer site's colours ride along, so one request covers both.
            theme: THEME_IDS.includes(settings.theme) ? settings.theme : 'classic',
        };
    }

    async getStatus() {
        return this.statusFrom(await this.getSettings());
    }

    async updateSettings({ opensAt, closesAt, forceClosed }) {
        const clean = (v) => (v == null || v === '' ? null : String(v));
        const opens = clean(opensAt);
        const closes = clean(closesAt);
        if ((opens == null) !== (closes == null)) throw new Error('حدد ساعة الفتح وساعة القفل الاتنين، أو سيبهم فاضيين');
        if (opens != null && (toMinutes(opens) == null || toMinutes(closes) == null)) {
            throw new Error('الساعة لازم تكون بالشكل ده: 14:30');
        }
        if (opens != null && opens === closes) throw new Error('ساعة الفتح وساعة القفل مينفعش يبقوا زي بعض');

        const row = {
            id: 1,
            opens_at: opens,
            closes_at: closes,
            force_closed: Boolean(forceClosed),
            updated_at: new Date().toISOString(),
        };
        const { data, error } = await getDb().from('app_settings').upsert(row).select('*').single();
        if (error) throw new Error(error.message);

        const status = this.statusFrom(data);
        // Every open page updates its banner and checkout button right away.
        sseService.sendToAll('store_status', status);
        return { settings: data, status };
    }

    async setTheme(theme) {
        if (!THEME_IDS.includes(theme)) throw new Error('الثيم ده مش موجود');
        const { data, error } = await getDb()
            .from('app_settings')
            .upsert({ id: 1, theme, updated_at: new Date().toISOString() })
            .select('*')
            .single();
        if (error) throw new Error(error.message);
        const status = this.statusFrom(data);
        // Open customer pages repaint straight away.
        sseService.sendToAll('store_status', status);
        return { settings: data, status };
    }

    /** Throws the message a customer sees when ordering while closed. */
    async assertOpen() {
        const status = await this.getStatus();
        if (status.open) return;
        if (status.forceClosed || !status.opensAt) {
            throw new Error('المطعم مش بياخد طلبات دلوقتي. جرّب تاني بعد شوية 🙏');
        }
        throw new Error(`المطعم مقفول دلوقتي 🌙 بنفتح الساعة ${formatTime(status.opensAt)}`);
    }
}

/** '14:30' → '2:30 م' */
function formatTime(hhmm) {
    const minutes = toMinutes(hhmm);
    if (minutes == null) return hhmm;
    const h = Math.floor(minutes / 60);
    const m = String(minutes % 60).padStart(2, '0');
    return `${h % 12 || 12}:${m} ${h < 12 ? 'ص' : 'م'}`;
}

module.exports = new StoreHoursService();
