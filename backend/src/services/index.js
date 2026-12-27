const {
    userRepository,
    categoryRepository,
    menuItemRepository,
    orderRepository,
    deliveryZoneRepository,
    storyRepository,
    couponRepository,
    reviewRepository,
} = require('../repositories');
const sseService = require('./sseService');
const { ORDER_STATUS, isCancellable } = require('../constants/orderStatus');
const { hash: hashPassword, verify: verifyPassword } = require('../utils/password');
const { sanitizeUser } = require('../utils/sanitizeUser');
const { runInBackground } = require('../utils/background');
const { pickFields, REGISTER_FIELDS, PROFILE_FIELDS } = require('../utils/userFields');
const { newestFirst } = require('../utils/orders');
const loyaltyService = require('./loyaltyService');
const { validateUsername } = require('../utils/username');
const { validatePhone, normalizeEgyptPhone, loginCandidates } = require('../utils/phone');
const { priceLines, couponDiscount, deliveryFeeFor, round2 } = require('../utils/pricing');
const { etaText } = require('../utils/eta');

/**
 * Case-insensitive username lookup.
 *
 * The repository's `.eq` is case-sensitive, and the unique index is on
 * `lower(username)` — so a plain equality check would let "Ahmed" through when
 * "ahmed" exists, only for the insert to fail with a raw Postgres error.
 * This exists to produce a readable message; the index is still the real guard
 * against a race between two simultaneous signups.
 */
async function isUsernameTaken(username) {
    const { getDb } = require('../config/db');
    const { data, error } = await getDb()
        .from('users')
        .select('id')
        // ilike treats % and _ as wildcards: escape them so "a_b" only
        // matches "a_b" (any case), not "axb".
        .ilike('username', username.replace(/[\\%_]/g, (c) => `\\${c}`))
        .limit(1);
    if (error) throw new Error(error.message);
    return (data || []).length > 0;
}
const { attachCustomerName } = require('../utils/customerName');
const { newId } = require('../utils/newId');

/** Wrong passwords in a row before the account is locked for LOGIN_LOCK_MS. */
const MAX_FAILED_LOGINS = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;

function lockedError(until) {
    const minutes = Math.max(1, Math.ceil((until - Date.now()) / 60000));
    const error = new Error(`جربت كلمة سر غلط كتير. استنى ${minutes} دقيقة وجرّب تاني.`);
    error.statusCode = 429;
    return error;
}

/**
 * Count one login attempt for this account, or refuse it while locked.
 * The attempt that reaches MAX_FAILED_LOGINS sets the lock; a correct password
 * resets the count afterwards. The update only applies while the count is
 * still what was read, so concurrent attempts each need their own slot.
 */
async function claimLoginAttempt(user) {
    const { getDb } = require('../config/db');
    let current = user;
    for (let tries = 0; tries < 5; tries++) {
        const lockedUntil = current.login_locked_until ? new Date(current.login_locked_until) : null;
        if (lockedUntil && lockedUntil > new Date()) throw lockedError(lockedUntil);

        // A lock that has run out starts a fresh count.
        const failed = lockedUntil ? 0 : Number(current.failed_logins) || 0;
        const next = failed + 1;
        const lockNow = next >= MAX_FAILED_LOGINS;
        let query = getDb()
            .from('users')
            .update({
                failed_logins: lockNow ? 0 : next,
                login_locked_until: lockNow ? new Date(Date.now() + LOGIN_LOCK_MS).toISOString() : null,
            })
            .eq('id', current.id)
            .eq('failed_logins', Number(current.failed_logins) || 0);
        query = current.login_locked_until
            ? query.eq('login_locked_until', current.login_locked_until)
            : query.is('login_locked_until', null);
        const { data, error } = await query.select('id');
        if (error) throw new Error(error.message);
        if (data?.length) return;

        // Another attempt got there first: read again and retry.
        current = await userRepository.findOne({ id: user.id });
        if (!current) throw new Error('رقم التليفون أو كلمة السر غلط');
    }
    const busy = new Error('محاولات كتير في نفس الوقت. استنى شوية وجرّب تاني.');
    busy.statusCode = 429;
    throw busy;
}

