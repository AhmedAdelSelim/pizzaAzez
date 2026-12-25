import { expect, test } from '@playwright/test';
import {
    api,
    cleanupAll,
    COUPON_PREFIX,
    createTestUser,
    deleteTestUser,
    login,
    loginAdmin,
    makeVip,
    NAME_PREFIX,
    placeOrder,
    hideOrderAlarmWhenItPops,
    ORDER_ALARM_DIALOG,
} from '../helpers/fixtures.js';

// Keeps a centred new-order alarm from covering the admin screens under test.
test.beforeEach(async ({ page }) => hideOrderAlarmWhenItPops(page));

/**
 * Every admin and customer action, driven through the website's own buttons and
 * forms: the API specs prove the server logic, these prove the screens send the
 * right request and show the result.
 *
 * Everything created is tagged (NAME_PREFIX / COUPON_PREFIX) and swept in
 * teardown. Catalogue rows live in their own test category, and the review is
 * left on a throwaway item, so a real item's rating is never moved.
 */

const goto = (page, path) => page.goto(path, { waitUntil: 'domcontentloaded' });

/**
 * Scroll a control to the middle of the screen, make sure nothing (like a
 * fixed bar) sits on top of it, then tap it — what a person does.
 */
async function tapInOpen(locator) {
    await locator.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect
        .poll(() =>
            locator.evaluate((el) => {
                const r = el.getBoundingClientRect();
                return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
            })
        )
        .toBe(true);
    await locator.click({ force: true });
}

/** Accepting an order asks whether to print; these tests answer no. */
async function skipPrinting(page) {
    const prompt = page.getByTestId('print-prompt');
    await expect(prompt).toBeVisible();
    await page.getByRole('button', { name: 'لا، من غير طباعة' }).click();
    await expect(prompt).toBeHidden();
}
const stamp = () => `${Date.now()}`.slice(-7);

let admin;
let customer;

test.beforeAll(async () => {
    admin = await loginAdmin();
});

test.beforeEach(async () => {
    customer = await createTestUser({ name: 'cycle' });
});

test.afterEach(async () => {
    await deleteTestUser(customer?.user?.id);
});

test.afterAll(async () => {
    await cleanupAll();
});

/**
 * Switch the browser to a session — the same storage the login form writes.
 *
 * The storage is written from a static file on the same origin, where no app
 * code runs: doing it from an app page let that page's own auth redirect land
 * in the middle of the next navigation.
 */
async function signInAs(page, session, path = '/') {
    await page.goto('about:blank'); // unload the app, and any redirect it has queued
    await goto(page, '/robots.txt') // a plain same-origin file: /login would redirect once signed in, and Firefox downloads /favicon.ico;
    await page.evaluate(
        (value) => localStorage.setItem('@pizzaAzez_auth', value),
        JSON.stringify({ user: session.user, token: session.token })
    );
    await goto(page, path);
}

const dialog = (page) => page.getByRole('dialog');
const as = (who, method, path, body) => api(path, { method, token: who.token, body });

/** The card for one row of an admin list, found by text it contains. */
const card = (page, tag, text) => page.locator(tag).filter({ hasText: text });

// ── admin ────────────────────────────────────────────────────────────────────

