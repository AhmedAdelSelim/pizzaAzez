import { expect, test } from '@playwright/test';
import { api, cleanupAll, createTestUser, deleteTestUser, loginAdmin, NAME_PREFIX } from '../helpers/fixtures.js';

// Admin-edited toppings (priced per size, hidden ones not charged), delivery
// time per area kept on the order, and browser-notification subscriptions.
// The toppings list is shop-wide, so these run one at a time and put the
// original list back.
test.describe.configure({ mode: 'serial' });

let admin;
let customer;
let original;

const as = (who, method, path, body) => api(path, { method, token: who.token, body });

test.beforeAll(async () => {
    admin = await loginAdmin();
    customer = await createTestUser({ name: 'toppings' });
    original = (await api('/toppings')).json.toppings;
});

test.afterAll(async () => {
    if (original) await as(admin, 'PUT', '/admin/toppings', { toppings: original });
    await deleteTestUser(customer?.user?.id);
    await cleanupAll();
});

const order = (body) =>
    as(customer, 'POST', '/orders', {
        address: 'الزرقا - اختبار',
        phone: '01990000000',
        deliveryZone: 'الجمال',
        paymentMethod: 'cod',
        ...body,
    });

test('the public toppings list has both groups', async () => {
    const { status, json } = await api('/toppings');
    expect(status).toBe(200);
    expect(json.toppings.savory.length).toBeGreaterThan(0);
    expect(json.toppings.sweet.length).toBeGreaterThan(0);
    expect(json.toppings.savory[0]).toEqual(expect.objectContaining({ id: expect.any(String), label: expect.any(String) }));
});

test('only an admin can change toppings, and bad prices are refused', async () => {
    expect((await as(customer, 'PUT', '/admin/toppings', { toppings: original })).status).toBe(403);
    const bad = await as(admin, 'PUT', '/admin/toppings', {
        toppings: { savory: [{ label: 'x', price: -5 }], sweet: [] },
    });
    expect(bad.status).toBe(400);
    expect(bad.json.message).toMatch(/سعر/);
});

test('orders are charged the admin\'s topping prices, per size, and hidden ones are free', async () => {
    const savory = original.savory.map((t) => {
        if (t.id === 'cheese') return { ...t, price: 20, prices: { L: 33 }, available: true };
        if (t.id === 'olive') return { ...t, available: false };
        return t;
    });
    savory.push({ label: `${NAME_PREFIX}تونة`, price: 17, emoji: '🐟' });
    const saved = await as(admin, 'PUT', '/admin/toppings', { toppings: { ...original, savory } });
    expect(saved.status, saved.json?.message).toBe(200);
    const tuna = saved.json.toppings.savory.find((t) => t.label === `${NAME_PREFIX}تونة`);
    expect(tuna.id).toBeTruthy();

    // The public list now shows the change.
    const listed = (await api('/toppings')).json.toppings.savory;
    expect(listed.find((t) => t.id === 'cheese').prices.L).toBe(33);

    // pz1 L = 125; cheese on L = 33; tuna = 17; olive hidden = 0. Delivery to الجمال = 45.
    const res = await order({
        items: [{ id: 'pz1', quantity: 1, selectedSize: 'L', toppings: ['cheese', tuna.id, 'olive'] }],
        total: 125 + 33 + 17 + 45,
    });
    expect(res.status, res.json?.message).toBe(200);
    const line = res.json.order.items[0];
    expect(line.price).toBe(125 + 33 + 17);
    expect(line.toppings).toEqual(['cheese', tuna.id]);
    expect(res.json.order.total).toBe(125 + 33 + 17 + 45);
});

test('an area\'s delivery time is shown and kept on the order', async () => {
    const zoneName = `${NAME_PREFIX}zone`;
    const zone = await as(admin, 'POST', '/admin/delivery-zones', { name: zoneName, price: 10, eta_min: 20, eta_max: 35 });
    expect(zone.status, zone.json?.message).toBe(200);
    try {
        expect((await as(admin, 'PUT', `/admin/delivery-zones/${zone.json.id}`, { name: zoneName, price: 10, eta_min: 50, eta_max: 20 })).status).toBe(400);

        const listed = (await api('/delivery-zones')).json.find((z) => z.id === zone.json.id);
        expect([listed.eta_min, listed.eta_max]).toEqual([20, 35]);

        const res = await order({
            deliveryZone: zoneName,
            items: [{ id: 'pz1', quantity: 1, selectedSize: 'L' }],
            total: 135,
        });
        expect(res.status, res.json?.message).toBe(200);
        expect(res.json.order.estimated_time).toBe('٢٠-٣٥ دقيقة');
        expect(res.json.estimatedTime).toBe('٢٠-٣٥ دقيقة');
    } finally {
        await as(admin, 'DELETE', `/admin/delivery-zones/${zone.json.id}`);
    }
});

test('notifications: the public key is served and only real push services are accepted', async () => {
    const key = await api('/push/key');
    expect(key.status).toBe(200);
    expect(key.json.key).toMatch(/^[A-Za-z0-9_-]{80,}$/);

    expect((await api('/push/subscribe', { method: 'POST', body: { subscription: {} } })).status).toBe(401);

    // An arbitrary URL would make the server POST wherever a client says.
    const evil = await as(customer, 'POST', '/push/subscribe', {
        subscription: { endpoint: 'https://example.com/hook', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } },
    });
    expect(evil.status).toBe(400);

    const endpoint = `https://fcm.googleapis.com/fcm/send/${NAME_PREFIX}${Date.now()}`;
    const ok = await as(customer, 'POST', '/push/subscribe', {
        subscription: { endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } },
    });
    expect(ok.status, ok.json?.message).toBe(200);
    expect((await as(customer, 'POST', '/push/unsubscribe', { endpoint })).status).toBe(200);
});