class AuthService {
    async login(rawPhone, password) {
        // However the number is typed (+20…, spaces, Arabic digits), and for
        // older accounts saved with the country code.
        const candidates = loginCandidates(rawPhone);
        if (!candidates.length) throw new Error('رقم التليفون أو كلمة السر غلط');
        const { getDb } = require('../config/db');
        const { data: found, error: findError } = await getDb()
            .from('users')
            .select('*')
            .in('phone', candidates)
            .limit(1);
        if (findError) throw new Error(findError.message);
        const user = found?.[0];
        const phone = normalizeEgyptPhone(user?.phone) || user?.phone;

        // Same message whether the phone is unknown or the password is wrong,
        // so the response can't be used to enumerate registered numbers.
        const invalid = new Error('رقم التليفون أو كلمة السر غلط');
        if (!user) throw invalid;

        // Every attempt claims a slot in the wrong-password count *before* the
        // password is checked, through a conditional update, so a burst of
        // requests sent at once cannot get more guesses than the limit.
        await claimLoginAttempt(user);

        const { ok, needsUpgrade } = await verifyPassword(password, user.password);
        if (!ok) throw invalid;

        // Checked after the password so a wrong guess can't reveal that an
        // account exists but is suspended.
        if (user.is_active === false) throw new Error('حسابك اتوقف. كلّم الإدارة.');

        // A good password clears the count.
        const updates = { failed_logins: 0, login_locked_until: null };

        // Quietly replace a legacy plaintext password with a real hash now that
        // we have the cleartext in hand and know it is correct.
        if (needsUpgrade) updates.password = await hashPassword(password);

        if (phone === (process.env.ADMIN_PHONE || '01021317616') && user.role !== 'admin') {
            updates.role = 'admin';
        }

        if (Object.keys(updates).length) {
            await userRepository.update({ id: user.id }, updates);
            Object.assign(user, updates);
        }
        if (phone === (process.env.ADMIN_PHONE || '01021317616')) user.role = 'admin';

        return sanitizeUser(user);
    }

    async register(userData) {
        const phone = validatePhone(userData.phone);
        if (!phone.ok) throw new Error(phone.message);
        userData = { ...userData, phone: phone.value };
        const existing = await userRepository.findOne({ phone: userData.phone });
        if (existing) throw new Error('رقم التليفون ده متسجّل قبل كده');

        if (!userData.password) throw new Error('لازم تكتب كلمة السر');

        const username = validateUsername(userData.username);
        if (!username.ok) throw new Error(username.message);

        // A wrong code stops the sign-up with a clear message rather than
        // quietly losing the points the customer expected.
        const referralCode = String(userData.referralCode || '').trim();
        const referrer = referralCode ? await loyaltyService.findReferrer(referralCode) : null;
        if (await isUsernameTaken(username.value)) {
            throw new Error('اسم المستخدم ده محجوز');
        }

        let savedUser;
        try {
            savedUser = await userRepository.create({
                ...pickFields(userData, REGISTER_FIELDS),
                username: username.value,
                id: newId('user_'),
                password: await hashPassword(userData.password),
                referral_code: await loyaltyService.newReferralCode(),
                referred_by: referrer?.id ?? null,
                // Their welcome points wait for their first delivered order.
                referral_bonus_pending: Boolean(referrer),
            });
        } catch (error) {
            // Lost a race with a sign-up sent at the same moment: the unique
            // indexes refused it. Say which in words, not as a Postgres error.
            const message = String(error?.message || '');
            if (message.includes('users_phone_key')) throw new Error('رقم التليفون ده متسجّل قبل كده');
            if (message.includes('users_username_lower_key')) throw new Error('اسم المستخدم ده محجوز');
            throw error;
        }

        if (savedUser.phone === (process.env.ADMIN_PHONE || '01021317616')) {
            savedUser.role = 'admin';
        }
        return sanitizeUser(savedUser);
    }
}

class MenuService {
    async getCategories() {
        return await categoryRepository.find({});
    }

    async getMenuItems(categoryId) {
        const filter = categoryId ? { category_id: categoryId } : {};
        const items = await menuItemRepository.find(filter);
        return items.filter(item => item.is_available !== false);
    }

    async getMenuItemById(id) {
        const item = await menuItemRepository.findOne({ id });
        if (!item) throw new Error('الصنف ده مش موجود');
        return item;
    }
}

