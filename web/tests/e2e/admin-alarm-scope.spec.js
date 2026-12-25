import { expect, test } from '@playwright/test';
import { cleanupAll, createTestUser, deleteTestUser, placeOrder } from '../helpers/fixtures.js';

/**
 * The new-order alarm belongs to the admin. A customer, including the one
 * placing the order, must never see its banner or hear its sound.
 */

const goto = (page, path) => page.goto(path, { waitUntil: 'domcontentloaded' });

let customer;
let otherCustomer;

test.beforeEach(async () => {
    customer = await createTestUser({ name: 'alarmscope' });
    otherCustomer = await createTestUser({ name: 'alarmscope2' });
});

test.afterEach(async () => {
    await deleteTestUser(customer?.user?.id);
    await deleteTestUser(otherCustomer?.user?.id);
});

test.afterAll(async () => {
    await cleanupAll();
});

test('a customer never gets the new-order alarm, whoever places the order', async ({ page }) => {
    // Count every sound the page tries to play.
    await page.addInitScript(() => {
        window.__plays = 0;
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function (...args) {
            window.__plays += 1;
            return play.apply(this, args);
        };
    });
    await goto(page, '/robots.txt') // a plain same-origin file: /login would redirect once signed in, and Firefox downloads /favicon.ico;
    await page.evaluate(
        (v) => localStorage.setItem('@pizzaAzez_auth', v),
        JSON.stringify({ user: customer.user, token: customer.token })
    );
    await goto(page, '/');
    await expect(page.getByRole('link', { name: 'السلة' })).toBeVisible();
    // Let the live connection come up before any order is placed.
    await page.waitForTimeout(2000);

    // Someone else orders, then this customer does.
    await placeOrder(otherCustomer.token);
    await placeOrder(customer.token);
    await page.waitForTimeout(3000);

    await expect(page.getByTestId('new-order-alarm')).toHaveCount(0);
    await expect(page.getByTestId('new-order-alarm-armed')).toHaveCount(0);
    expect(await page.evaluate(() => window.__plays)).toBe(0);

    // Trying the admin orders page directly just lands back in the shop.
    await goto(page, '/admin/orders');
    await expect(page).not.toHaveURL(/\/admin/);
    await expect(page.getByTestId('new-order-alarm')).toHaveCount(0);
});
