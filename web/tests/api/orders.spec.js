import { expect, test } from '@playwright/test';
import {
    api,
    cleanupAll,
    createTestUser,
    deleteTestUser,
    loginAdmin,
    placeOrder,
} from '../helpers/fixtures.js';

let admin;
let customer;

test.beforeAll(async () => {
    admin = await loginAdmin();
});

test.beforeEach(async () => {
    customer = await createTestUser({ name: 'orders' });
});

test.afterEach(async () => {
    await deleteTestUser(customer?.user?.id);
});

test.afterAll(async () => {
    await cleanupAll();
});

test.describe('order validation', () => {
    // The web form checked these, but the API did not — so anything that was
    // not the web form could create an order the kitchen had no way to deliver.
    const missing = [
        ['no address', { address: undefined }],
        ['a blank address', { address: '   ' }],
        ['no phone', { phone: undefined }],
        ['a blank phone', { phone: '  ' }],
        ['a phone that is not Egyptian', { phone: '+447911123456' }],
        ['no items', { items: [] }],
    ];

    for (const [label, overrides] of missing) {
        test(`rejects an order with ${label}`, async () => {
            const res = await api('/orders', {
                method: 'POST',
                token: customer.token,
                body: {
                    items: [{ id: 'pz1', name: 'مارجريتا', price: 125, quantity: 1, selectedSize: 'L' }],
                    address: 'الزرقا - اختبار',
                    phone: '01500000000',
                    total: 170,
                    deliveryZone: 'الجمال',
                    ...overrides,
                },
            });
            expect(res.status).toBe(400);
        });
    }

    test('charges menu prices, not the prices the browser sends', async () => {
        const order = await placeOrder(customer.token, {
            items: [
                { id: 'pz1', name: 'x', price: 1, quantity: 2, selectedSize: 'L', toppings: ['cheese', 'made-up'] },
            ],
            total: 999,
            deliveryFee: 0,
            discount: 500,
        });
        // (L 125 + cheese 20) × 2 + delivery 45; the unknown topping is dropped.
        expect(order.items[0].price).toBe(145);
        expect(order.items[0].selectedExtras).toEqual(['موتزاريلا زيادة']);
        expect(Number(order.total)).toBe(335);
        expect(Number(order.delivery_fee)).toBe(45);
        expect(Number(order.discount)).toBe(0);
    });

    test('refuses an order whose real total is more than the customer was shown', async () => {
        const res = await api('/orders', {
            method: 'POST',
            token: customer.token,
            body: {
                items: [{ id: 'pz1', name: 'مارجريتا', price: 1, quantity: 1, selectedSize: 'L' }],
                address: 'الزرقا - اختبار',
                phone: '01500000000',
                deliveryZone: 'الجمال',
                total: 46,
            },
        });
        expect(res.status).toBe(400);
        expect(res.json.message).toContain('170');
    });

    test('trims the address and phone it stores', async () => {
        const order = await placeOrder(customer.token, {
            address: '  الزرقا - اختبار  ',
            phone: ' 01500000000 ',
        });
        expect(order.address).toBe('الزرقا - اختبار');
        expect(order.phone).toBe('01500000000');
    });
});

test.describe('order lifecycle', () => {
    test('a new order starts at استلمنا الطلب', async () => {
        const order = await placeOrder(customer.token);
        // 'pending' is the key the tracker maps to استلمنا الطلب. Orders used to be
        // created as 'preparing', which skipped the first step of the journey.
        expect(order.status).toBe('pending');
    });

    test('only an admin can change the status', async () => {
        const order = await placeOrder(customer.token);

        const asCustomer = await api(`/admin/orders/${order.id}/status`, {
            method: 'PUT',
            token: customer.token,
            body: { status: 'delivered' },
        });
        expect(asCustomer.status).toBe(403);

        const asAdmin = await api(`/admin/orders/${order.id}/status`, {
            method: 'PUT',
            token: admin.token,
            body: { status: 'preparing' },
        });
        expect(asAdmin.status).toBe(200);
        expect(asAdmin.json.status).toBe('preparing');
    });

    test('walks the full status progression', async () => {
        const order = await placeOrder(customer.token);
        for (const status of ['preparing', 'baking', 'shipping', 'delivered']) {
            const res = await api(`/admin/orders/${order.id}/status`, {
                method: 'PUT',
                token: admin.token,
                body: { status },
            });
            expect(res.status, `transition to ${status}`).toBe(200);
            expect(res.json.status).toBe(status);
        }
    });

    test('rejects an unknown status', async () => {
        const order = await placeOrder(customer.token);
        const res = await api(`/admin/orders/${order.id}/status`, {
            method: 'PUT',
            token: admin.token,
            body: { status: 'not-a-real-status' },
        });
        expect(res.status).toBe(400);
    });

    test('will not reopen a finished order', async () => {
        const order = await placeOrder(customer.token);
        await api(`/admin/orders/${order.id}/status`, {
            method: 'PUT',
            token: admin.token,
            body: { status: 'delivered' },
        });

        const reopen = await api(`/admin/orders/${order.id}/status`, {
            method: 'PUT',
            token: admin.token,
            body: { status: 'preparing' },
        });
        expect(reopen.status).toBe(400);
    });
});

