import { expect, test } from '@playwright/test';
import { api, cleanupAll, createTestUser, deleteTestUser, loginAdmin, hideOrderAlarmWhenItPops } from '../helpers/fixtures.js';

// Keeps a centred new-order alarm from covering the admin screens under test.
test.beforeEach(async ({ page }) => hideOrderAlarmWhenItPops(page));

/**
 * A session the server no longer honours must land the user on the login page,
 * whether it was revoked while they watched or while the tab sat unused.
 */
const goto = (page, path) => page.goto(path, { waitUntil: 'domcontentloaded' });

let customer;

test.beforeEach(async ({ page }) => {
    customer = await createTestUser({ name: 'revoked' });
    await goto(page, '/robots.txt') // a plain same-origin file: /login would redirect once signed in, and Firefox downloads /favicon.ico;
    await page.evaluate(
        (value) => localStorage.setItem('@pizzaAzez_auth', value),
        JSON.stringify({ user: customer.user, token: customer.token })
    );
});

test.afterEach(async () => {
    await deleteTestUser(customer?.user?.id);
});

test.afterAll(async () => {
    await cleanupAll();
});

test('a customer suspended while browsing is sent to login at once', async ({ page }) => {
    await goto(page, '/menu');
    await expect(page.getByText('مارمريتا').first()).toBeVisible();
    // Give the live connection time to come up; the suspension arrives on it.
    await page.waitForTimeout(2500);

    const admin = await loginAdmin();
    await api(`/admin/users/${customer.user.id}/status`, {
        method: 'PUT',
        token: admin.token,
        body: { isActive: false },
    });

    await expect(page).toHaveURL(/\/login\?expired=1/, { timeout: 20_000 });
    expect(await page.evaluate(() => localStorage.getItem('@pizzaAzez_auth'))).toBeNull();
});

test('a deleted account is sent to login on its next visit', async ({ page }) => {
    await goto(page, '/');
    await expect(page.getByText('الأقسام')).toBeVisible();

    await deleteTestUser(customer.user.id);
    await page.reload({ waitUntil: 'domcontentloaded' });

    await expect(page).toHaveURL(/\/login\?expired=1/, { timeout: 20_000 });
    // Even a protected page typed straight in goes to login.
    await goto(page, '/orders');
    await expect(page).toHaveURL(/\/login/);
});

test('a deleted account is sent to login as soon as it acts', async ({ page }) => {
    await goto(page, '/profile');
    await expect(page.getByText(customer.phone)).toBeVisible();
    // Let the page finish loading first, or one of its own requests is the
    // "action" that gets refused, and the click never happens.
    // (networkidle never comes: the live stream stays open.)
    await expect(page.getByTestId('loyalty-skeleton')).toHaveCount(0);
    await expect(page.getByText(/\d+ نقطة/).first()).toBeVisible();

    await deleteTestUser(customer.user.id);
    await page.getByRole('link', { name: 'سجل الطلبات', exact: true }).click();

    await expect(page).toHaveURL(/\/login\?expired=1/, { timeout: 20_000 });
});