test('admin walks an order through every status from the orders screen', async ({ page }) => {
    const order = await placeOrder(customer.token);
    const shortId = String(order.id).substring(0, 8);

    await signInAs(page, admin, '/admin/orders');
    await page.getByPlaceholder(/دوّر بالاسم/).fill(order.id);
    const row = card(page, 'article', shortId);
    await expect(row.getByText('استلمنا الطلب')).toBeVisible();

    // A new order is accepted with its own button…
    await row.getByRole('button', { name: 'قبول' }).click();
    await skipPrinting(page);
    await expect(row.getByText('بيتحضّر', { exact: true })).toBeVisible();
    await expect(row.getByRole('button', { name: 'رفض' })).toHaveCount(0);
    expect((await as(admin, 'GET', '/admin/orders')).json.find((o) => o.id === order.id).status).toBe('preparing');

    // …then moved on from the status menu.
    for (const [label, value] of [
        ['في الفرن', 'baking'],
        ['في السكة', 'shipping'],
        ['اتوصّل', 'delivered'],
    ]) {
        await row.getByRole('button', { name: 'تحديث الحالة' }).click();
        await dialog(page).getByRole('button', { name: label }).click();
        await expect(row.getByText(label, { exact: true })).toBeVisible();
        const stored = (await as(admin, 'GET', '/admin/orders')).json.find((o) => o.id === order.id);
        expect(stored.status).toBe(value);
    }

    // The customer's own history agrees.
    await signInAs(page, customer, '/orders');
    await expect(page.getByText('اتوصّل').first()).toBeVisible();
});

/** A second browser for the other side of a conversation, same device profile. */
async function secondPage(browser) {
    const context = await browser.newContext(test.info().project.use);
    return { page: await context.newPage(), close: () => context.close() };
}

test('admin rejects a new order with a reason, and the customer is told live', async ({ page, browser }) => {
    const order = await placeOrder(customer.token);
    const reason = 'العنوان ده برّه منطقة التوصيل';

    // The customer is browsing the menu, not looking at their orders.
    const shopper = await secondPage(browser);
    try {
        await signInAs(shopper.page, customer, '/menu');

        await signInAs(page, admin, '/admin/orders');
        await page.getByPlaceholder(/دوّر بالاسم/).fill(order.id);
        const row = card(page, 'article', String(order.id).substring(0, 8));

        // No reason, no rejection.
        await row.getByRole('button', { name: 'رفض' }).click();
        await dialog(page).getByRole('button', { name: 'تأكيد الرفض' }).click();
        await expect(page.getByText('اكتب سبب الرفض عشان يوصل للعميل')).toBeVisible();
        await page.getByRole('button', { name: 'تمام' }).click();
        expect((await as(admin, 'GET', '/admin/orders')).json.find((o) => o.id === order.id).status).toBe('pending');

        // A quick reason fills the box.
        await dialog(page).getByRole('button', { name: reason }).click();
        await expect(page.getByPlaceholder('سبب الرفض (مطلوب)')).toHaveValue(reason);
        await dialog(page).getByRole('button', { name: 'تأكيد الرفض' }).click();
        await expect(row.getByText('ملغي', { exact: true })).toBeVisible();
        await expect(row.getByText(`سبب الرفض: ${reason}`)).toBeVisible();

        const stored = (await as(admin, 'GET', '/admin/orders')).json.find((o) => o.id === order.id);
        expect(stored).toMatchObject({ status: 'cancelled', rejection_reason: reason });

        // The customer gets a dialog with the reason, wherever they are…
        await expect(shopper.page.getByText('طلبك اترفض ❌')).toBeVisible();
        await expect(shopper.page.getByText(`السبب: ${reason}`)).toBeVisible();
        await shopper.page.getByRole('button', { name: 'تمام' }).click();

        // …and their history keeps it.
        await goto(shopper.page, '/orders');
        await expect(shopper.page.getByText(reason)).toBeVisible();
    } finally {
        await shopper.close();
    }
});

test('accepting a new order tells the customer', async ({ page, browser }) => {
    const order = await placeOrder(customer.token);
    const shopper = await secondPage(browser);
    try {
        await signInAs(shopper.page, customer, '/');
        await signInAs(page, admin, '/admin/orders');
        await page.getByPlaceholder(/دوّر بالاسم/).fill(order.id);
        await card(page, 'article', String(order.id).substring(0, 8)).getByRole('button', { name: 'قبول' }).click();
        await skipPrinting(page);
        await expect(shopper.page.getByText(/طلبك اتقبل/)).toBeVisible();
    } finally {
        await shopper.close();
    }
});

