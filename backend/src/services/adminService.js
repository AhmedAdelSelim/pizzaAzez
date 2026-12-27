const { orderRepository, menuItemRepository, storyRepository, userRepository, categoryRepository, couponRepository, deliveryZoneRepository } = require('../repositories');
const sseService = require('./sseService');
const { ORDER_STATUS, isValidStatus } = require('../constants/orderStatus');
const { attachCustomerNames } = require('../utils/customerName');
const { runInBackground } = require('../utils/background');
const { newId } = require('../utils/newId');
const { newestFirst } = require('../utils/orders');
const { validatePhone, loginCandidates } = require('../utils/phone');
const { deliveryFeeFor } = require('../utils/pricing');
const { etaText, cleanEta } = require('../utils/eta');

/** An area as the admin may set it: name, fee and delivery minutes. */
function cleanZone(data = {}) {
    const name = String(data.name ?? '').trim().slice(0, 60);
    if (!name) throw new Error('اكتب اسم المنطقة');
    const price = Number(data.price);
    if (!(price >= 0 && price <= 1000)) throw new Error('سعر التوصيل مش مظبوط');
    const eta_min = cleanEta(data.eta_min, 'أقل وقت');
    const eta_max = cleanEta(data.eta_max, 'أقصى وقت');
    if (eta_min && eta_max && eta_min > eta_max) throw new Error('أقل وقت لازم يكون أصغر من أقصى وقت');
    return { name, price, eta_min, eta_max };
}

const MAX_REASON_LENGTH = 300;

const MAX_ORDER_LINES = 50;
const MAX_TEXT = 300;
const clip = (value, max = MAX_TEXT) => String(value ?? '').trim().slice(0, max);

class AdminService {
    /**
     * An order the admin takes by phone or at the counter.
     *
     * It starts as `preparing`: the admin has already accepted it, so it must
     * not ring the new-order alarm. When the phone belongs to a registered
     * customer the order goes on their account (history, live status, points);
     * otherwise it is a guest order under the name the admin typed.
     */
    async placeOrder(adminId, body = {}) {
        const pickup = body.orderType === 'pickup';
        // Phone orders may come from a landline.
        const phoneCheck = validatePhone(body.phone, { landline: true });
        if (!phoneCheck.ok) throw new Error(phoneCheck.message);
        const phone = phoneCheck.value;
        const customerName = clip(body.customerName, 60);
        const address = pickup ? 'استلام من المطعم' : clip(body.address);
        if (!address) throw new Error('لازم تكتب العنوان عشان تكمّل الطلب');

        if (!Array.isArray(body.items) || body.items.length === 0) {
            throw new Error('مفيش أصناف في الطلب');
        }
        if (body.items.length > MAX_ORDER_LINES) throw new Error('الطلب فيه أصناف كتير قوي');
        const items = body.items.map((line) => {
            const quantity = Math.floor(Number(line?.quantity));
            const price = Number(line?.price);
            if (!line?.id || !line?.name || !(quantity >= 1 && quantity <= 99) || !(price >= 0)) {
                throw new Error('فيه صنف في الطلب بياناته ناقصة');
            }
            return {
                id: String(line.id),
                name: clip(line.name, 120),
                price,
                quantity,
                selectedSize: line.selectedSize ? clip(line.selectedSize, 20) : null,
                selectedExtras: Array.isArray(line.selectedExtras)
                    ? line.selectedExtras.slice(0, 30).map((e) => clip(e, 60))
                    : [],
                toppings: Array.isArray(line.toppings) ? line.toppings.slice(0, 30).map((t) => clip(t, 30)) : [],
                category_id: line.category_id ?? null,
                image: line.image ? clip(line.image, 500) : null,
            };
        });
        const subtotal = items.reduce((sum, line) => sum + line.price * line.quantity, 0);

        // The fee comes from the zone table, not from the request.
        let zone = null;
        if (!pickup) {
            zone = body.deliveryZoneId
                ? await deliveryZoneRepository.findOne({ id: body.deliveryZoneId })
                : null;
            if (!zone) throw new Error('اختار منطقة التوصيل');
        }
        // The account with this number, including older ones saved as 20… / +20….
        const { data: matches } = await require('../config/db')
            .getDb()
            .from('users')
            .select('*')
            .in('phone', loginCandidates(phone))
            .limit(1);
        const customer = matches?.[0] || null;
        // Same free-delivery rules as a customer's own order, VIP included.
        const deliveryFee = deliveryFeeFor(zone, subtotal, {
            vip: require('./storyQuotaService').isVipActive(customer),
        });
        const discount = Math.min(Math.max(0, Number(body.discount) || 0), subtotal);
        const total = Math.round((subtotal - discount + deliveryFee) * 100) / 100;

        const created = await orderRepository.create({
            id: 'ORD-' + Math.random().toString(36).substr(2, 9).toUpperCase(),
            user_id: customer?.id || null,
            customer_name: customerName || null,
            placed_by: adminId,
            date: new Date().toISOString().split('T')[0],
            status: ORDER_STATUS.PREPARING,
            total,
            items,
            address,
            phone,
            notes: clip(body.notes) || null,
            delivery_zone: zone?.name || null,
            estimated_time: zone ? etaText(zone) : null,
            delivery_fee: deliveryFee,
            discount,
        });
        const [order] = await attachCustomerNames([created]);

        if (customer) {
            const loyaltyService = require('./loyaltyService');
            runInBackground(loyaltyService.awardPoints(customer.id, total), 'admin order points');
            sseService.sendToUser(customer.id, 'order_status', {
                orderId: order.id,
                status: order.status,
                previousStatus: null,
                reason: null,
                order,
            });
        }
        // Other admins' lists prepend it; it is not pending, so nothing rings.
        sseService.sendToAdmins('new_order', order);
        return order;
    }

