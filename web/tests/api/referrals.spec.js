import { expect, test } from '@playwright/test';
import {
    api,
    cleanupAll,
    createTestUser,
    deleteTestUser,
    loginAdmin,
    NAME_PREFIX,
    placeOrder,
    uniquePhone,
    uniqueUsername,
    waitFor,
} from '../helpers/fixtures.js';

// Signing up with a friend's code pays nobody until the new customer's first
// order is delivered; then both get 500 points, once. So throwaway accounts
// made with a code earn nothing.

const created = [];
let admin;

test.beforeAll(async () => {
    admin = await loginAdmin();
});

test.afterAll(async () => {
    for (const id of created) await deleteTestUser(id);
    await cleanupAll();
});

const points = async (token) => (await api('/loyalty', { token })).json.points;
const stats = async (token) => (await api('/loyalty/referral-stats', { token })).json;

async function registerWithCode(referralCode) {
    const { status, json } = await api('/auth/register', {
        method: 'POST',
        body: {
            name: `${NAME_PREFIX}referred`,
            username: uniqueUsername(),
            phone: uniquePhone(),
            password: 'Test1234',
            address: 'اختبار',
            referralCode,
        },
    });
    expect(status, json?.message).toBe(200);
    created.push(json.user.id);
    return json;
}

async function deliver(orderId) {
    for (const status of ['preparing', 'baking', 'shipping', 'delivered']) {
        const res = await api(`/admin/orders/${orderId}/status`, { method: 'PUT', token: admin.token, body: { status } });
        expect(res.status, `to ${status}`).toBe(200);
    }
}

test('signing up with a code pays both only when the first order is delivered', async () => {
    const referrer = await createTestUser({ name: 'referrer' });
    created.push(referrer.user.id);
    const code = (await stats(referrer.token)).referral_code;
    expect(code).toMatch(/^AZ[A-Z0-9]{6}$/);

    const friend = await registerWithCode(code);
    // Nothing at sign-up: the friend's 500 is shown as waiting.
    expect(await points(friend.token)).toBe(0);
    expect((await stats(friend.token)).own_points_waiting).toBe(true);
    expect((await stats(referrer.token)).referrals_waiting).toBe(1);

    // Placing an order earns its own points, but not the 500 yet.
    const order = await placeOrder(friend.token);
    const afterOrder = await points(friend.token);
    expect(afterOrder).toBeLessThan(500);
    expect(await points(referrer.token)).toBe(0);

    await deliver(order.id);
    // Paid in the background after the status change.
    expect(await waitFor(async () => (await points(friend.token)) === afterOrder + 500)).toBe(true);
    expect(await waitFor(async () => (await points(referrer.token)) === 500)).toBe(true);
    expect((await stats(friend.token)).own_points_waiting).toBe(false);
    const referrerStats = await stats(referrer.token);
    expect(referrerStats.referral_count).toBe(1);
    expect(referrerStats.referrals_waiting).toBe(0);

    // A second delivered order pays nobody again.
    const second = await placeOrder(friend.token);
    const beforeSecond = await points(friend.token);
    await deliver(second.id);
    await new Promise((r) => setTimeout(r, 2000));
    expect(await points(friend.token)).toBe(beforeSecond);
    expect(await points(referrer.token)).toBe(500);
});

test('a code added from the profile also waits for the first delivered order', async () => {
    const referrer = await createTestUser({ name: 'referrer2' });
    const friend = await createTestUser({ name: 'friend2' });
    created.push(referrer.user.id, friend.user.id);
    const code = (await stats(referrer.token)).referral_code;

    const applied = await api('/loyalty/referral', { method: 'POST', token: friend.token, body: { code } });
    expect(applied.status, applied.json?.message).toBe(200);
    expect(applied.json.points_pending).toBe(500);
    expect(await points(friend.token)).toBe(0);
    expect((await stats(friend.token)).own_points_waiting).toBe(true);

    const order = await placeOrder(friend.token);
    const afterOrder = await points(friend.token);
    await deliver(order.id);
    expect(await waitFor(async () => (await points(friend.token)) === afterOrder + 500)).toBe(true);
    expect(await waitFor(async () => (await points(referrer.token)) === 500)).toBe(true);
});

test('a cancelled first order pays nobody', async () => {
    const referrer = await createTestUser({ name: 'referrer3' });
    created.push(referrer.user.id);
    const friend = await registerWithCode((await stats(referrer.token)).referral_code);

    const order = await placeOrder(friend.token);
    const afterOrder = await points(friend.token);
    const res = await api(`/admin/orders/${order.id}/status`, {
        method: 'PUT',
        token: admin.token,
        body: { status: 'cancelled', reason: 'اختبار' },
    });
    expect(res.status, res.json?.message).toBe(200);
    await new Promise((r) => setTimeout(r, 2000));
    expect(await points(friend.token)).toBe(afterOrder);
    expect(await points(referrer.token)).toBe(0);
    expect((await stats(friend.token)).own_points_waiting).toBe(true);
});