test('cancelling an order already in the kitchen also needs a reason', async ({ page }) => {
    const order = await placeOrder(customer.token);
    await as(admin, 'PUT', `/admin/orders/${order.id}/status`, { status: 'baking' });

    await signInAs(page, admin, '/admin/orders');
    await page.getByPlaceholder(/دوّر بالاسم/).fill(order.id);
    const row = card(page, 'article', String(order.id).substring(0, 8));
    await row.getByRole('button', { name: 'تحديث الحالة' }).click();
    await dialog(page).getByRole('button', { name: 'ملغي' }).click();
    await expect(dialog(page).getByText('إلغاء الطلب')).toBeVisible();
    await page.getByPlaceholder('سبب الرفض (مطلوب)').fill('انقطاع الغاز في المطبخ');
    await dialog(page).getByRole('button', { name: 'تأكيد الإلغاء' }).click();
    await expect(row.getByText('سبب الرفض: انقطاع الغاز في المطبخ')).toBeVisible();

    // A finished order offers no status change at all.
    await expect(row.getByRole('button', { name: 'تحديث الحالة' })).toHaveCount(0);
});

test('a new order rings on every admin screen until the orders page is opened', async ({ page }) => {
    // This test is about the alarm itself, so it must not be auto-hidden.
    await page.removeLocatorHandler(page.locator(ORDER_ALARM_DIALOG));
    const alarm = page.getByTestId('new-order-alarm');
    await signInAs(page, admin, '/admin');
    await expect(page.getByText('إجمالي المبيعات')).toBeVisible();
    await expect(page.getByTestId('new-order-alarm-armed')).toBeAttached();

    // Other tests place orders in parallel and may already be ringing, so
    // follow this order's id rather than the banner alone.
    const order = await placeOrder(customer.token);
    const ringingFor = (id) => expect(alarm).toHaveAttribute('data-orders', new RegExp(id));
    await ringingFor(order.id);
    await expect(alarm).toHaveAttribute('data-sound', /playing|blocked/);

    // It opens in the middle of the screen, over the page.
    const box = await alarm.boundingBox();
    const view = page.viewportSize();
    expect(Math.abs(box.x + box.width / 2 - view.width / 2)).toBeLessThan(4);
    expect(Math.abs(box.y + box.height / 2 - view.height / 2)).toBeLessThan(view.height * 0.1);
    if (test.info().project.name === 'e2e-desktop') {
        // Chromium: once the admin has touched the page, the sound runs.
        await page.locator('body').click({ position: { x: 5, y: 300 } });
        await expect(alarm).toHaveAttribute('data-sound', 'playing');
    }

    // Hiding it only shrinks it to a banner: it keeps ringing.
    await page.locator(ORDER_ALARM_DIALOG).getByRole('button', { name: /^إخفاء/ }).click();
    await expect(page.locator(ORDER_ALARM_DIALOG)).toHaveCount(0);
    await ringingFor(order.id);
    await expect(alarm).toHaveAttribute('data-sound', /playing|blocked/);

    // Still ringing on another admin screen, and after a reload.
    await goto(page, '/admin/users');
    await ringingFor(order.id);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await ringingFor(order.id);

    // Opening the orders page silences it, and it stays silent.
    await alarm.getByRole('link', { name: 'عرض الطلبات' }).click();
    await expect(page).toHaveURL(/\/admin\/orders$/);
    await expect(alarm).toHaveCount(0);
    await expect(card(page, 'article', String(order.id).substring(0, 8))).toBeVisible();
    // Recorded as seen, so it will not ring again. (Checked directly: orders
    // other tests place in parallel may legitimately ring on the next screen.)
    await expect
        .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('@pizzaAzez_seen_pending_orders') || '[]')))
        .toContain(order.id);
});

