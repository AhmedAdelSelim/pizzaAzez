import { expect, test } from '@playwright/test';
import { loginAdmin, hideOrderAlarmWhenItPops } from '../helpers/fixtures.js';

// Keeps a centred new-order alarm from covering the admin screens under test.
test.beforeEach(async ({ page }) => hideOrderAlarmWhenItPops(page));

/** Read-only: every admin screen loads its data and renders its heading. */
const SCREENS = [
    ['/admin', 'إجمالي المبيعات'],
    ['/admin/orders', 'إدارة الطلبات'],
    ['/admin/menu', 'إدارة القائمة'],
    ['/admin/menu/new', 'حفظ'],
    ['/admin/categories', 'إدارة الأقسام'],
    ['/admin/coupons', 'إدارة الكوبونات'],
    ['/admin/delivery-zones', 'مناطق التوصيل'],
    ['/admin/users', 'إدارة العملاء'],
    ['/admin/active-users', 'أنشط العملاء'],
    ['/admin/stats', 'إحصائيات الأيام'],
    ['/admin/stories', 'إدارة القصص'],
    ['/admin/stories/new', 'إضافة قصة جديدة'],
    ['/admin/suggestions', 'اقتراحات العملاء'],
    ['/admin/vip-requests', 'طلبات الـ VIP'],
    ['/admin/broadcast', 'إشعار جماعي'],
];

let session;

test.beforeAll(async () => {
    session = await loginAdmin();
});

for (const [path, text] of SCREENS) {
    test(`${path} renders`, async ({ page }) => {
        const failures = [];
        page.on('response', (r) => {
            if (r.status() >= 400 && r.url().includes('/api/')) failures.push(`${r.status()} ${r.url()}`);
        });
        await page.addInitScript(
            (value) => localStorage.setItem('@pizzaAzez_auth', value),
            JSON.stringify({ user: session.user, token: session.token })
        );
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('main').getByText(text).first()).toBeVisible();
        await expect(page.locator('.animate-spin')).toHaveCount(0);
        await expect(page.getByText('حصلت مشكلة')).toHaveCount(0);
        expect(failures).toEqual([]);
    });
}
