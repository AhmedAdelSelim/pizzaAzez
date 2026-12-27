/**
 * Self-cleaning test fixtures.
 *
 * These run against the real backend and the real database, so every row a test
 * creates is tagged and removed again in teardown:
 *
 *   - users  are named with NAME_PREFIX and use phone numbers in the 0150… block
 *   - orders are deleted by user_id, so they go when their owner does
 *   - stories are deleted by user_id too
 *
 * Nothing here ever touches a row it did not create. `cleanupAll()` filters on
 * the prefix, so a crashed run leaves at most a few tagged rows that the next
 * run sweeps up.
 */

/**
 * Credentials come from the environment only.
 *
 * These used to have inline defaults, which put a working admin phone and
 * password into a public repository. Nothing here falls back any more — a
 * missing variable fails loudly with instructions instead.
 *
 * Teardown talks to Supabase directly, so TEST_SUPABASE_KEY has to be the
 * secret (service_role) key once Row Level Security is enabled — the
 * publishable key will no longer be allowed to delete rows. Keep it in an
 * untracked .env.local, never in this file.
 */
function requireEnv(name, hint) {
    const value = process.env[name];
    if (!value) {
        throw new Error(
            `${name} is not set — the test suite needs it.\n` +
            `  ${hint}\n` +
            `  Put it in web/.env.local (gitignored). See web/tests/README.md.`
        );
    }
    return value;
}

const SUPABASE_URL = requireEnv('TEST_SUPABASE_URL', 'Your Supabase project URL.');
const SUPABASE_KEY = requireEnv(
    'TEST_SUPABASE_KEY',
    'Supabase secret (service_role) key — teardown deletes rows directly.'
);
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4555/api';

/**
 * Spec files run in parallel workers against one database, so each worker gets
 * its own namespace. Without it, one file's cleanupAll() would delete the users
 * another file is still testing with.
 */
const WORKER = String(Number(process.env.TEST_PARALLEL_INDEX || 0) % 10);

/** Everything the suite creates carries this marker. */
const SUITE_PREFIX = '__pwtest__';
export const NAME_PREFIX = `${SUITE_PREFIX}w${WORKER}_`;

/** Coupon codes are upper-cased by the server, so they carry their own marker. */
const SUITE_COUPON_PREFIX = 'PWTEST';
export const COUPON_PREFIX = `${SUITE_COUPON_PREFIX}W${WORKER}X`;

/**
 * Test accounts need a valid Egyptian mobile now (the API refuses anything
 * else), so they use the 0150… block: 0150 + worker + time + counter = 11
 * digits. Cleanup still matches test rows by NAME, never by phone, so a real
 * customer with a 0150 number is never touched.
 */
const TEST_PHONE_BASE = '0150';

export const ADMIN = {
    phone: requireEnv('TEST_ADMIN_PHONE', 'Phone of the admin account to test with.'),
    password: requireEnv('TEST_ADMIN_PASSWORD', 'That account\'s password.'),
};

/** A username that cannot collide with a real customer or a parallel run. */
export function uniqueUsername() {
    usernameCounter += 1;
    return `pwtest${WORKER}x${String(Date.now()).slice(-6)}${usernameCounter}`;
}

let usernameCounter = 0;
let phoneCounter = 0;
/** A phone number that cannot collide with a real customer or a parallel run. */
export function uniquePhone() {
    phoneCounter += 1;
    const stamp = String(Date.now()).slice(-4);
    return `${TEST_PHONE_BASE}${WORKER}${stamp}${String(phoneCounter).padStart(2, '0')}`;
}

// ── raw REST helpers (used only for teardown) ────────────────────────────────