class OrderService {
    async placeOrder(orderData) {
        // A delivery order the kitchen can't deliver is worthless, and until now
        // nothing stopped one being created — the web form checked, but the API
        // did not, so any other client could omit these.
        const address = String(orderData.address || '').trim();
        if (!Array.isArray(orderData.items) || orderData.items.length === 0) {
            throw new Error('مفيش أصناف في الطلب');
        }
        if (!address) throw new Error('لازم تكتب العنوان عشان تكمّل الطلب');
        if (!String(orderData.phone || '').trim()) throw new Error('لازم تكتب رقم التليفون عشان تكمّل الطلب');
        // The number the delivery calls: an Egyptian mobile or landline.
        const phoneCheck = validatePhone(orderData.phone, { landline: true });
        if (!phoneCheck.ok) throw new Error(phoneCheck.message);
        const phone = phoneCheck.value;
        orderData.address = address;
        orderData.phone = phone;

        await require('./storeHoursService').assertOpen();

        // Every amount is worked out here from the menu, the zone table, the
        // coupon and the customer's own discounts. What the browser sent is
        // only used to make sure the customer is not charged more than the
        // total they were shown.
        const menuRows = await menuItemRepository.findIn(
            'id',
            orderData.items.map((line) => String(line?.id ?? '')).filter((id) => !id.startsWith('combo-'))
        );
        const toppings = await require('./storeHoursService').getToppings();
        const { items, subtotal } = priceLines(
            orderData.items,
            new Map(menuRows.map((m) => [String(m.id), m])),
            toppings
        );

        const zone = orderData.deliveryZone
            ? await deliveryZoneRepository.findOne({ name: String(orderData.deliveryZone) })
            : null;
        if (!zone) throw new Error('اختار منطقة توصيل من القايمة');

        const coupon = orderData.couponCode
            ? await new CouponService().validateCoupon(String(orderData.couponCode), orderData.user_id)
            : null;

        const customer = await userRepository.findOne({ id: orderData.user_id });
        const usesBirthday = orderData.birthdayDiscount === true;
        const birthdayAmount = usesBirthday
            ? Math.floor((subtotal * loyaltyService.BIRTHDAY_DISCOUNT_PERCENT) / 100)
            : 0;
        const couponAmount = couponDiscount(coupon, subtotal);
        const storyQuotaService = require('./storyQuotaService');
        const deliveryFee = deliveryFeeFor(zone, subtotal, { vip: storyQuotaService.isVipActive(customer) });
        const beforePoints = Math.max(0, subtotal - couponAmount + deliveryFee - birthdayAmount);
        const credit = Number(customer?.points_credit) || 0;
        const pointsAmount = Math.min(credit, beforePoints);
        const total = round2(beforePoints - pointsAmount);

        const shown = Number(orderData.total);
        if (Number.isFinite(shown) && total > shown + 0.5) {
            throw new Error(
                `الأسعار اتحدّثت — إجمالي طلبك دلوقتي ${total} ج.م. ارجع للسلة وراجعها وجرّب تاني.`
            );
        }

        orderData.items = items;
        orderData.total = total;
        orderData.deliveryZone = zone.name;
        orderData.deliveryFee = deliveryFee;
        orderData.discount = round2(couponAmount + birthdayAmount + pointsAmount);
        orderData.couponCode = coupon ? coupon.code : null;

        orderData.id = 'ORD-' + Math.random().toString(36).substr(2, 9).toUpperCase();
        orderData.date = new Date().toISOString().split('T')[0];
        // A new order starts as received. Only an admin moves it forward from
        // here (see adminService.updateOrderStatus).
        orderData.status = ORDER_STATUS.RECEIVED;

        // The birthday discount is good for one order per birthday.
        let birthdayBefore;
        if (usesBirthday) {
            birthdayBefore = await loyaltyService.claimBirthdayDiscount(orderData.user_id);
        }
        try {
            await loyaltyService.claimPointsCredit(orderData.user_id, credit, pointsAmount);
        } catch (error) {
            if (usesBirthday) {
                await loyaltyService
                    .releaseBirthdayDiscount(orderData.user_id, birthdayBefore)
                    .catch((e) => console.error('birthday discount release failed:', e));
            }
            throw error;
        }

        const paymentMethod = orderData.paymentMethod || 'cod';
        // Map camelCase fields to snake_case for the DB
        const dbData = {
            id: orderData.id,
            user_id: orderData.user_id,
            date: orderData.date,
            status: orderData.status,
            total: orderData.total,
            items: orderData.items,
            address: orderData.address,
            phone: orderData.phone,
            notes: orderData.notes,
            delivery_zone: orderData.deliveryZone,
            estimated_time: etaText(zone),
            delivery_fee: orderData.deliveryFee,
            discount: orderData.discount,
            coupon_code: orderData.couponCode,
        };
        let created;
        try {
            created = await orderRepository.create(dbData);
        } catch (error) {
            // The order never existed, so the discounts were not spent.
            await loyaltyService
                .releasePointsCredit(orderData.user_id, pointsAmount)
                .catch((e) => console.error('points credit release failed:', e));
            if (usesBirthday) {
                await loyaltyService
                    .releaseBirthdayDiscount(orderData.user_id, birthdayBefore)
                    .catch((e) => console.error('birthday discount release failed:', e));
            }
            throw error;
        }
        // The admin list prepends this payload as-is, so it has to carry the
        // customer name the same way a fetched order does — otherwise a live
        // order shows no name until the next refresh.
        const result = await attachCustomerName(created);
        result.payment_method = paymentMethod;

        // Push notification to admins
        runInBackground(this.notifyAdmins(result), 'admin push');

        // Real-time event to all connected admins — send the full order so the
        // admin screen can prepend it without a refetch.
        sseService.sendToAdmins('new_order', result);

        return result;
    }

