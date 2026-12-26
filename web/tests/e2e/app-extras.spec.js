import { expect, test } from '@playwright/test';
import {
    api,
    cleanupAll,
    createTestUser,
    deleteTestUser,
    hideOrderAlarmWhenItPops,
    loginAdmin,
    placeOrder,
} from '../helpers/fixtures.js';

// Installable app, the version check, the toppings admin page and the
// WhatsApp receipt on the admin's orders.

let admin;
let customer;

test.beforeAll(async () => {
    admin = await loginAdmin();
    customer = await createTestUser({ name: 'extras' });
});

test.afterAll(async () => {
    await deleteTestUser(customer?.user?.id);
    await cleanupAll();
});

async function signInAs(page, session, path) {
    await page.goto('/robots.txt');
    await page.evaluate(
        (value) => localStorage.setItem('@pizzaAzez_auth', value),
        JSON.stringify({ user: session.user, token: session.token })
    );
    await page.goto(path, { waitUntil: 'domcontentloaded' });
}

test('the site can be installed: manifest, icons and service worker are served', async ({ request }) => {
    const manifest = await request.get('/manifest.webmanifest');
    expect(manifest.status()).toBe(200);
    const json = await manifest.json();
    expect(json.display).toBe('standalone');
    expect(json.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    for (const icon of json.icons) expect((await request.get(icon.src)).status()).toBe(200);

    const sw = await request.get('/sw.js');
    expect(sw.status()).toBe(200);
    expect(sw.headers()['cache-control']).toContain('no-store');
    expect(await sw.text()).toContain("addEventListener('push'");
});

test('the live version is reported uncached, so open pages can offer a refresh', async ({ request }) => {
    const res = await request.get('/version');
    expect(res.status()).toBe(200);
    expect(res.headers()['cache-control']).toContain('no-store');
    expect((await res.json()).version).toBeTruthy();
});

test('the admin sees the toppings with a price per size', async ({ page }) => {
    await hideOrderAlarmWhenItPops(page);
    await signInAs(page, admin, '/admin/toppings');
    await expect(page.getByRole('heading', { name: 'الإضافات والأسعار' })).toBeVisible();
    await expect(page.getByTestId('topping-card').first()).toBeVisible();
    await expect(page.getByLabel(/لحجم XL/).first()).toBeVisible();
    await page.getByRole('tab', { name: /حلو/ }).click();
    await expect(page.getByLabel(/اسم الإضافة 1/)).toHaveValue(/.+/);
    // Nothing changed, so there is nothing to save.
    await expect(page.getByRole('button', { name: 'محفوظ ✓' })).toBeDisabled();
});

test('each order on the admin screen has a WhatsApp receipt for the customer', async ({ page }) => {
    const order = await placeOrder(customer.token);
    await hideOrderAlarmWhenItPops(page);
    await signInAs(page, admin, '/admin/orders');
    const card = page.locator('article', { hasText: order.id.slice(-6) }).first();
    const link = card.getByRole('link', { name: 'ابعت الطلب على واتساب' });
    await expect(link).toBeVisible();
    const href = await link.getAttribute('href');
    // 01990000000 → 201990000000, with the order number in the message.
    expect(href).toMatch(/^https:\/\/wa\.me\/201990000000\?text=/);
    expect(decodeURIComponent(href.split('text=')[1])).toContain(order.id);
    await api(`/admin/orders/${order.id}/status`, {
        method: 'PUT',
        token: admin.token,
        body: { status: 'cancelled', reason: 'اختبار' },
    });
});