test('admin builds a category and item, customers see it, then admin removes both', async ({ page }) => {
    const tag = stamp();
    const categoryName = `${NAME_PREFIX}cat${tag}`;
    const itemName = `${NAME_PREFIX}item${tag}`;

    // Category, through the modal.
    await signInAs(page, admin, '/admin/categories');
    await page.getByRole('button', { name: 'إضافة قسم' }).click();
    await page.getByPlaceholder(/اسم القسم/).fill(categoryName);
    await page.getByPlaceholder(/أيقونة القسم/).fill('🧪');
    await page.getByRole('button', { name: 'حفظ' }).click();
    await expect(page.getByText(categoryName)).toBeVisible();
    const category = (await api('/categories')).json.find((c) => c.name === categoryName);
    expect(category).toBeTruthy();

    // Item, through the full form.
    await goto(page, '/admin/menu/new');
    await page.getByPlaceholder('مثال: بيتزا مارجريتا').fill(itemName);
    await page.getByPlaceholder('مكونات الصنف وتفاصيله').fill('صنف اختبار');
    await page.getByPlaceholder('0.00').fill('55');
    await page.getByPlaceholder('مثال: 450').fill('320');
    await page.getByPlaceholder('مثال: ٢٠ دقيقة').fill('15 دقيقة');
    await page.getByRole('button', { name: categoryName, exact: true }).click();
    await page.getByRole('button', { name: 'حفظ' }).click();
    await expect(page).toHaveURL(/\/admin\/menu$/, { timeout: 15_000 });

    const listed = async () => (await api(`/menu?categoryId=${category.id}`)).json;
    const [item] = await listed();
    expect(item).toMatchObject({ name: itemName, price: 55, calories: 320, preparation_time: '15 دقيقة' });

    // A customer finds it on its item page.
    await signInAs(page, customer, `/item/${item.id}`);
    await expect(page.getByText(itemName).first()).toBeVisible();

    // Edit the price.
    await signInAs(page, admin, '/admin/menu');
    await page.getByPlaceholder('دوّر في المنيو...').fill(itemName);
    const row = card(page, 'article', itemName);
    await row.getByRole('link', { name: 'تعديل' }).click();
    await expect(page.getByPlaceholder('مثال: بيتزا مارجريتا')).toHaveValue(itemName);
    await page.getByPlaceholder('0.00').fill('60');
    await page.getByRole('button', { name: 'حفظ' }).click();
    await expect(page).toHaveURL(/\/admin\/menu$/, { timeout: 15_000 });
    expect((await api(`/menu/${item.id}`)).json.price).toBe(60);

    // Hide it: gone from the customer menu, back when shown again.
    await page.getByPlaceholder('دوّر في المنيو...').fill(itemName);
    await row.getByRole('button', { name: 'متاح', exact: true }).click();
    await expect(row.getByRole('button', { name: 'مش متاح' })).toBeVisible();
    expect(await listed()).toEqual([]);
    await row.getByRole('button', { name: 'مش متاح' }).click();
    await expect(row.getByRole('button', { name: 'متاح', exact: true })).toBeVisible();
    expect((await listed()).length).toBe(1);

    // Delete the item, then the category.
    await row.getByRole('button', { name: 'حذف' }).click();
    await dialog(page).getByRole('button', { name: 'حذف' }).click();
    await expect(row).toHaveCount(0);
    expect((await api(`/menu/${item.id}`)).status).toBe(404);

    await goto(page, '/admin/categories');
    await card(page, 'div.rounded-2xl', categoryName).getByRole('button', { name: 'حذف' }).click();
    await dialog(page).getByRole('button', { name: 'حذف' }).click();
    await expect(page.getByText(categoryName)).toHaveCount(0);
    expect((await api('/categories')).json.some((c) => c.id === category.id)).toBe(false);
});