    async getOrders() {
        const orders = await orderRepository.find({});
        return newestFirst(await attachCustomerNames(orders));
    }

    /**
     * Move an order on. Cancelling needs a reason: it is the customer's only
     * explanation of why their food is not coming, so it is stored on the order
     * and sent with every notification.
     */
    async updateOrderStatus(orderId, status, reason) {
        if (!isValidStatus(status)) throw new Error('حالة الطلب مش صحيحة');

        const cancelling = status === ORDER_STATUS.CANCELLED;
        const rejectionReason = cancelling ? String(reason ?? '').trim() : null;
        if (cancelling && !rejectionReason) throw new Error('لازم تكتب سبب الرفض');
        if (rejectionReason && rejectionReason.length > MAX_REASON_LENGTH) {
            throw new Error(`سبب الرفض طويل أوي (أقصى حاجة ${MAX_REASON_LENGTH} حرف)`);
        }

        const existing = await orderRepository.findOne({ id: orderId });
        if (!existing) throw new Error('الطلب ده مش موجود');
        if (existing.status === status) return existing;

        // A finished order is finished — reopening a delivered or cancelled
        // order would resurrect it on the customer's screen.
        if ([ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED].includes(existing.status)) {
            throw new Error('مينفعش تغيّر حالة طلب خلص');
        }

        const result = await orderRepository.update(
            { id: orderId },
            cancelling ? { status, rejection_reason: rejectionReason } : { status }
        );
        // Turned away before the kitchen started, as opposed to cancelled later.
        const rejected = cancelling && existing.status === ORDER_STATUS.RECEIVED;
        // Push notification to the order owner
        runInBackground(this.notifyOrderUser(result, status, { rejected }), 'customer push');
        // Real-time event to the order owner
        if (result.user_id) {
            sseService.sendToUser(result.user_id, 'order_status', {
                orderId: result.id,
                status,
                previousStatus: existing.status,
                reason: rejectionReason,
                order: result,
            });
        }
        // Notify all connected admins so their list refreshes too
        sseService.sendToAdmins('order_updated', { orderId: result.id, status });
        // A referred customer's first delivered order pays their referrer.
        if (status === ORDER_STATUS.DELIVERED && result.user_id) {
            runInBackground(require('./loyaltyService').rewardReferrer(result.user_id), 'referral reward');
        }
        return result;
    }

