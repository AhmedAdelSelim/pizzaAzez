import { expect, test } from '@playwright/test';
import {
    api,
    cleanupAll,
    createTestUser,
    deleteTestUser,
    NAME_PREFIX,
    uniquePhone,
    uniqueUsername,
} from '../helpers/fixtures.js';

test.afterAll(async () => {
    await cleanupAll();
});

test('a new customer signs up through the form and lands signed in', async ({ page }) => {
    const phone = uniquePhone();
    await page.goto('/register', { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('الاسم الكامل').fill(`${NAME_PREFIX}signup`);
    await page.getByPlaceholder('اسم المستخدم').fill(uniqueUsername());
    await page.getByPlaceholder('رقم الموبايل (مثلاً 01012345678)').fill(phone);
    await page.getByPlaceholder('عنوان التوصيل').fill('الزرقا - اختبار');
    await page.getByPlaceholder('كلمة السر (٦ حروف على الأقل)').fill('Test1234');
    await page.getByRole('button', { name: 'اعمل حساب' }).click();

    await expect(page).toHaveURL('/', { timeout: 20_000 });

    // A brand-new account is welcomed with the guide, once.
    const guide = page.getByTestId('welcome-guide');
    await expect(guide).toBeVisible();
    await page.getByRole('button', { name: 'تخطي' }).click();
    await expect(guide).toBeHidden();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/نفسك في إيه/)).toBeVisible();
    await expect(guide).toHaveCount(0);

    await page.goto('/profile', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(phone).first()).toBeVisible();
});

test('signing up from a friend\'s link carries their code, and there is no email field', async ({ page }) => {
    const referrer = await createTestUser({ name: 'linkref' });
    const code = (await api('/loyalty/referral-stats', { token: referrer.token })).json.referral_code;

    await page.goto(`/register?ref=${code}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByPlaceholder(/الإيميل/)).toHaveCount(0);
    await expect(page.getByPlaceholder(/كود صاحبك/)).toHaveValue(code);

    const phone = uniquePhone();
    await page.getByPlaceholder('الاسم الكامل').fill(`${NAME_PREFIX}linksignup`);
    await page.getByPlaceholder('اسم المستخدم').fill(uniqueUsername());
    await page.getByPlaceholder('رقم الموبايل (مثلاً 01012345678)').fill(phone);
    await page.getByPlaceholder('عنوان التوصيل').fill('الزرقا - اختبار');
    await page.getByPlaceholder('كلمة السر (٦ حروف على الأقل)').fill('Test1234');
    await page.getByRole('button', { name: 'اعمل حساب' }).click();
    await expect(page).toHaveURL('/', { timeout: 20_000 });

    // The code reached the server: the friend now has one sign-up waiting.
    const stats = (await api('/loyalty/referral-stats', { token: referrer.token })).json;
    expect(stats.referrals_waiting).toBe(1);
    await deleteTestUser(referrer.user.id);
});
