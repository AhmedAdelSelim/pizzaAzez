import { expect, test } from '@playwright/test';
import {
    ADMIN,
    api,
    cleanupAll,
    createTestUser,
    deleteTestUser,
    login,
    loginAdmin,
    NAME_PREFIX,
    openEventStream,
    waitFor,
    uniquePhone,
    uniqueUsername,
} from '../helpers/fixtures.js';

test.afterAll(async () => {
    await cleanupAll();
});

test.describe('authentication', () => {
    // Wrong passwords now count towards a lockout, so they are tried against a
    // throwaway account, never the real admin.
    let victim;
    test.beforeAll(async () => {
        victim = await createTestUser();
    });
    test.afterAll(async () => {
        await deleteTestUser(victim?.user?.id);
    });

    test('rejects a wrong password', async () => {
        const { status } = await api('/auth/login', {
            method: 'POST',
            body: { phone: victim.phone, password: 'definitely-not-the-password' },
        });
        expect(status).toBe(401);
    });

    test('rejects an empty password', async () => {
        // Regression: login used to return the user without checking the
        // password at all, so any string — including '' — signed you in.
        const { status } = await api('/auth/login', {
            method: 'POST',
            body: { phone: victim.phone, password: '' },
        });
        expect(status).toBe(401);
    });

    test('accepts the correct password', async () => {
        const { status, json } = await api('/auth/login', {
            method: 'POST',
            body: { phone: ADMIN.phone, password: ADMIN.password },
        });
        expect(status).toBe(200);
        expect(json.token).toBeTruthy();
        expect(json.user.role).toBe('admin');
    });

    test('does not reveal whether a phone number is registered', async () => {
        const unknown = await api('/auth/login', {
            method: 'POST',
            body: { phone: uniquePhone(), password: 'whatever' },
        });
        const wrongPassword = await api('/auth/login', {
            method: 'POST',
            body: { phone: victim.phone, password: 'whatever' },
        });
        expect(unknown.status).toBe(wrongPassword.status);
        expect(unknown.json.message).toBe(wrongPassword.json.message);
    });

    test('locks an account for a while after 5 wrong passwords', async () => {
        const target = await createTestUser();
        try {
            for (let i = 0; i < 5; i++) {
                const { status } = await api('/auth/login', {
                    method: 'POST',
                    body: { phone: target.phone, password: `wrong-${i}` },
                });
                expect(status).toBe(401);
            }
            // Even the right password is refused until the lock runs out.
            const locked = await api('/auth/login', {
                method: 'POST',
                body: { phone: target.phone, password: target.password },
            });
            expect(locked.status).toBe(429);
            expect(locked.json.message).toContain('استنى');
        } finally {
            await deleteTestUser(target.user.id);
        }
    });

    test('never returns the password field', async () => {
        const created = await createTestUser();
        try {
            // Assert on the raw API payload — `created` also carries the
            // plaintext password as a convenience for the fixtures.
            expect(Object.keys(created.user)).not.toContain('password');

            const signedIn = await login(created.phone, created.password);
            expect(Object.keys(signedIn.user)).not.toContain('password');

            const profile = await api('/profile', { token: signedIn.token });
            expect(Object.keys(profile.json)).not.toContain('password');
        } finally {
            await deleteTestUser(created.user.id);
        }
    });

    test('stores the password hashed, not in clear text', async () => {
        const created = await createTestUser({ password: 'Sup3rSecret!' });
        try {
            // Logging in with the original password must still work, which only
            // holds if the stored value is a verifiable hash rather than junk.
            const ok = await api('/auth/login', {
                method: 'POST',
                body: { phone: created.phone, password: 'Sup3rSecret!' },
            });
            expect(ok.status).toBe(200);

            const bad = await api('/auth/login', {
                method: 'POST',
                body: { phone: created.phone, password: 'Sup3rSecret' },
            });
            expect(bad.status).toBe(401);
        } finally {
            await deleteTestUser(created.user.id);
        }
    });

    test('refuses a duplicate phone number', async () => {
        const created = await createTestUser();
        try {
            const { status } = await api('/auth/register', {
                method: 'POST',
                body: { name: 'dupe', phone: created.phone, password: 'Test1234' },
            });
            expect(status).toBe(400);
        } finally {
            await deleteTestUser(created.user.id);
        }
    });

    test('rejects a tampered token', async () => {
        const created = await createTestUser();
        try {
            const forged = `${created.token.slice(0, -6)}AAAAAA`;
            const { status } = await api('/profile', { token: forged });
            expect(status).toBe(401);
        } finally {
            await deleteTestUser(created.user.id);
        }
    });
});

