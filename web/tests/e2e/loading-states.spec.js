import { expect, test } from '@playwright/test';
import { api, cleanupAll, createTestUser, deleteTestUser, loginAdmin, placeOrder, hideOrderAlarmWhenItPops } from '../helpers/fixtures.js';

// Keeps a centred new-order alarm from covering the admin screens under test.
test.beforeEach(async ({ page }) => hideOrderAlarmWhenItPops(page));

/**
 * What a page shows while its data is on the way, and when it never comes.
 * A slow or failed request must never read as "nothing here", and a failed
 * one must always offer a way to try again.
 */
const API_ORIGIN = new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4555/api').origin;
const isApiCall = (url) => url.startsWith(API_ORIGIN) && !url.includes('/events');

const goto = (page, path) => page.goto(path, { waitUntil: 'domcontentloaded' });

async function signInAs(page, session) {
    await goto(page, '/robots.txt') // a plain same-origin file: /login would redirect once signed in, and Firefox downloads /favicon.ico;
    await page.evaluate((v) => localStorage.setItem('@pizzaAzez_auth', v), JSON.stringify(session));
}

/** Holds every API answer until `release()` is called. */
async function holdApi(page) {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    await page.route(
        (url) => isApiCall(url.href),
        async (route) => {
            await gate;
            await route.continue().catch(() => {});
        }
    );
    return release;
}

/** Fails the matching API calls until `restore()` is called. */
async function failApi(page, match = () => true) {
    let failing = true;
    await page.route(
        (url) => isApiCall(url.href) && match(url.pathname),
        (route) =>
            failing
                ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Internal"}' })
                : route.continue()
    );
    return () => (failing = false);
}

let customer;

test.beforeEach(async ({ page }) => {
    customer = await createTestUser({ name: 'loading' });
    await signInAs(page, { user: customer.user, token: customer.token });
});

test.afterEach(async () => {
    await deleteTestUser(customer?.user?.id);
});

test.afterAll(async () => {
    await cleanupAll();
});

test('a slow menu shows a spinner, never "no offers" or "0 items"', async ({ page }) => {
    const release = await holdApi(page);

    await goto(page, '/offers');
    await expect(page.getByTestId('page-loading')).toBeVisible();
    await expect(page.getByText('مفيش عروض دلوقتي')).toHaveCount(0);

    await goto(page, '/menu');
    await expect(page.getByTestId('page-loading')).toBeVisible();
    await expect(page.getByText(/^0 صنف/)).toHaveCount(0);

    release();
    await expect(page.getByText('مارمريتا').first()).toBeVisible();
    await expect(page.getByText(/\d+ صنف متوفر/)).toBeVisible();
    await expect(page.getByTestId('page-loading')).toHaveCount(0);
});

test('a failed load offers a retry that recovers, and never says "no orders"', async ({ page }) => {
    const restore = await failApi(page, (path) => path.endsWith('/orders'));

    await goto(page, '/orders');
    await expect(page.getByTestId('load-error')).toBeVisible();
    await expect(page.getByText('مقدرناش نحمّل البيانات')).toBeVisible();
    await expect(page.getByText('مفيش طلبات قبل كده')).toHaveCount(0);
    // The server's own English text is not shown to the customer.
    await expect(page.getByText('Internal')).toHaveCount(0);

    restore();
    await page.getByRole('button', { name: 'جرّب تاني' }).click();
    await expect(page.getByTestId('load-error')).toHaveCount(0);
    await expect(page.getByText('مفيش طلبات قبل كده')).toBeVisible();
});

test('an item that failed to load is not called "not found"', async ({ page }) => {
    const restore = await failApi(page, (path) => /\/menu|\/categories/.test(path));

    await goto(page, '/item/pz1');
    await expect(page.getByTestId('load-error')).toBeVisible();
    await expect(page.getByText('الصنف ده مش موجود')).toHaveCount(0);

    restore();
    await page.getByRole('button', { name: 'جرّب تاني' }).click();
    await expect(page.getByText('مارمريتا').first()).toBeVisible();

    // A real 404 still says so.
    await goto(page, '/item/__no_such_item__');
    await expect(page.getByText('الصنف ده مش موجود')).toBeVisible();
});

test('a story that no longer exists does not spin forever', async ({ page }) => {
    await goto(page, '/stories/__no_such_story__');
    await expect(page.getByText('القصة مش متاحة')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'رجوع' })).toBeVisible();
});

test('the admin dashboard shows no figures until real ones arrive', async ({ page }) => {
    const admin = await loginAdmin();
    await signInAs(page, { user: admin.user, token: admin.token });
    const release = await holdApi(page);

    await goto(page, '/admin');
    await expect(page.getByText('إجمالي المبيعات')).toBeVisible();
    await expect(page.getByText(/^0 ج\.م$/)).toHaveCount(0);

    release();
    await expect(page.getByText(/\d[\d,.]* ج\.م/).first()).toBeVisible();
});

test('a live update refreshes the admin orders list without blanking it', async ({ page }) => {
    const admin = await loginAdmin();
    await signInAs(page, { user: admin.user, token: admin.token });
    await goto(page, '/admin/orders');
    await expect(page.getByTestId('page-loading')).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'إدارة الطلبات' })).toBeVisible();
    // Let the live stream connect before anything happens.
    await page.waitForTimeout(2500);

    // From here on, record whether the full-page spinner ever comes back.
    await page.evaluate(() => {
        window.__blanked = false;
        new MutationObserver(() => {
            if (document.querySelector('[data-testid=page-loading]')) window.__blanked = true;
        }).observe(document.body, { childList: true, subtree: true });
    });

    const orderId = (await placeOrder(customer.token)).id;
    const card = page.getByText(`#${String(orderId).substring(0, 8)}`).first();
    await expect(card).toBeVisible({ timeout: 15_000 });

    // A status change arrives as order_updated, which reloads the list.
    const res = await api(`/admin/orders/${orderId}/status`, {
        method: 'PUT',
        token: admin.token,
        body: { status: 'preparing' },
    });
    expect(res.status).toBe(200);
    await page.waitForTimeout(3000);

    await expect(card).toBeVisible();
    expect(await page.evaluate(() => window.__blanked)).toBe(false);
});