    async notifyOrderUser(order, status, { rejected = false } = {}) {
        if (!order.user_id) return;
        const user = await userRepository.findOne({ id: order.user_id });
        const statusMessages = {
            preparing: { title: 'بيتحضّر 👨‍🍳', body: `طلبك #${order.id.slice(-6)} بيتحضّر دلوقتي!` },
            baking:    { title: 'في الفرن 🔥',        body: `طلبك #${order.id.slice(-6)} في الفرن دلوقتي!` },
            shipping:  {
                title: 'في الطريق 🛵',
                body: `طلبك #${order.id.slice(-6)} خرج للتوصيل!${order.estimated_time ? ` هيوصلك خلال ${order.estimated_time}` : ''}`,
            },
            delivered: { title: 'اتوصّل ✅',       body: `طلبك #${order.id.slice(-6)} وصل. بالهنا والشفا!` },
            cancelled: {
                title: rejected ? 'طلبك اترفض ❌' : 'طلبك اتلغى ❌',
                body: `طلبك #${order.id.slice(-6)}: ${order.rejection_reason || 'اتلغى'}`,
            },
        };
        const msg = statusMessages[status];
        if (!msg) return;
        const pushService = require('./pushService');
        // The website's notifications (browsers the customer enabled)…
        await pushService
            .sendWeb([order.user_id], { ...msg, url: '/orders', tag: `order-${order.id}` })
            .catch((e) => console.error('web push:', e.message));
        // …and the old app's, if they still have it.
        if (user?.push_token) {
            await pushService.sendNotification([user.push_token], msg.title, msg.body, { orderId: order.id });
        }
    }

    async getMenuItems(categoryId) {
        const filter = categoryId ? { category_id: categoryId } : {};
        return await menuItemRepository.find(filter);
    }

    async addMenuItem(itemData) {
        const toNullIfEmpty = v => (v === '' || v === undefined) ? null : v;
        const toIntOrNull   = v => { const n = parseInt(v); return isNaN(n) ? null : n; };

        const item = {
            id:               'MItem_' + Date.now(),
            name:             itemData.name,
            description:      toNullIfEmpty(itemData.description),
            price:            parseFloat(itemData.price),
            category_id:      itemData.category_id,
            image:            toNullIfEmpty(itemData.image),
            calories:         toIntOrNull(itemData.calories),
            preparation_time: toNullIfEmpty(itemData.preparation_time),
            is_available:     itemData.is_available !== false,
            rating:           itemData.rating ?? 0,
        };

        return await menuItemRepository.create(item);
    }

    async updateMenuItem(itemId, updates) {
        return await menuItemRepository.update({ id: itemId }, updates);
    }

    async deleteMenuItem(itemId) {
        return await menuItemRepository.delete({ id: itemId });
    }

    async getStories() {
        return await storyRepository.find({});
    }

    async addStory(storyData) {
        storyData.id = 'Story_' + Date.now();
        storyData.created_at = new Date().toISOString();
        return await storyRepository.create(storyData);
    }

    async deleteStory(storyId) {
        return await storyRepository.delete({ id: storyId });
    }

    async getUsers() {
        const users = await userRepository.find({});
        // Attach the derived story quota so the admin list doesn't have to
        // reimplement month-rollover rules client-side.
        const storyQuotaService = require('./storyQuotaService');
        const { sanitizeUser } = require('../utils/sanitizeUser');
        return users.map((user) => ({
            ...sanitizeUser(user),
            story_quota: storyQuotaService.getQuota(user),
        }));
    }