    async notifyAdmins(order) {
        try {
            const admins = await userRepository.find({ role: 'admin' });
            const active = admins.filter((a) => a.is_active !== false);
            const tokens = active.map(admin => admin.push_token).filter(token => !!token);
            const pushService = require('./pushService');
            // Admin browsers that enabled notifications: rings even with the tab asleep.
            await pushService
                .sendWeb(active.map((a) => a.id), {
                    title: 'طلب جديد! 🍕',
                    body: `طلب #${order.id.slice(-6)} بـ ${order.total} ج.م — ${order.delivery_zone || ''}`.trim(),
                    url: '/admin/orders',
                    tag: `new-${order.id}`,
                })
                .catch((e) => console.error('web push:', e.message));

            if (tokens.length > 0) {
                await pushService.sendNotification(
                    tokens,
                    'طلب جديد! 🍕',
                    `فيه طلب جديد رقم #${order.id.substring(0, 8)} بـ ${order.total} ج.م`,
                    { orderId: order.id }
                );
            }
        } catch (error) {
            console.error('Error in notifyAdmins:', error);
        }
    }

    async getOrders(userId) {
        return newestFirst(await orderRepository.find({ user_id: userId }));
    }

    async cancelOrder(orderId, userId) {
        const order = await orderRepository.findOne({ id: orderId });
        if (!order) throw new Error('الطلب ده مش موجود');
        if (order.user_id !== userId) throw new Error('مش مسموح');

        // Customers do not cancel their own orders — see isCancellable. Enforced
        // here rather than only in the UI, so removing the button is not the only
        // thing standing in the way of a crafted request.
        if (!isCancellable(order.status)) {
            throw new Error('مينفعش تلغي الطلب من التطبيق. كلّم المطعم.');
        }

        const result = await orderRepository.update(
            { id: orderId },
            { status: ORDER_STATUS.CANCELLED }
        );

        // Admin dashboards should drop it from the active list immediately.
        sseService.sendToAdmins('order_updated', {
            orderId: result.id,
            status: ORDER_STATUS.CANCELLED,
        });
        return result;
    }
}

class ReviewService {
    async addReview(menuItemId, userId, userName, rating, comment) {
        const existing = await reviewRepository.findOne({ menu_item_id: menuItemId, user_id: userId });
        if (existing) throw new Error('إنت قيّمت الصنف ده قبل كده');
        const review = await reviewRepository.create({
            id: newId('REV_'),
            menu_item_id: menuItemId,
            user_id: userId,
            user_name: userName,
            rating: Math.min(5, Math.max(1, rating)),
            comment: comment || '',
            created_at: new Date().toISOString(),
        });
        // Update item average rating
        const reviews = await reviewRepository.find({ menu_item_id: menuItemId });
        const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
        await menuItemRepository.update({ id: menuItemId }, { rating: Math.round(avg * 10) / 10 });
        return review;
    }

    async getReviews(menuItemId) {
        return await reviewRepository.find({ menu_item_id: menuItemId });
    }
}

