import { expect, test } from '@playwright/test';
import { api, cleanupAll, deleteTestUser, NAME_PREFIX, uniquePhone, uniqueUsername } from '../helpers/fixtures.js';

test.afterAll(async () => {
    await cleanupAll();
});

const ORDER = {
    items: [{ id: 'pz1', name: 'مارمريتا', price: 125, quantity: 1, selectedSize: 'L' }],
    address: 'الزرقا - اختبار',
    phone: '01990000000',
    // 125 + 45 delivery − 12 (10% birthday off 125, rounded down).
    total: 158,
    deliveryZone: 'الجمال',
    deliveryFee: 45,
    discount: 12,
    paymentMethod: 'cod',
    birthdayDiscount: true,
};

// The API compares birthdays with today's date in Egypt.
const todayCairo = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());

test('the birthday discount is good for one order per birthday', async () => {
    const reg = await api('/auth/register', {
        method: 'POST',
        body: {
            name: `${NAME_PREFIX}birthday`,
            username: uniqueUsername(),
            phone: uniquePhone(),
            password: 'Test1234',
            address: 'اختبار',
            birthday: todayCairo(),
        },
    });
    expect(reg.status).toBe(200);
    const { token, user } = reg.json;
    try {
        const before = await api('/loyalty/birthday', { token });
        expect(before.json.has_discount).toBe(true);

        const first = await api('/orders', { method: 'POST', token, body: ORDER });
        expect(first.status).toBe(200);

        // Spent: no longer offered, and a second order claiming it is refused.
        const after = await api('/loyalty/birthday', { token });
        expect(after.json.has_discount).toBe(false);
        const second = await api('/orders', { method: 'POST', token, body: ORDER });
        expect(second.status).toBe(400);
        expect(second.json.message).toContain('اتستخدم قبل كده');
    } finally {
        await deleteTestUser(user?.id);
    }
});

test('the birthday discount is refused on any other day', async () => {
    const notToday = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
    const reg = await api('/auth/register', {
        method: 'POST',
        body: {
            name: `${NAME_PREFIX}birthday`,
            username: uniqueUsername(),
            phone: uniquePhone(),
            password: 'Test1234',
            address: 'اختبار',
            birthday: notToday,
        },
    });
    expect(reg.status).toBe(200);
    try {
        const res = await api('/orders', { method: 'POST', token: reg.json.token, body: ORDER });
        expect(res.status).toBe(400);
        expect(res.json.message).toContain('يوم عيد ميلادك');
    } finally {
        await deleteTestUser(reg.json.user?.id);
    }
});

test('a customer cannot change their birthday once it is set', async () => {
    const reg = await api('/auth/register', {
        method: 'POST',
        body: {
            name: `${NAME_PREFIX}birthday-lock`,
            username: uniqueUsername(),
            phone: uniquePhone(),
            password: 'Test1234',
            address: 'اختبار',
            birthday: '1995-03-14',
        },
    });
    expect(reg.status).toBe(200);
    try {
        const moved = await api('/profile', {
            method: 'PUT',
            token: reg.json.token,
            body: { birthday: todayCairo() },
        });
        expect(moved.status).toBe(400);
        expect(moved.json.message).toContain('تاريخ الميلاد');

        // Sending the same date (or leaving it out) is fine.
        const same = await api('/profile', {
            method: 'PUT',
            token: reg.json.token,
            body: { name: `${NAME_PREFIX}birthday-lock`, birthday: '1995-03-14' },
        });
        expect(same.status).toBe(200);
    } finally {
        await deleteTestUser(reg.json.user?.id);
    }
});

test('the store status endpoint says whether orders are being taken', async () => {
    const res = await api('/store-status');
    expect(res.status).toBe(200);
    expect(typeof res.json.open).toBe('boolean');
});
