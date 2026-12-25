import { expect, test } from '@playwright/test';
import { cleanupAll, createTestUser, deleteTestUser } from '../helpers/fixtures.js';

/**
 * Every tap must show something straight away, in every browser: the control
 * itself reacts while pressed, and an action that changes something says so.
 */

const goto = (page, path) => page.goto(path, { waitUntil: 'domcontentloaded' });

let customer;

test.beforeEach(async ({ page }) => {
    customer = await createTestUser({ name: 'feedback' });
    await goto(page, '/robots.txt') // a plain same-origin file: /login would redirect once signed in, and Firefox downloads /favicon.ico;
    await page.evaluate(
        (v) => localStorage.setItem('@pizzaAzez_auth', v),
        JSON.stringify({ user: customer.user, token: customer.token })
    );
});

test.afterEach(async () => {
    await deleteTestUser(customer?.user?.id);
});

test.afterAll(async () => {
    await cleanupAll();
});

test('a button visibly reacts the moment it is pressed', async ({ page }) => {
    await goto(page, '/menu');
    const heart = page.getByRole('button', { name: 'ضيف للمفضلة' }).first();
    await expect(heart).toBeVisible();

    const look = () => heart.evaluate((el) => {
        const s = getComputedStyle(el);
        return { scale: s.scale, filter: s.filter };
    });
    const resting = await look();

    await heart.hover();
    await page.mouse.down();
    // Let the 50ms press transition land.
    await page.waitForTimeout(150);
    const pressed = await look();
    await page.mouse.up();

    expect(pressed, 'pressed should look different from resting').not.toEqual(resting);
    expect(pressed.filter).toContain('brightness');
});

test('favouriting says so, both ways', async ({ page }) => {
    await goto(page, '/menu');
    const add = page.getByRole('button', { name: 'ضيف للمفضلة' }).first();
    await add.click();
    await expect(page.getByText(/اتضاف لمفضلتك/)).toBeVisible();

    await page.getByRole('button', { name: 'شيل من المفضلة' }).first().click();
    await expect(page.getByText(/شيلنا .* من مفضلتك/)).toBeVisible();
});