class ProfileService {
    async getProfile(userId) {
        return sanitizeUser(await userRepository.findOne({ id: userId }));
    }

    /** The customer closed the welcome guide; don't show it again anywhere. */
    async markWelcomeSeen(userId) {
        await userRepository.update({ id: userId }, { welcome_seen: true });
        return { ok: true };
    }

    async updateProfile(userId, updates) {
        // Allow-list: role, phone, points, VIP state and username are not the
        // client's to set.
        const safeUpdates = pickFields(updates, PROFILE_FIELDS);

        // The birthday is set once; after that only an admin can change it,
        // or it could be moved to "today" to get the birthday discount.
        if ('birthday' in safeUpdates) {
            const current = await userRepository.findOne({ id: userId });
            const day = (v) => (v ? String(v).slice(0, 10) : null);
            if (current?.birthday && day(safeUpdates.birthday) !== day(current.birthday)) {
                throw new Error('تاريخ الميلاد مينفعش يتغير بعد ما اتسجل. كلّم الإدارة لو محتاج تعدّله.');
            }
            if (current?.birthday) delete safeUpdates.birthday;
        }

        if (safeUpdates.password) {
            safeUpdates.password = await hashPassword(safeUpdates.password);
        } else {
            delete safeUpdates.password;
        }

        return sanitizeUser(await userRepository.update({ id: userId }, safeUpdates));
    }
}

class MiscService {
    async getDeliveryZones() {
        return await deliveryZoneRepository.find({});
    }

    async getStories() {
        // Expired stories are removed by the hourly cleanup job (cleanupService.js).
        // Only return stories created within the last 24 h as a safety filter.
        const { getDb } = require('../config/db');
        const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const db = getDb();
        const { data, error } = await db
            .from('stories')
            .select('*')
            .gte('created_at', cutoff)
            .eq('active', true);
        if (error) throw new Error(error.message);
        return data || [];
    }

    async createStory({ image, title, bg_colors, owner, owner_image, user_id }) {
        return await storyRepository.create({
            id: newId('Story_'),
            image: image || null,
            title: title || null,
            bg_colors: bg_colors || null,
            owner,
            owner_image: owner_image || null,
            user_id: user_id || null,
            active: true,
            created_at: new Date().toISOString(),
        });
    }
}

/** Orders a coupon has been used on (cancelled ones give the use back). */
async function couponUses(code, userId = null) {
    const { getDb } = require('../config/db');
    let query = getDb()
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('coupon_code', code)
        .neq('status', ORDER_STATUS.CANCELLED);
    if (userId) query = query.eq('user_id', userId);
    const { count, error } = await query;
    if (error) throw new Error(error.message);
    return count || 0;
}

class CouponService {
    /** `userId` is the customer about to use it, for the per-customer limit. */
    async validateCoupon(code, userId = null) {
        const coupon = await couponRepository.findOne({ code: code.toUpperCase() });
        if (!coupon) throw new Error('كود الخصم غلط');
        if (!coupon.is_active) throw new Error('كود الخصم مش شغال');

        const now = new Date();
        if (coupon.valid_from && new Date(coupon.valid_from) > now) {
            throw new Error('كود الخصم لسه مبدأش');
        }
        if (coupon.valid_to && new Date(coupon.valid_to) < now) {
            throw new Error('كود الخصم خلص');
        }

        if (coupon.max_uses != null && (await couponUses(coupon.code)) >= coupon.max_uses) {
            throw new Error('كود الخصم ده خلص، اتستخدم لآخر مرة');
        }
        if (userId && coupon.per_user_limit != null) {
            const mine = await couponUses(coupon.code, userId);
            if (mine >= coupon.per_user_limit) {
                throw new Error(
                    coupon.per_user_limit === 1
                        ? 'إنت استخدمت كود الخصم ده قبل كده'
                        : `إنت استخدمت كود الخصم ده ${coupon.per_user_limit} مرات قبل كده`
                );
            }
        }

        return coupon;
    }
}

const AdminService = require('./adminService');

module.exports = {
    authService: new AuthService(),
    menuService: new MenuService(),
    orderService: new OrderService(),
    reviewService: new ReviewService(),
    profileService: new ProfileService(),
    miscService: new MiscService(),
    couponService: new CouponService(),
    adminService: new AdminService(),
    pushService: require('./pushService'),
};