test('a coupon made in admin discounts a real checkout, and stops once deleted', async ({ page }) => {
    const code = `${COUPON_PREFIX}${stamp()}`;

    await signInAs(page, admin, '/admin/coupons');
    await page.getByRole('button', { name: 'إضافة كوبون' }).click();
    await page.getByPlaceholder('مثلاً: PIZZA10').fill(code);
    await page.getByRole('button', { name: 'نسبة مئوية (%)' }).click();
    await page.getByPlaceholder('القيمة').fill('10');
    await page.getByRole('button', { name: 'حفظ' }).click();
    await expect(page.getByText(code)).toBeVisible();

    // Customer: cart → apply the code → checkout.
    await signInAs(page, customer, '/item/pz1');
    await page.getByText('L', { exact: true }).first().click();
    await page.getByRole('button', { name: /ضيف للسلة/ }).click();
    await goto(page, '/cart');
    await page.getByPlaceholder('اكتب كود الخصم').fill(code.toLowerCase());
    await page.getByRole('button', { name: 'تطبيق' }).click();
    await expect(page.getByText('اتطبّق:')).toBeVisible();
    await expect(page.getByText(`الخصم (${code})`)).toBeVisible();

    await page.getByRole('button', { name: /كمّل الطلب/ }).click();
    await expect(page.getByText(`خصم الكوبون (${code})`)).toBeVisible();
    await page.getByRole('button', { name: /الجمال/ }).first().click();
    await page.getByRole('button', { name: /تأكيد الطلب/ }).click();
    await expect(page).toHaveURL(/\/order-confirmation/, { timeout: 20_000 });

    const orders = (await as(admin, 'GET', '/admin/orders')).json.filter((o) => o.user_id === customer.user.id);
    expect(orders).toHaveLength(1);
    expect(orders[0].coupon_code).toBe(code);
    expect(Number(orders[0].discount)).toBeGreaterThan(0);

    // Admin deletes it; the cart now refuses it.
    await signInAs(page, admin, '/admin/coupons');
    await card(page, 'div.rounded-2xl', code).getByRole('button', { name: 'حذف' }).click();
    await dialog(page).getByRole('button', { name: 'حذف' }).click();
    await expect(page.getByText(code)).toHaveCount(0);
    expect((await as(customer, 'POST', '/coupons/validate', { code })).status).toBe(400);
});

test('a delivery zone made in admin is offered at checkout, repriced, then removed', async ({ page }) => {
    const zoneName = `${NAME_PREFIX}zone${stamp()}`;
    const zoneRow = () => card(page, 'div.rounded-2xl', zoneName);

    await signInAs(page, admin, '/admin/delivery-zones');
    await page.getByRole('button', { name: 'إضافة منطقة' }).click();
    await page.getByPlaceholder(/اسم المنطقة/).fill(zoneName);
    await page.getByPlaceholder('سعر التوصيل (ج.م)').fill('20');
    await page.getByRole('button', { name: 'حفظ' }).click();
    await expect(zoneRow()).toBeVisible();

    await zoneRow().getByRole('button', { name: 'تعديل' }).click();
    await expect(page.getByPlaceholder(/اسم المنطقة/)).toHaveValue(zoneName);
    await page.getByPlaceholder('سعر التوصيل (ج.م)').fill('25');
    await page.getByRole('button', { name: 'حفظ' }).click();
    // Not a text match on "25": the zone's own name carries digits.
    await expect
        .poll(async () => (await api('/delivery-zones')).json.find((z) => z.name === zoneName)?.price)
        .toBe(25);

    // The customer's checkout offers it.
    await signInAs(page, customer, '/item/pz1');
    await page.getByText('L', { exact: true }).first().click();
    await page.getByRole('button', { name: /ضيف للسلة/ }).click();
    await goto(page, '/checkout');
    await expect(page.getByRole('button', { name: new RegExp(zoneName) })).toBeVisible();

    await signInAs(page, admin, '/admin/delivery-zones');
    await zoneRow().getByRole('button', { name: 'حذف' }).click();
    await dialog(page).getByRole('button', { name: 'حذف' }).click();
    await expect(zoneRow()).toHaveCount(0);
    expect((await api('/delivery-zones')).json.some((z) => z.name === zoneName)).toBe(false);
});

