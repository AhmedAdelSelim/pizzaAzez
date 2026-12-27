import { expect, test } from '@playwright/test';
import {
    api,
    cleanupAll,
    createTestUser,
    deleteTestUser,
    login,
    NAME_PREFIX,
    uniquePhone,
    uniqueUsername,
} from '../helpers/fixtures.js';

const register = (body) => api('/auth/register', { method: 'POST', body });

const validBody = (overrides = {}) => ({
    name: `${NAME_PREFIX}username`,
    username: uniqueUsername(),
    phone: uniquePhone(),
    password: 'Test1234',
    address: 'اختبار',
    ...overrides,
});

test.afterAll(async () => {
    await cleanupAll();
});

test.describe('username at registration', () => {
    test('is stored on the new account', async () => {
        const body = validBody();
        const { status, json } = await register(body);
        try {
            expect(status).toBe(200);
            expect(json.user.username).toBe(body.username);
        } finally {
            await deleteTestUser(json?.user?.id);
        }
    });

    test('is required', async () => {
        const { status, json } = await register(validBody({ username: undefined }));
        expect(status).toBe(400);
        expect(json.message).toContain('اسم المستخدم');
    });

    test('is trimmed before storing', async () => {
        const name = uniqueUsername();
        const { status, json } = await register(validBody({ username: `  ${name}  ` }));
        try {
            expect(status).toBe(200);
            expect(json.user.username).toBe(name);
        } finally {
            await deleteTestUser(json?.user?.id);
        }
    });

    for (const [label, username] of [
        ['too short', 'ab'],
        ['too long', 'a'.repeat(21)],
        ['containing a symbol', 'ahmed!'],
        ['containing a tag', 'a<b>c'],
        ['blank', '   '],
    ]) {
        test(`rejects a username ${label}`, async () => {
            const { status } = await register(validBody({ username }));
            expect(status).toBe(400);
        });
    }

    for (const reserved of ['admin', 'Admin', 'support', 'root']) {
        test(`refuses the reserved name "${reserved}"`, async () => {
            const { status, json } = await register(validBody({ username: reserved }));
            expect(status).toBe(400);
            expect(json.message).toContain('مش متاح');
        });
    }

    // Usernames may be in any language, with spaces, digits, _ and .
    for (const [label, base] of [
        ['in Arabic', 'زيزو'],
        ['with a space', 'ahmed ali'],
        ['starting with a digit', '1ahmed'],
    ]) {
        test(`accepts a username ${label}`, async () => {
            const username = `${base}${String(Date.now()).slice(-5)}`;
            const { status, json } = await register(validBody({ username }));
            try {
                expect(status).toBe(200);
                expect(json.user.username).toBe(username);
            } finally {
                await deleteTestUser(json?.user?.id);
            }
        });
    }

    test('accepts letters, digits, underscore and dot', async () => {
        const username = `ok_${String(Date.now()).slice(-6)}.x`;
        const { status, json } = await register(validBody({ username }));
        try {
            expect(status).toBe(200);
            expect(json.user.username).toBe(username);
        } finally {
            await deleteTestUser(json?.user?.id);
        }
    });
});

test.describe('username uniqueness', () => {
    test('refuses one that is already taken', async () => {
        const first = await createTestUser({ name: 'unique' });
        try {
            const { status, json } = await register(validBody({ username: first.username }));
            expect(status).toBe(400);
            expect(json.message).toContain('محجوز');
        } finally {
            await deleteTestUser(first.user.id);
        }
    });

    test('is case-insensitive', async () => {
        const first = await createTestUser({ name: 'case' });
        try {
            const { status } = await register(
                validBody({ username: first.username.toUpperCase() })
            );
            expect(status).toBe(400);
        } finally {
            await deleteTestUser(first.user.id);
        }
    });
});

test.describe('username is not a credential', () => {
    test('login still works by phone', async () => {
        const created = await createTestUser({ name: 'byphone' });
        try {
            const signedIn = await login(created.phone, created.password);
            expect(signedIn.token).toBeTruthy();
            expect(signedIn.user.username).toBe(created.username);
        } finally {
            await deleteTestUser(created.user.id);
        }
    });

    test('login by username is not accepted', async () => {
        const created = await createTestUser({ name: 'notlogin' });
        try {
            const { status } = await api('/auth/login', {
                method: 'POST',
                body: { phone: created.username, password: created.password },
            });
            expect(status).toBe(401);
        } finally {
            await deleteTestUser(created.user.id);
        }
    });

    test('cannot be changed through a profile update', async () => {
        const created = await createTestUser({ name: 'immutable' });
        try {
            await api('/profile', {
                method: 'PUT',
                token: created.token,
                body: { username: 'hijacked' },
            });
            const { json } = await api('/profile', { token: created.token });
            expect(json.username).toBe(created.username);
        } finally {
            await deleteTestUser(created.user.id);
        }
    });
});

test.describe('phone at registration', () => {
    // Accounts need an Egyptian mobile: 010 / 011 / 012 / 015 + 8 digits.
    for (const [label, phone] of [
        ['with letters', '0101abc4567'],
        ['too short', '0101234567'],
        ['on a prefix Egypt does not use', '01312345678'],
        ['from another country', '+447911123456'],
        ['that is a landline', '0223456789'],
    ]) {
        test(`rejects a phone ${label}`, async () => {
            const { status, json } = await register(validBody({ phone }));
            expect(status).toBe(400);
            expect(json.message).toContain('موبايل مصري');
        });
    }

    test('accepts Arabic digits, spaces and +20, and stores one form', async () => {
        const plain = uniquePhone();
        const arabic = plain.replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
        const spaced = `+20 ${plain.slice(1, 4)} ${plain.slice(4, 7)} ${plain.slice(7)}`;
        const ids = [];
        try {
            const a = await register(validBody({ phone: arabic }));
            expect(a.status, a.json?.message).toBe(200);
            ids.push(a.json.user.id);
            expect(a.json.user.phone).toBe(plain);

            // The same number spelled differently is the same account.
            const b = await register(validBody({ phone: spaced }));
            expect(b.status).toBe(400);
            expect(b.json.message).toContain('متسجّل');

            // And signing in works whichever way it is typed.
            const login = await api('/auth/login', { method: 'POST', body: { phone: spaced, password: 'Test1234' } });
            expect(login.status, login.json?.message).toBe(200);
            expect(login.json.user.id).toBe(a.json.user.id);
        } finally {
            for (const id of ids) await deleteTestUser(id);
        }
    });

    test('refuses a phone another account already uses', async () => {
        const first = validBody();
        const { status, json } = await register(first);
        try {
            expect(status).toBe(200);
            const again = await register(validBody({ phone: first.phone }));
            expect(again.status).toBe(400);
            expect(again.json.message).toContain('متسجّل');
        } finally {
            await deleteTestUser(json?.user?.id);
        }
    });
});
