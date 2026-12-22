import { expect, test } from '@playwright/test';
import { cleanupAll, NAME_PREFIX, uniquePhone, uniqueUsername } from '../helpers/fixtures.js';

test.afterAll(async () => {
    await cleanupAll();
});

test('a new customer signs up through the form and lands signed in', async ({ page }) => {
    const phone = uniquePhone();
    await page.goto('/register', { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('الاسم الكامل').fill(`${NAME_PREFIX}signup`);
    await page.getByPlaceholder('اسم المستخدم').fill(uniqueUsername());
    await page.getByPlaceholder('رقم التليفون (أرقام إنجليزي)').fill(phone);
    await page.getByPlaceholder('عنوان التوصيل').fill('الزرقا - اختبار');
    await page.getByPlaceholder('كلمة السر (٦ حروف على الأقل)').fill('Test1234');
    await page.getByRole('button', { name: 'اعمل حساب' }).click();

    await expect(page).toHaveURL('/', { timeout: 20_000 });
    await page.goto('/profile', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(phone).first()).toBeVisible();
});