test('admin suspends and reinstates a customer from the users screen', async ({ page }) => {
    const signIn = () =>
        api('/auth/login', { method: 'POST', body: { phone: customer.phone, password: customer.password } });

    await signInAs(page, admin, '/admin/users');
    await page.getByPlaceholder('دوّر بالاسم أو رقم التليفون...').fill(customer.phone);
    const row = card(page, 'article', customer.phone);

    await row.getByRole('button', { name: 'تعطيل' }).click();
    await dialog(page).getByRole('button', { name: 'تأكيد' }).click();
    await expect(row.getByText('معطل')).toBeVisible();
    expect((await signIn()).status).toBe(401);

    await row.getByRole('button', { name: 'تفعيل' }).click();
    await dialog(page).getByRole('button', { name: 'تأكيد' }).click();
    await expect(row.getByText('معطل')).toHaveCount(0);
    expect((await signIn()).status).toBe(200);
});

// ── customer ↔ admin ─────────────────────────────────────────────────────────

test('VIP: customer applies, admin accepts, VIP posts a story, admin grants credits and removes it', async ({ page }) => {
    await signInAs(page, customer, '/profile');
    await page.getByRole('button', { name: /انضم للـ VIP/ }).click();
    await expect(page.getByTestId('vip-fee')).toContainText('30 ج.م');
    await page.getByRole('button', { name: /اطلب العضوية/ }).click();
    await expect(page.getByText('الطلب قيد المراجعة')).toBeVisible();

    await signInAs(page, admin, '/admin/vip-requests');
    const request = card(page, 'article', customer.phone);
    await expect(request.getByText(/مستحق: 30 ج.م/)).toBeVisible();
    await request.getByRole('button', { name: 'قبول' }).click();
    // Approval first asks whether the 30 EGP fee was collected.
    await page.getByRole('button', { name: 'استلمت، فعّل العضوية' }).click();
    await expect(request).toHaveCount(0);

    // The customer, signed in afresh, is a VIP and can post a text story.
    const fresh = await login(customer.phone, customer.password);
    expect(fresh.user.vip_status).toBe('vip');
    const storyText = `${NAME_PREFIX}story${stamp()}`;
    await signInAs(page, fresh, '/profile');
    await expect(page.getByText('👑 عضو VIP')).toBeVisible();
    await goto(page, '/stories/create');
    await page.getByRole('button', { name: /^نص/ }).click();
    await page.getByPlaceholder('اكتب اللي عايز تشاركه…').fill(storyText);
    await page.getByRole('button', { name: /نشر النص/ }).click();
    // The composer navigates back as soon as it posts, so its toast can be gone
    // before it is seen; the story itself is the proof.
    await expect
        .poll(async () => (await api('/stories')).json.some((s) => s.title === storyText), { timeout: 15_000 })
        .toBe(true);

    // Admin grants extra stories from the users screen.
    await signInAs(page, admin, '/admin/users');
    await page.getByPlaceholder('دوّر بالاسم أو رقم التليفون...').fill(customer.phone);
    const userRow = card(page, 'article', customer.phone);
    await userRow.getByRole('button', { name: 'قصص إضافية' }).click();
    await dialog(page).getByRole('button').first().click();
    await expect(userRow.getByText(/إضافية\)/)).toBeVisible();

    // …and removes the story.
    await goto(page, '/admin/stories');
    const storyRow = page.locator('div.rounded-2xl').filter({ hasText: storyText });
    await storyRow.getByRole('button', { name: 'حذف' }).click();
    await dialog(page).getByRole('button', { name: 'حذف' }).click();
    await expect(page.getByText(storyText)).toHaveCount(0);
    expect((await api('/stories')).json.some((s) => s.title === storyText)).toBe(false);
});

