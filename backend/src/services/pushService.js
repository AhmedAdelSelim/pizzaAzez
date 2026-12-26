const { getDb } = require('../config/db');
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/*
 * Browser (web push) notifications, alongside the old app's Expo tokens.
 *
 * Needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in the environment; without
 * them the site simply offers no notifications. A browser that subscribes
 * hands us an endpoint URL that the server later POSTs to, so only the known
 * push services are accepted (never an arbitrary URL).
 */
const PUSH_HOSTS = [
    /^fcm\.googleapis\.com$/,
    /^android\.googleapis\.com$/,
    /(^|\.)push\.apple\.com$/,
    /(^|\.)push\.services\.mozilla\.com$/,
    /(^|\.)notify\.windows\.com$/,
];
const MAX_PER_USER = 10;

let webPush = null;
function getWebPush() {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) return null;
    if (!webPush) {
        webPush = require('web-push');
        webPush.setVapidDetails(process.env.VAPID_SUBJECT || 'https://web-xi-nine-36.vercel.app', publicKey, privateKey);
    }
    return webPush;
}

function cleanSubscription(sub) {
    const endpoint = String(sub?.endpoint || '');
    let url;
    try {
        url = new URL(endpoint);
    } catch {
        throw new Error('الاشتراك في الإشعارات مش مظبوط');
    }
    if (url.protocol !== 'https:' || !PUSH_HOSTS.some((re) => re.test(url.hostname)) || endpoint.length > 1000) {
        throw new Error('الاشتراك في الإشعارات مش مظبوط');
    }
    const p256dh = String(sub?.keys?.p256dh || '');
    const auth = String(sub?.keys?.auth || '');
    if (!/^[A-Za-z0-9_-]{20,200}={0,2}$/.test(p256dh) || !/^[A-Za-z0-9_-]{8,100}={0,2}$/.test(auth)) {
        throw new Error('الاشتراك في الإشعارات مش مظبوط');
    }
    return { endpoint, keys: { p256dh, auth } };
}


class PushService {
    async sendNotification(tokens, title, body, data = {}) {
        if (!tokens || tokens.length === 0) return;

        // Expo push notifications support array of tokens or single token
        const messages = tokens.map(token => ({
            to: token,
            sound: 'default',
            title: title,
            body: body,
            data: data,
        }));

        try {
            const response = await fetch(EXPO_PUSH_URL, {
                method: 'POST',
                headers: {
                    'Accept': 'application/json',
                    'Accept-encoding': 'gzip, deflate',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(messages),
            });

            const result = await response.json();
            console.log('Push notification result:', JSON.stringify(result, null, 2));
            return result;
        } catch (error) {
            console.error('Error sending push notification:', error);
            throw error;
        }
    }
}

PushService.prototype.webPublicKey = function webPublicKey() {
    return getWebPush() ? process.env.VAPID_PUBLIC_KEY : null;
};

/** Save this browser for this user (moving it over if someone else had it). */
PushService.prototype.subscribe = async function subscribe(userId, sub) {
    if (!getWebPush()) throw new Error('الإشعارات مش متاحة دلوقتي');
    const { endpoint, keys } = cleanSubscription(sub);
    const db = getDb();
    const { error } = await db.from('push_subscriptions').upsert({ endpoint, user_id: userId, keys });
    if (error) throw new Error(error.message);
    // Keep only the newest few browsers per person.
    const { data } = await db
        .from('push_subscriptions')
        .select('endpoint')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
    const extra = (data || []).slice(MAX_PER_USER).map((r) => r.endpoint);
    if (extra.length) await db.from('push_subscriptions').delete().in('endpoint', extra);
    return { success: true };
};

PushService.prototype.unsubscribe = async function unsubscribe(userId, endpoint) {
    const { error } = await getDb()
        .from('push_subscriptions')
        .delete()
        .eq('user_id', userId)
        .eq('endpoint', String(endpoint || ''));
    if (error) throw new Error(error.message);
    return { success: true };
};

/**
 * Notify these users on every browser they enabled. `url` is the page the
 * notification opens; `tag` makes a newer update replace an older one.
 */
PushService.prototype.sendWeb = async function sendWeb(userIds, { title, body, url = '/', tag } = {}) {
    const wp = getWebPush();
    const ids = [...new Set((userIds || []).filter(Boolean))];
    if (!wp || ids.length === 0) return { sent: 0 };
    const db = getDb();
    const { data: subs, error } = await db.from('push_subscriptions').select('*').in('user_id', ids);
    if (error) throw new Error(error.message);
    const payload = JSON.stringify({ title, body, url, tag });
    let sent = 0;
    await Promise.all(
        (subs || []).map(async (s) => {
            try {
                await wp.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 60 * 60 });
                sent++;
            } catch (e) {
                // Gone for good (unsubscribed, app removed): forget it.
                if (e?.statusCode === 404 || e?.statusCode === 410) {
                    await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
                } else {
                    console.error('web push failed:', e?.statusCode || e?.message);
                }
            }
        })
    );
    return { sent };
};

module.exports = new PushService();