async function rest(path, init = {}) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1${path}`, {
        ...init,
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(init.headers || {}) },
    });
    if (!res.ok && res.status !== 404) {
        throw new Error(`Supabase ${init.method || 'GET'} ${path} -> ${res.status}`);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
}

// ── API helpers ──────────────────────────────────────────────────────────────

export async function api(path, { method = 'GET', body, token } = {}) {
    const res = await fetch(API_URL + path, {
        method,
        headers: {
            ...(body ? { 'Content-Type': 'application/json' } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    let json = null;
    try {
        json = await res.json();
    } catch {
        /* empty body */
    }
    return { status: res.status, json };
}

export async function login(phone, password) {
    const { status, json } = await api('/auth/login', { method: 'POST', body: { phone, password } });
    if (status !== 200) throw new Error(`login failed for ${phone}: ${json?.message}`);
    return json;
}

export const loginAdmin = () => login(ADMIN.phone, ADMIN.password);

/**
 * Register a throwaway customer.
 *
 * @returns {{user, token, phone, password}}
 */
export async function createTestUser({ name = 'tester', password = 'Test1234' } = {}) {
    const phone = uniquePhone();
    const username = uniqueUsername();
    const { status, json } = await api('/auth/register', {
        method: 'POST',
        body: { name: `${NAME_PREFIX}${name}`, username, phone, password, address: 'اختبار' },
    });
    if (status !== 200) throw new Error(`register failed: ${json?.message}`);
    // A new account would get the welcome guide over every page; tests that
    // want it open it themselves.
    await api('/profile/welcome-seen', { method: 'POST', token: json.token });
    return { ...json, user: { ...json.user, welcome_seen: true }, phone, password, username };
}

/** Grant VIP through the admin API so expiry is set the way production sets it. */
export async function makeVip(userId, adminToken) {
    const { status, json } = await api('/admin/vip-requests/handle', {
        method: 'POST',
        token: adminToken,
        body: { userId, status: 'vip' },
    });
    if (status !== 200) throw new Error(`grant VIP failed: ${json?.message}`);
    return json.user;
}

/** Place an order as the given customer. Returns the created order. */
export async function placeOrder(token, overrides = {}) {
    const { status, json } = await api('/orders', {
        method: 'POST',
        token,
        body: {
            items: [{ id: 'pz1', name: 'مارمريتا', price: 125, quantity: 1, selectedSize: 'L' }],
            address: 'الزرقا - اختبار',
            phone: '01500000000',
            // L (125) + delivery to الجمال (45). The server prices it itself.
            total: 170,
            deliveryZone: 'الجمال',
            deliveryFee: 45,
            discount: 0,
            paymentMethod: 'cod',
            ...overrides,
        },
    });
    if (status !== 200) throw new Error(`placeOrder failed: ${json?.message}`);
    return json.order;
}

// ── teardown ─────────────────────────────────────────────────────────────────

/** Delete one test user and everything belonging to them. */
export async function deleteTestUser(userId) {
    if (!userId) return;
    await rest(`/orders?user_id=eq.${userId}`, { method: 'DELETE' });
    await rest(`/stories?user_id=eq.${userId}`, { method: 'DELETE' });
    await rest(`/reviews?user_id=eq.${userId}`, { method: 'DELETE' });
    // Suggestions go with the user (on delete cascade, migration 006).
    await rest(`/users?id=eq.${userId}`, { method: 'DELETE' });
}

/**
 * Sweep the rows this worker created, or with `everyWorker` the whole suite's.
 *
 * Matches on the name prefix only, so real customers are never touched. The
 * suite-wide sweep runs once, in global setup, to collect rows left behind by a
 * crashed run; calling it mid-run would delete other workers' users.
 */
export async function cleanupAll({ everyWorker = false } = {}) {
    const prefix = everyWorker ? SUITE_PREFIX : NAME_PREFIX;
    const stale = (await rest(`/users?select=id&name=like.${prefix}*`)) || [];
    for (const { id } of stale) await deleteTestUser(id);

    // Menu items first: they reference their category.
    for (const table of ['menu_items', 'categories', 'delivery_zones']) {
        await rest(`/${table}?name=like.${prefix}*`, { method: 'DELETE' });
    }
    const coupons = everyWorker ? SUITE_COUPON_PREFIX : COUPON_PREFIX;
    await rest(`/coupons?code=like.${coupons}*`, { method: 'DELETE' });
    return stale.length;
}

/** Open an SSE stream and collect events; returns { events, close }. */
export function openEventStream(token) {
    const events = [];
    const controller = new AbortController();

    const ready = (async () => {
        const res = await fetch(`${API_URL}/events`, {
            headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
            signal: controller.signal,
        });
        if (!res.ok) throw new Error(`SSE stream rejected: ${res.status}`);

        (async () => {
            const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
            let buffer = '';
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += value;
                const chunks = buffer.split('\n\n');
                buffer = chunks.pop();
                for (const chunk of chunks) {
                    if (!chunk.trim() || chunk.startsWith(':')) continue; // heartbeat
                    let event = 'message';
                    let data = null;
                    for (const line of chunk.split('\n')) {
                        if (line.startsWith('event:')) event = line.slice(6).trim();
                        else if (line.startsWith('data:')) {
                            try {
                                data = JSON.parse(line.slice(5).trim());
                            } catch {
                                /* non-JSON payload */
                            }
                        }
                    }
                    events.push({ event, data });
                }
            }
        })().catch(() => {
            /* aborted */
        });
    })();

    return { events, ready, close: () => controller.abort() };
}

/** Poll until `predicate` passes or the budget runs out. */
export async function waitFor(predicate, { timeout = 8000, interval = 200 } = {}) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        const value = await predicate();
        if (value) return value;
        await new Promise((r) => setTimeout(r, interval));
    }
    return null;
}

/**
 * The new-order alarm opens centred over every admin screen. Orders placed by
 * tests running in parallel would pop it up in the middle of unrelated admin
 * tests, so those tests hide it whenever it appears, as an admin would.
 * The alarm's own test removes this handler.
 */
export const ORDER_ALARM_DIALOG = '[data-testid="new-order-alarm-dialog"]';
export async function hideOrderAlarmWhenItPops(page) {
    await page.addLocatorHandler(page.locator(ORDER_ALARM_DIALOG), async (dialog) => {
        await dialog.getByRole('button', { name: /^إخفاء/ }).click();
    });
}
