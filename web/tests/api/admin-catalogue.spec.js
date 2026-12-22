import { expect, test } from '@playwright/test';
import {
    api,
    cleanupAll,
    COUPON_PREFIX,
    createTestUser,
    deleteTestUser,
    loginAdmin,
    NAME_PREFIX,
} from '../helpers/fixtures.js';

let admin;
let customer;

test.beforeAll(async () => {
    admin = await loginAdmin();
    customer = await createTestUser({ name: 'catalogue' });
});

test.afterAll(async () => {
    await deleteTestUser(customer?.user?.id);
    await cleanupAll();
});

const as = (who, method, path, body) => api(path, { method, token: who.token, body });

test('a menu item can be added, edited, hidden and deleted', async () => {
    // Its own category, so a real customer never meets it while browsing one.
    const category = await as(admin, 'POST', '/admin/categories', { name: `${NAME_PREFIX}cat`, icon: '🍕' });
    expect(category.status).toBe(200);
    expect((await api('/categories')).json.some((c) => c.id === category.json.id)).toBe(true);

    const created = await as(admin, 'POST', '/admin/menu', {
        name: `${NAME_PREFIX}item`,
        price: '50',
        category_id: category.json.id,
    });
    expect(created.status).toBe(200);
    expect(created.json.price).toBe(50);
    const path = `/admin/menu/${created.json.id}`;
    const listed = async () =>
        (await api(`/menu?categoryId=${category.json.id}`)).json.some((i) => i.id === created.json.id);

    const edited = await as(admin, 'PUT', path, { price: 65 });
    expect(edited.json.price).toBe(65);
    expect((await api(`/menu/${created.json.id}`)).json.price).toBe(65);

    expect(await listed()).toBe(true);
    await as(admin, 'PUT', `${path}/availability`, { is_available: false });
    expect(await listed()).toBe(false);

    expect((await as(admin, 'DELETE', path)).status).toBe(200);
    expect((await api(`/menu/${created.json.id}`)).status).toBe(404);
    expect((await as(admin, 'DELETE', `/admin/categories/${category.json.id}`)).status).toBe(200);
    expect((await api('/categories')).json.some((c) => c.id === category.json.id)).toBe(false);
});

test('a coupon works while active and stops once deleted', async () => {
    const code = `${COUPON_PREFIX}${Date.now()}`;
    const validate = (value) => as(customer, 'POST', '/coupons/validate', { code: value });

    const created = await as(admin, 'POST', '/admin/coupons', {
        code, type: 'percentage', value: 15, is_active: true,
    });
    expect(created.status).toBe(200);

    const valid = await validate(code.toLowerCase());
    expect(valid.status).toBe(200);
    expect(valid.json.value).toBe(15);

    expect((await as(admin, 'DELETE', `/admin/coupons/${created.json.id}`)).status).toBe(200);
    expect((await validate(code)).status).toBe(400);
});

test('an inactive coupon is refused', async () => {
    const code = `${COUPON_PREFIX}OFF${Date.now()}`;
    const created = await as(admin, 'POST', '/admin/coupons', {
        code, type: 'percentage', value: 15, is_active: false,
    });
    expect(created.status).toBe(200);
    const res = await as(customer, 'POST', '/coupons/validate', { code });
    expect(res.status).toBe(400);
});

test('a delivery zone can be added, repriced and deleted', async () => {
    const created = await as(admin, 'POST', '/admin/delivery-zones', { name: `${NAME_PREFIX}zone`, price: 20 });
    expect(created.status).toBe(200);
    const path = `/admin/delivery-zones/${created.json.id}`;
    const find = async () => (await api('/delivery-zones')).json.find((z) => z.id === created.json.id);

    await as(admin, 'PUT', path, { price: 35 });
    expect((await find()).price).toBe(35);
    expect((await as(admin, 'DELETE', path)).status).toBe(200);
    expect(await find()).toBeUndefined();
});

test('a suspended customer cannot sign in until reinstated', async () => {
    const signIn = () =>
        api('/auth/login', { method: 'POST', body: { phone: customer.phone, password: customer.password } });
    const path = `/admin/users/${customer.user.id}/status`;

    await as(admin, 'PUT', path, { isActive: false });
    expect((await signIn()).status).toBe(401);
    await as(admin, 'PUT', path, { isActive: true });
    expect((await signIn()).status).toBe(200);
});

test('a customer cannot change the catalogue', async () => {
    for (const [method, path, body] of [
        ['POST', '/admin/menu', { name: 'x', price: 1, category_id: '6' }],
        ['POST', '/admin/coupons', { code: `${COUPON_PREFIX}NO`, type: 'percentage', value: 100, is_active: true }],
        ['POST', '/admin/categories', { name: 'x' }],
        ['POST', '/admin/delivery-zones', { name: 'x', price: 0 }],
        ['POST', '/admin/broadcast', { title: 'x', body: 'x' }],
    ]) {
        expect((await as(customer, method, path, body)).status, path).toBe(403);
    }
});
