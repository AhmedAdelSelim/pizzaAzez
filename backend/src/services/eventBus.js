const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const config = require('../config');

/**
 * Carries SSE events between server instances over Supabase Realtime.
 *
 * On the VPS, cluster IPC does this job. On Vercel there is no shared process:
 * the request that changes an order and the stream that must hear about it can
 * be on different instances.
 *
 * Broadcast channels are joinable with the publishable key, and events carry
 * customer names and addresses, so payloads are encrypted and the topic name is
 * derived from JWT_SECRET.
 */
const enabled = Boolean(process.env.VERCEL) || process.env.SSE_TRANSPORT === 'supabase';

const EVENT = 'sse';
const MAX_AGE_MS = 60_000; // refuse replays of old ciphertext
const JOIN_TIMEOUT_MS = 8_000;

const derive = (label) => crypto.createHmac('sha256', config.JWT_SECRET).update(label).digest();
const TOPIC = `sse-${derive('sse-topic').toString('hex').slice(0, 32)}`;
const KEY = derive('sse-key');

function seal(message) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
    const body = Buffer.concat([
        cipher.update(JSON.stringify({ at: Date.now(), message }), 'utf8'),
        cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

/** The message, or null if it is forged, corrupt or stale. */
function open(sealed) {
    try {
        const raw = Buffer.from(sealed, 'base64');
        const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, raw.subarray(0, 12), {
            authTagLength: 16,
        });
        decipher.setAuthTag(raw.subarray(12, 28));
        const text = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
        const { at, message } = JSON.parse(text.toString('utf8'));
        return Math.abs(Date.now() - at) <= MAX_AGE_MS ? message : null;
    } catch {
        return null;
    }
}

async function publish(message) {
    const res = await fetch(`${config.SUPABASE_URL}/realtime/v1/api/broadcast`, {
        method: 'POST',
        headers: { apikey: config.SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            messages: [{ topic: TOPIC, event: EVENT, payload: { sealed: seal(message) } }],
        }),
    });
    if (!res.ok) throw new Error(`broadcast rejected: ${res.status}`);
}

/**
 * Start receiving. `joined` settles once events will be delivered. Each call
 * uses its own socket, so stopping one cannot disturb a later one.
 */
function subscribe(onMessage) {
    const client = createClient(config.SUPABASE_URL, config.SUPABASE_KEY);
    const joined = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('realtime join timed out')), JOIN_TIMEOUT_MS);
        client
            .channel(TOPIC)
            .on('broadcast', { event: EVENT }, ({ payload }) => {
                const message = open(payload?.sealed);
                if (message) onMessage(message);
            })
            .subscribe((status) => {
                if (status !== 'SUBSCRIBED') return;
                clearTimeout(timer);
                resolve();
            });
    });
    return {
        joined,
        stop: () => client.removeAllChannels().catch(() => {}),
    };
}

module.exports = { enabled, publish, subscribe, seal, open };