    /** The only way to change a birthday once it is set (see updateProfile). */
    async setUserBirthday(userId, birthday) {
        const value = birthday ? String(birthday).slice(0, 10) : null;
        if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)))) {
            throw new Error('التاريخ مش صحيح');
        }
        const { sanitizeUser } = require('../utils/sanitizeUser');
        return sanitizeUser(await userRepository.update({ id: userId }, { birthday: value }));
    }

    async updateUserStatus(userId, isActive) {
        const result = await userRepository.update({ id: userId }, { is_active: isActive });
        // Sign out any tab the customer has open right now, not just their next
        // request: every request after this is refused anyway (routes/index.js).
        if (isActive === false) sseService.sendToUser(userId, 'session_revoked', {});
        return result;
    }

    // Categories
    async getCategories() {
        return await categoryRepository.find({});
    }
    async addCategory(data) {
        data.id = 'Cat_' + Date.now();
        return await categoryRepository.create(data);
    }
    async deleteCategory(id) {
        return await categoryRepository.delete({ id });
    }

    // Coupons
    /** Each coupon with `uses`: the orders it has been used on, cancelled ones aside. */
    async getCoupons() {
        const coupons = await couponRepository.find({});
        const { getDb } = require('../config/db');
        const { data, error } = await getDb()
            .from('orders')
            .select('coupon_code')
            .not('coupon_code', 'is', null)
            .neq('status', ORDER_STATUS.CANCELLED);
        if (error) throw new Error(error.message);
        const uses = new Map();
        (data || []).forEach(({ coupon_code: c }) => uses.set(c, (uses.get(c) || 0) + 1));
        return coupons.map((c) => ({ ...c, uses: uses.get(c.code) || 0 }));
    }
    async addCoupon(data) {
        // Blank or 0 means "no limit".
        const limit = (v) => {
            const n = Math.floor(Number(v));
            return Number.isFinite(n) && n > 0 ? n : null;
        };
        return await couponRepository.create({
            ...data,
            id: newId('Coupon_'),
            code: data.code.toUpperCase(),
            max_uses: limit(data.max_uses),
            per_user_limit: limit(data.per_user_limit),
        });
    }
    async deleteCoupon(id) {
        return await couponRepository.delete({ id });
    }

    // Delivery Zones
    async getDeliveryZones() {
        return await deliveryZoneRepository.find({});
    }
    async addDeliveryZone(data) {
        return await deliveryZoneRepository.create({ id: 'Zone_' + Date.now(), ...cleanZone(data) });
    }
    async updateDeliveryZone(id, updates) {
        return await deliveryZoneRepository.update({ id }, cleanZone(updates));
    }
    async deleteDeliveryZone(id) {
        return await deliveryZoneRepository.delete({ id });
    }

    // Stats
    async getStats() {
        const orders = await orderRepository.find({});
        const users = await userRepository.find({});
        const revenue = orders
            .filter(order => order.status === 'delivered')
            .reduce((sum, order) => sum + (parseFloat(order.total) || 0), 0);
        
        const activeUsers = await this.getActiveUsers(orders, users);
        
        return {
            totalOrders: orders.length,
            totalUsers: users.length,
            totalRevenue: revenue,
            pendingOrders: orders.filter(o => o.status === 'preparing' || o.status === 'on_the_way').length,
            pendingVipRequests: users.filter(u => u.vip_status === 'pending').length,
            activeUsers
        };
    }

    async getActiveUsers(orders, allUsers) {
        const userStats = {};
        
        orders.forEach(order => {
            // Use user_id if available, otherwise fallback to phone
            const identifier = order.user_id || order.phone;
            if (!identifier) return;

            if (!userStats[identifier]) {
                userStats[identifier] = {
                    count: 0,
                    // getStats() reads raw order rows, which carry no
                    // customer_name — the real name is resolved from allUsers
                    // below, and this only covers an order whose account is gone.
                    name: 'عميل',
                    phone: order.phone || '-'
                };
            }
            userStats[identifier].count++;
        });

        const activeUsers = Object.entries(userStats)
            .map(([id, stats]) => {
                // Find real user by ID OR by phone (since id could be either due to fallback)
                const user = allUsers.find(u => u.id === id || u.phone === id);
                return {
                    id,
                    name: user?.name || stats.name || 'مستخدم مش معروف',
                    phone: user?.phone || stats.phone || '-',
                    orderCount: stats.count
                };
            })
            .sort((a, b) => b.orderCount - a.orderCount)
            .slice(0, 5); // Top 5

        return activeUsers;
    }

    async toggleMenuItemAvailability(itemId, is_available) {
        return await menuItemRepository.update({ id: itemId }, { is_available });
    }

    async broadcastNotification(title, body) {
        const users = await userRepository.find({});
        const tokens = users.filter(u => u.is_active !== false).map(u => u.push_token).filter(t => !!t);
        if (tokens.length === 0) return { sent: 0 };
        const pushService = require('./pushService');
        await pushService.sendNotification(tokens, title, body, {});
        return { sent: tokens.length };
    }

    /**
     * One business day's takings, for the end-of-day report. The shop works
     * past midnight, so a "day" runs 05:00 → 05:00 Cairo time: an order at
     * 1 am counts for the evening before.
     * @param {string} day YYYY-MM-DD; defaults to the current business day.
     */
    async getDayReport(day) {
        const { cairoToday, cairoWallToUtc, cairoMinutes } = require('../utils/cairoDate');
        const { getDb } = require('../config/db');
        const DAY_START_HOUR = 5;
        let y, m, d;
        if (day) {
            const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
            if (!match) throw new Error('التاريخ لازم يكون بالشكل ده: 2026-12-25');
            [y, m, d] = match.slice(1).map(Number);
        } else {
            // Before 5 am it's still yesterday's business day.
            const now = new Date();
            const ref = cairoMinutes(now) < DAY_START_HOUR * 60 ? new Date(now.getTime() - 86400000) : now;
            ({ year: y, month: m, day: d } = cairoToday(ref));
        }
        const start = cairoWallToUtc(y, m, d, DAY_START_HOUR);
        const next = new Date(Date.UTC(y, m - 1, d) + 86400000);
        const end = cairoWallToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), DAY_START_HOUR);

        const { data: orders, error } = await getDb()
            .from('orders')
            .select('*')
            .gte('created_at', start.toISOString())
            .lt('created_at', end.toISOString());
        if (error) throw new Error(error.message);

        const money = (v) => Math.round((Number(v) || 0) * 100) / 100;
        const blank = () => ({ orders: 0, revenue: 0 });
        const report = {
            date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
            from: start.toISOString(),
            to: end.toISOString(),
            orders: { total: orders.length, delivered: 0, cancelled: 0, open: 0 },
            // Money counts delivered orders only: that's what was collected.
            revenue: 0,
            food: 0,
            deliveryFees: 0,
            discounts: 0,
            averageOrder: 0,
            bySource: { customer: blank(), admin: blank() },
            byZone: {},
            items: {},
            byHour: {},
        };

        for (const order of orders) {
            if (order.status === 'cancelled') { report.orders.cancelled++; continue; }
            if (order.status !== 'delivered') { report.orders.open++; continue; }
            report.orders.delivered++;
            const total = money(order.total);
            report.revenue += total;
            report.deliveryFees += money(order.delivery_fee);
            report.discounts += money(order.discount);
            const source = order.placed_by ? 'admin' : 'customer';
            report.bySource[source].orders++;
            report.bySource[source].revenue += total;
            const zone = order.delivery_zone || 'استلام من المحل';
            report.byZone[zone] = report.byZone[zone] || blank();
            report.byZone[zone].orders++;
            report.byZone[zone].revenue += total;
            const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' })
                .format(new Date(order.created_at));
            report.byHour[hour] = (report.byHour[hour] || 0) + 1;
            for (const line of Array.isArray(order.items) ? order.items : []) {
                const qty = Number(line.quantity) || 1;
                const key = line.selectedSize ? `${line.name} (${line.selectedSize})` : line.name;
                report.items[key] = report.items[key] || { name: key, quantity: 0, revenue: 0 };
                report.items[key].quantity += qty;
                report.items[key].revenue += money((Number(line.price) || 0) * qty);
                report.food += money((Number(line.price) || 0) * qty);
            }
        }

        report.revenue = money(report.revenue);
        report.food = money(report.food);
        report.deliveryFees = money(report.deliveryFees);
        report.discounts = money(report.discounts);
        report.averageOrder = report.orders.delivered ? money(report.revenue / report.orders.delivered) : 0;
        report.byZone = Object.entries(report.byZone)
            .map(([name, v]) => ({ name, ...v, revenue: money(v.revenue) }))
            .sort((a, b) => b.revenue - a.revenue);
        report.items = Object.values(report.items)
            .map((v) => ({ ...v, revenue: money(v.revenue) }))
            .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue);
        report.bySource.customer.revenue = money(report.bySource.customer.revenue);
        report.bySource.admin.revenue = money(report.bySource.admin.revenue);
        return report;
    }

    async getDailyStats() {
        const orders = await orderRepository.find({});
        const dailyData = {};

        orders.forEach(order => {
            const date = order.date; // already in YYYY-MM-DD
            if (!dailyData[date]) {
                dailyData[date] = { date, total: 0, completed: 0, cancelled: 0, revenue: 0 };
            }
            dailyData[date].total++;
            if (order.status === 'delivered') {
                dailyData[date].completed++;
                dailyData[date].revenue += (parseFloat(order.total) || 0);
            }
            if (order.status === 'cancelled') dailyData[date].cancelled++;
        });

        // Convert to array and sort by date descending
        return Object.values(dailyData).sort((a, b) => new Date(b.date) - new Date(a.date));
    }
}

module.exports = AdminService;