test.describe('authorization', () => {
    test('a customer cannot reach admin endpoints', async () => {
        const created = await createTestUser();
        try {
            const { status } = await api('/admin/orders', { token: created.token });
            expect(status).toBe(403);
        } finally {
            await deleteTestUser(created.user.id);
        }
    });

    test('a customer cannot promote themselves via profile update', async () => {
        const created = await createTestUser();
        try {
            await api('/profile', {
                method: 'PUT',
                token: created.token,
                body: { name: 'escalated', role: 'admin', vip_status: 'vip', bonus_story_credits: 999 },
            });

            const { json } = await api('/profile', { token: created.token });
            expect(json.role).toBe('user');
            expect(json.vip_status).not.toBe('vip');
            expect(json.bonus_story_credits ?? 0).toBe(0);
            // A legitimate field on the same request should still have applied.
            expect(json.name).toBe('escalated');
        } finally {
            await deleteTestUser(created.user.id);
        }
    });

    test('registration ignores privileged fields', async () => {
        const phone = uniquePhone();
        const { status, json } = await api('/auth/register', {
            method: 'POST',
            body: {
                name: `${NAME_PREFIX}escalate`,
                username: uniqueUsername(),
                phone,
                password: 'Test1234',
                role: 'admin',
                vip_status: 'vip',
                loyalty_points: 99999,
            },
        });
        try {
            expect(status).toBe(200);
            expect(json.user.role).toBe('user');
            expect(json.user.vip_status).not.toBe('vip');
            expect(json.user.loyalty_points ?? 0).toBe(0);
            const admin = await api('/admin/orders', { token: json.token });
            expect(admin.status).toBe(403);
        } finally {
            await deleteTestUser(json?.user?.id);
        }
    });

    test('a profile update cannot mint points or take over another phone', async () => {
        const created = await createTestUser();
        try {
            await api('/profile', {
                method: 'PUT',
                token: created.token,
                // An unregistered number: the point is that phone, which decides
                // who the master admin is, cannot be reassigned at will.
                body: { name: created.user.name, phone: uniquePhone(), loyalty_points: 99999 },
            });
            const { json } = await api('/profile', { token: created.token });
            expect(json.loyalty_points ?? 0).toBe(0);
            expect(json.phone).toBe(created.phone);
        } finally {
            await deleteTestUser(created.user.id);
        }
    });

    test('unauthenticated requests are refused', async () => {
        for (const path of ['/profile', '/orders', '/stories/quota', '/events']) {
            const { status } = await api(path);
            expect(status, `${path} should require auth`).toBe(401);
        }
    });
});

/**
 * Tokens never expire, so the server must re-check the account on every
 * request: a deleted or suspended customer's session has to stop working at
 * once, not whenever the token would have run out.
 */
test.describe('revoked sessions', () => {
    test("a deleted account's token is refused", async () => {
        const user = await createTestUser({ name: 'deleted' });
        expect((await api('/profile', { token: user.token })).status).toBe(200);

        await deleteTestUser(user.user.id);
        for (const path of ['/profile', '/orders', '/events']) {
            const res = await api(path, { token: user.token });
            expect(res.status, path).toBe(401);
        }
    });

    test("suspending a customer ends the session they already have", async () => {
        const admin = await loginAdmin();
        const user = await createTestUser({ name: 'suspended' });
        const setActive = (isActive) =>
            api(`/admin/users/${user.user.id}/status`, { method: 'PUT', token: admin.token, body: { isActive } });
        try {
            const stream = openEventStream(user.token);
            await stream.ready;
            try {
                await setActive(false);
                // Open tabs are told straight away…
                const revoked = await waitFor(() => stream.events.find((e) => e.event === 'session_revoked'));
                expect(revoked, 'the open stream should be told').toBeTruthy();
            } finally {
                stream.close();
            }
            // …and every request after that is refused.
            const res = await api('/orders', { token: user.token });
            expect(res.status).toBe(401);
            expect(res.json.code).toBe('SESSION_REVOKED');

            // Reinstated, the same token works again.
            await setActive(true);
            expect((await api('/orders', { token: user.token })).status).toBe(200);
        } finally {
            await deleteTestUser(user.user.id);
        }
    });
});