test.describe('cancellation', () => {
    // Customers do not cancel their own orders, at any status. The endpoint is
    // kept rather than removed so the already-installed RN app gets a readable
    // refusal instead of a 404 — see isCancellable in constants/orderStatus.
    for (const status of ['pending', 'preparing']) {
        test(`a customer cannot cancel a ${status} order`, async () => {
            const order = await placeOrder(customer.token);
            if (status !== 'pending') {
                await api(`/admin/orders/${order.id}/status`, {
                    method: 'PUT',
                    token: admin.token,
                    body: { status },
                });
            }

            const res = await api(`/orders/${order.id}/cancel`, { method: 'PUT', token: customer.token });
            expect(res.status).toBe(400);
            expect(res.json.message).toContain('مينفعش تلغي الطلب');

            // and the order is left exactly as it was
            const mine = await api('/orders', { token: customer.token });
            expect(mine.json.find((o) => o.id === order.id).status).toBe(status);
        });
    }

    test('a customer cannot cancel somebody else\u2019s order', async () => {
        const order = await placeOrder(customer.token);
        const other = await createTestUser({ name: 'intruder' });
        try {
            const res = await api(`/orders/${order.id}/cancel`, { method: 'PUT', token: other.token });
            expect(res.status).toBe(400);

            const mine = await api('/orders', { token: customer.token });
            expect(mine.json.find((o) => o.id === order.id).status).toBe('pending');
        } finally {
            await deleteTestUser(other.user.id);
        }
    });

    // The admin path is unaffected: rejecting an order is how a cancellation is
    // recorded, and that must keep working — with the reason the customer sees.
    test('an admin can still cancel an order, giving a reason', async () => {
        const order = await placeOrder(customer.token);
        const res = await api(`/admin/orders/${order.id}/status`, {
            method: 'PUT',
            token: admin.token,
            body: { status: 'cancelled', reason: '  العنوان ده برّه منطقة التوصيل  ' },
        });
        expect(res.status).toBe(200);
        expect(res.json.status).toBe('cancelled');

        const mine = (await api('/orders', { token: customer.token })).json.find((o) => o.id === order.id);
        expect(mine.rejection_reason).toBe('العنوان ده برّه منطقة التوصيل');
    });

    test('an admin cannot reject without a reason', async () => {
        const order = await placeOrder(customer.token);
        for (const body of [{ status: 'cancelled' }, { status: 'cancelled', reason: '   ' }]) {
            const res = await api(`/admin/orders/${order.id}/status`, { method: 'PUT', token: admin.token, body });
            expect(res.status, JSON.stringify(body)).toBe(400);
        }
        const tooLong = await api(`/admin/orders/${order.id}/status`, {
            method: 'PUT',
            token: admin.token,
            body: { status: 'cancelled', reason: 'x'.repeat(301) },
        });
        expect(tooLong.status).toBe(400);

        const mine = (await api('/orders', { token: customer.token })).json.find((o) => o.id === order.id);
        expect(mine.status).toBe('pending');
    });
});

test.describe('order visibility', () => {
    test('a customer sees only their own orders', async () => {
        const mine = await placeOrder(customer.token);
        const other = await createTestUser({ name: 'other' });
        try {
            await placeOrder(other.token);

            const list = await api('/orders', { token: customer.token });
            expect(list.status).toBe(200);
            expect(list.json.every((o) => o.user_id === customer.user.id)).toBe(true);
            expect(list.json.some((o) => o.id === mine.id)).toBe(true);
        } finally {
            await deleteTestUser(other.user.id);
        }
    });

    test('the admin list carries the customer name, not just the phone', async () => {
        // The admin card and the printed ticket both need a name to call the
        // customer by; orders themselves only store user_id.
        const order = await placeOrder(customer.token);
        const list = await api('/admin/orders', { token: admin.token });
        const mine = list.json.find((o) => o.id === order.id);
        expect(mine.customer_name).toBe(customer.user.name);
    });

    test('an admin sees the order in the admin list', async () => {
        const order = await placeOrder(customer.token);
        const list = await api('/admin/orders', { token: admin.token });
        expect(list.status).toBe(200);
        expect(list.json.some((o) => o.id === order.id)).toBe(true);
    });
});