test('admin revokes VIP from the users screen', async ({ page }) => {
    await makeVip(customer.user.id, admin.token);
    await signInAs(page, admin, '/admin/users');
    await page.getByPlaceholder('دوّر بالاسم أو رقم التليفون...').fill(customer.phone);
    const row = card(page, 'article', customer.phone);
    await row.getByRole('button', { name: 'إلغاء VIP' }).click();
    await dialog(page).getByRole('button', { name: 'تأكيد' }).click();
    await expect(row.getByRole('button', { name: 'VIP', exact: true })).toBeVisible();
    expect((await login(customer.phone, customer.password)).user.vip_status).toBe('none');
});

test('a suggestion sent by a customer reaches the admin', async ({ page }) => {
    const text = `${NAME_PREFIX}suggestion ${stamp()}`;
    await signInAs(page, customer, '/suggestions');
    await page.getByPlaceholder(/مثلاً: إضافة قسم جديد/).fill(text);
    await page.getByRole('button', { name: 'ابعت الاقتراح' }).click();
    await expect(page.getByText('شكراً ليك!')).toBeVisible();

    await signInAs(page, admin, '/admin/suggestions');
    await expect(page.getByText(text)).toBeVisible();
});

test('a customer reviews an item and the review shows on it', async ({ page }) => {
    // A throwaway item, so no real item's rating moves.
    const category = await as(admin, 'POST', '/admin/categories', { name: `${NAME_PREFIX}revcat${stamp()}`, icon: '🧪' });
    const item = await as(admin, 'POST', '/admin/menu', {
        name: `${NAME_PREFIX}revitem${stamp()}`, price: 40, category_id: category.json.id,
    });
    const comment = `ممتاز ${stamp()}`;

    await signInAs(page, customer, `/item/${item.json.id}`);
    // Wait for the reviews to load, then tap each control only once it's in
    // the open: on the Pixel 7 profile Playwright scrolls targets to the very
    // bottom edge, under the fixed add-to-cart bar and tab bar.
    await expect(page.getByText(/مفيش تقييمات لسه/)).toBeVisible();
    await tapInOpen(page.getByRole('button', { name: /ضيف تقييم/ }));
    await tapInOpen(page.getByRole('button', { name: '4 نجوم' }));
    await page.getByPlaceholder('اكتب رأيك هنا...').fill(comment);
    await tapInOpen(page.getByRole('button', { name: /ابعت التقييم/ }));
    await expect(page.getByText('تقييمك وصل، شكراً!')).toBeVisible();
    await expect(page.getByText(comment)).toBeVisible();

    const reviews = (await api(`/menu/${item.json.id}/reviews`)).json;
    expect(reviews).toEqual([expect.objectContaining({ rating: 4, comment })]);
    expect((await api(`/menu/${item.json.id}`)).json.rating).toBe(4);
});

// ── customer only ────────────────────────────────────────────────────────────

test('a customer favourites an item and removes it again', async ({ page }) => {
    await signInAs(page, customer, '/menu');
    await page.getByRole('button', { name: 'ضيف للمفضلة' }).first().click();
    await expect(page.getByRole('button', { name: 'شيل من المفضلة' }).first()).toBeVisible();

    await goto(page, '/favorites');
    const remove = page.getByRole('button', { name: 'شيل من المفضلة' });
    await expect(remove).toHaveCount(1);
    await remove.click();
    await expect(page.getByRole('button', { name: 'شيل من المفضلة' })).toHaveCount(0);
});

test('a customer signs out from the profile', async ({ page }) => {
    await signInAs(page, customer, '/profile');
    await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
    await dialog(page).getByRole('button', { name: 'خروج' }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
    expect(await page.evaluate(() => localStorage.getItem('@pizzaAzez_auth'))).toBeNull();

    await goto(page, '/profile');
    await expect(page).toHaveURL(/\/login/);
});
