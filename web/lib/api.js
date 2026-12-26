// API service for the Fastify backend — same endpoints/messages as the RN app.
const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

export const SESSION_EXPIRED = 'SESSION_EXPIRED';

/**
 * Called when the server rejects a token we actually sent.
 *
 * AuthContext registers itself here at mount; keeping it a plain callback lets
 * this module stay free of React imports.
 */
let onUnauthorized = null;
export function setUnauthorizedHandler(handler) {
    onUnauthorized = handler;
}

/**
 * How many API requests are in flight right now, for the admin loading bar
 * (components/admin/ActivityBar). Listeners get the new count on every change.
 */
let inFlight = 0;
const activityListeners = new Set();
function setInFlight(next) {
    inFlight = next;
    activityListeners.forEach((listener) => listener(inFlight));
}
export function onNetworkActivity(listener) {
    activityListeners.add(listener);
    listener(inFlight);
    return () => activityListeners.delete(listener);
}

async function request(path, options) {
    setInFlight(inFlight + 1);
    try {
        return await send(path, options);
    } finally {
        setInFlight(inFlight - 1);
    }
}

async function send(path, { method = 'GET', body, token, keepalive, fallback = 'حصلت مشكلة مش متوقعة' } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let response;
    try {
        response = await fetch(`${BASE_URL}${path}`, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined,
            keepalive,
        });
    } catch {
        throw new Error('مقدرناش نوصل للسيرفر، اتأكد من النت');
    }

    let data = null;
    try {
        data = await response.json();
    } catch {
        data = null;
    }

    if (!response.ok) {
        // A 401 on a request that carried a token means the token itself is no
        // longer good — sign the user out rather than leaving them on a screen
        // where nothing loads. Guarding on `token` keeps a failed login (also
        // 401, but unauthenticated) from being mistaken for an expired session.
        if (response.status === 401 && token) {
            const error = new Error('جلستك خلصت، سجّل دخولك تاني');
            error.code = SESSION_EXPIRED;
            onUnauthorized?.();
            throw error;
        }
        const error = new Error(data?.message || fallback);
        // Lets a page tell "this does not exist" (404) from "could not load".
        error.status = response.status;
        throw error;
    }
    return data;
}

const api = {
    // ── Auth ──────────────────────────────────────────────────────────────
    login(phone, password) {
        return request('/auth/login', {
            method: 'POST',
            body: { phone, password },
            fallback: 'مشكلة في تسجيل الدخول',
        });
    },

    register({ name, username, phone, password, address, birthday, referralCode }) {
        return request('/auth/register', {
            method: 'POST',
            body: { name, username, phone, password, address, birthday, referralCode },
            fallback: 'مشكلة في عمل الحساب',
        });
    },

    // ── Menu ──────────────────────────────────────────────────────────────
    getCategories() {
        return request('/categories', { fallback: 'معرفناش نحمّل الأقسام' });
    },

    getMenuItems(categoryId = null) {
        const query = categoryId ? `?categoryId=${categoryId}` : '';
        return request(`/menu${query}`, { fallback: 'معرفناش نحمّل القائمة' });
    },

    getMenuItem(itemId) {
        return request(`/menu/${itemId}`, { fallback: 'الصنف ده مش موجود' });
    },

    async searchMenuItems(query) {
        const data = await request('/menu', { fallback: 'البحث منفعش' });
        return data.filter(
            item =>
                (item.name || '').includes(query) ||
                (item.description || '').includes(query)
        );
    },

    getItemReviews(itemId) {
        return request(`/menu/${itemId}/reviews`, { fallback: 'معرفناش نحمّل التقييمات' });
    },

    addItemReview(itemId, rating, comment, token) {
        return request(`/menu/${itemId}/review`, {
            method: 'POST',
            body: { rating, comment },
            token,
            fallback: 'معرفناش نبعت التقييم',
        });
    },

    // ── Orders ────────────────────────────────────────────────────────────
    placeOrder(orderData, token) {
        return request('/orders', {
            method: 'POST',
            body: orderData,
            token,
            fallback: 'معرفناش نبعت الطلب',
        });
    },

    getOrders(token) {
        return request('/orders', { token, fallback: 'معرفناش نحمّل الطلبات' });
    },

    cancelOrder(orderId, token) {
        return request(`/orders/${orderId}/cancel`, {
            method: 'PUT',
            token,
            fallback: 'معرفناش نلغي الطلب',
        });
    },

    // ── Profile ───────────────────────────────────────────────────────────
    getProfile(token) {
        return request('/profile', { token, fallback: 'معرفناش نحمّل الملف الشخصي' });
    },

    updateProfile(updatedData, token) {
        return request('/profile', {
            method: 'PUT',
            body: updatedData,
            token,
            fallback: 'معرفناش نحدّث الملف الشخصي',
        });
    },

    // ── Misc public content ───────────────────────────────────────────────
    getDeliveryZones() {
        return request('/delivery-zones', { fallback: 'معرفناش نحمّل مناطق التوصيل' });
    },

    getStoreStatus() {
        return request('/store-status', { fallback: 'معرفناش نعرف مواعيد المطعم' });
    },

    getToppings() {
        return request('/toppings', { fallback: 'معرفناش نحمّل الإضافات' });
    },

    setAdminToppings(toppings, token) {
        return request('/admin/toppings', {
            method: 'PUT',
            body: { toppings },
            token,
            fallback: 'معرفناش نحفظ الإضافات',
        });
    },

    getPushKey() {
        return request('/push/key', { fallback: 'الإشعارات مش متاحة' });
    },

    pushSubscribe(subscription, token) {
        return request('/push/subscribe', {
            method: 'POST',
            body: { subscription },
            token,
            fallback: 'معرفناش نفعّل الإشعارات',
        });
    },

    pushUnsubscribe(endpoint, token) {
        return request('/push/unsubscribe', {
            method: 'POST',
            body: { endpoint },
            token,
            fallback: 'معرفناش نوقف الإشعارات',
        });
    },

    getStories() {
        return request('/stories', { fallback: 'معرفناش نحمّل القصص' });
    },

    createStory({ image, title, bg_colors }, token) {
        return request('/stories', {
            method: 'POST',
            body: { image, title, bg_colors },
            token,
            fallback: 'معرفناش ننشر القصة',
        });
    },

    getStoryQuota(token) {
        return request('/stories/quota', { token, fallback: 'معرفناش نحمّل رصيد القصص' });
    },

    getFlashDeals() {
        return request('/flash-deals', { fallback: 'معرفناش نحمّل العروض' });
    },

    validateCoupon(code, token) {
        return request('/coupons/validate', {
            method: 'POST',
            body: { code },
            token,
            fallback: 'كود الخصم غلط',
        });
    },

    submitSuggestion(content, token) {
        return request('/suggestions', {
            method: 'POST',
            body: { content },
            token,
            fallback: 'معرفناش نبعت الاقتراح',
        });
    },

    requestVip(token) {
        return request('/vip/request', {
            method: 'POST',
            token,
            fallback: 'معرفناش نبعت طلب VIP',
        });
    },

    // ── Loyalty ───────────────────────────────────────────────────────────
    getLoyaltyPoints(token) {
        return request('/loyalty', { token, fallback: 'معرفناش نحمّل النقاط' });
    },

    redeemLoyaltyPoints(points, token) {
        return request('/loyalty/redeem', {
            method: 'POST',
            body: { points },
            token,
            fallback: 'معرفناش نستبدل النقاط',
        });
    },

    applyReferral(code, token) {
        return request('/loyalty/referral', {
            method: 'POST',
            body: { code },
            token,
            fallback: 'كود الإحالة غلط',
        });
    },

    getReferralStats(token) {
        return request('/loyalty/referral-stats', {
            token,
            fallback: 'معرفناش نحمّل إحصائيات الإحالة',
        });
    },

    checkBirthdayDiscount(token) {
        return request('/loyalty/birthday', {
            token,
            fallback: 'معرفناش نتأكد من خصم عيد الميلاد',
        });
    },

    // ── Admin: orders & stats ─────────────────────────────────────────────
    getAdminOrders(token) {
        return request('/admin/orders', { token, fallback: 'معرفناش نحمّل طلبات الإدارة' });
    },

    getAdminStoreHours(token) {
        return request('/admin/store-hours', { token, fallback: 'معرفناش نحمّل مواعيد العمل' });
    },

    updateAdminStoreHours(hours, token) {
        return request('/admin/store-hours', {
            method: 'PUT',
            body: hours,
            token,
            fallback: 'معرفناش نحفظ مواعيد العمل',
        });
    },

    setAdminTheme(theme, token) {
        return request('/admin/theme', {
            method: 'PUT',
            body: { theme },
            token,
            fallback: 'معرفناش نغيّر الثيم',
        });
    },

    markWelcomeSeen(token) {
        // keepalive: closing the guide and reloading at once must not cancel it.
        return request('/profile/welcome-seen', { method: 'POST', token, keepalive: true, fallback: 'معرفناش نحفظ' });
    },

    getAdminDayReport(date, token) {
        const q = date ? `?date=${encodeURIComponent(date)}` : '';
        return request(`/admin/reports/day${q}`, { token, fallback: 'معرفناش نحمّل التقرير' });
    },

    getAdminPrinters(token) {
        return request('/admin/printers', { token, fallback: 'معرفناش نحمّل الطابعات' });
    },

    setAdminPrinters(printers, token) {
        return request('/admin/printers', {
            method: 'PUT',
            body: { printers },
            token,
            fallback: 'معرفناش نحفظ الطابعات',
        });
    },

    setAdminAutoRamadan(on, token) {
        return request('/admin/theme', {
            method: 'PUT',
            body: { autoRamadan: Boolean(on) },
            token,
            fallback: 'معرفناش نحفظ إعداد رمضان',
        });
    },

    setUserBirthday(userId, birthday, token) {
        return request(`/admin/users/${userId}/birthday`, {
            method: 'PUT',
            body: { birthday },
            token,
            fallback: 'معرفناش نعدّل تاريخ الميلاد',
        });
    },

    /** An order the admin takes by phone or at the counter. */
    placeAdminOrder(orderData, token) {
        return request('/admin/orders', {
            method: 'POST',
            body: orderData,
            token,
            fallback: 'معرفناش نبعت الطلب',
        });
    },

    /** `reason` is required by the server when `status` is 'cancelled'. */
    updateOrderStatus(orderId, status, token, reason) {
        return request(`/admin/orders/${orderId}/status`, {
            method: 'PUT',
            body: reason ? { status, reason } : { status },
            token,
            fallback: 'معرفناش نحدّث حالة الطلب',
        });
    },

    getAdminStats(token) {
        return request('/admin/stats', { token, fallback: 'معرفناش نحمّل الإحصائيات' });
    },

    getAdminDailyStats(token) {
        return request('/admin/stats/daily', { token, fallback: 'معرفناش نحمّل إحصائيات الأيام' });
    },

    // ── Admin: users ──────────────────────────────────────────────────────
    getAdminUsers(token) {
        return request('/admin/users', { token, fallback: 'معرفناش نحمّل المستخدمين' });
    },

    updateUserStatus(userId, isActive, token) {
        return request(`/admin/users/${userId}/status`, {
            method: 'PUT',
            body: { isActive },
            token,
            fallback: 'معرفناش نحدّث حالة المستخدم',
        });
    },

    grantStoryCredits(userId, credits, token) {
        return request(`/admin/users/${userId}/story-credits`, {
            method: 'POST',
            body: { credits },
            token,
            fallback: 'معرفناش نضيف القصص الزيادة',
        });
    },

    getAdminVipRequests(token) {
        return request('/admin/vip-requests', { token, fallback: 'معرفناش نحمّل طلبات VIP' });
    },

    handleVipRequest(userId, status, token) {
        return request('/admin/vip-requests/handle', {
            method: 'POST',
            body: { userId, status },
            token,
            fallback: 'معرفناش نكمّل الطلب',
        });
    },

    // ── Admin: menu ───────────────────────────────────────────────────────
    addMenuItem(itemData, token) {
        return request('/admin/menu', {
            method: 'POST',
            body: itemData,
            token,
            fallback: 'معرفناش نضيف الصنف',
        });
    },

    updateMenuItemAdmin(itemId, itemData, token) {
        return request(`/admin/menu/${itemId}`, {
            method: 'PUT',
            body: itemData,
            token,
            fallback: 'معرفناش نعدّل الصنف',
        });
    },

    deleteMenuItemAdmin(itemId, token) {
        return request(`/admin/menu/${itemId}`, {
            method: 'DELETE',
            token,
            fallback: 'معرفناش نمسح الصنف',
        });
    },

    toggleMenuItemAvailability(itemId, is_available, token) {
        return request(`/admin/menu/${itemId}/availability`, {
            method: 'PUT',
            body: { is_available },
            token,
            fallback: 'معرفناش نحدّث حالة الصنف',
        });
    },

    // ── Admin: categories ─────────────────────────────────────────────────
    getAdminCategories(token) {
        return request('/admin/categories', { token, fallback: 'معرفناش نحمّل الأقسام للإدارة' });
    },

    addCategory(data, token) {
        return request('/admin/categories', {
            method: 'POST',
            body: data,
            token,
            fallback: 'معرفناش نضيف القسم',
        });
    },

    deleteCategory(id, token) {
        return request(`/admin/categories/${id}`, {
            method: 'DELETE',
            token,
            fallback: 'معرفناش نمسح القسم',
        });
    },

    // ── Admin: coupons ────────────────────────────────────────────────────
    getAdminCoupons(token) {
        return request('/admin/coupons', { token, fallback: 'معرفناش نحمّل الكوبونات للإدارة' });
    },

    addCoupon(data, token) {
        return request('/admin/coupons', {
            method: 'POST',
            body: data,
            token,
            fallback: 'معرفناش نضيف الكوبون',
        });
    },

    deleteCoupon(id, token) {
        return request(`/admin/coupons/${id}`, {
            method: 'DELETE',
            token,
            fallback: 'معرفناش نمسح الكوبون',
        });
    },

    // ── Admin: delivery zones ─────────────────────────────────────────────
    getAdminDeliveryZones(token) {
        return request('/admin/delivery-zones', {
            token,
            fallback: 'معرفناش نحمّل مناطق التوصيل للإدارة',
        });
    },

    addDeliveryZone(data, token) {
        return request('/admin/delivery-zones', {
            method: 'POST',
            body: data,
            token,
            fallback: 'معرفناش نضيف منطقة التوصيل',
        });
    },

    updateDeliveryZone(id, data, token) {
        return request(`/admin/delivery-zones/${id}`, {
            method: 'PUT',
            body: data,
            token,
            fallback: 'معرفناش نحدّث منطقة التوصيل',
        });
    },

    deleteDeliveryZone(id, token) {
        return request(`/admin/delivery-zones/${id}`, {
            method: 'DELETE',
            token,
            fallback: 'معرفناش نمسح منطقة التوصيل',
        });
    },

    // ── Admin: stories ────────────────────────────────────────────────────
    getAdminStories(token) {
        return request('/admin/stories', { token, fallback: 'معرفناش نحمّل القصص للإدارة' });
    },

    addStoryAdmin(storyData, token) {
        return request('/admin/stories', {
            method: 'POST',
            body: storyData,
            token,
            fallback: 'معرفناش نضيف القصة',
        });
    },

    deleteStoryAdmin(storyId, token) {
        return request(`/admin/stories/${storyId}`, {
            method: 'DELETE',
            token,
            fallback: 'معرفناش نمسح القصة',
        });
    },

    // ── Admin: suggestions, flash deals, broadcast ────────────────────────
    getAdminSuggestions(token) {
        return request('/admin/suggestions', { token, fallback: 'معرفناش نحمّل الاقتراحات' });
    },

    getAdminFlashDeals(token) {
        return request('/admin/flash-deals', { token, fallback: 'معرفناش نحمّل العروض' });
    },

    createFlashDeal(dealData, token) {
        return request('/admin/flash-deals', {
            method: 'POST',
            body: dealData,
            token,
            fallback: 'معرفناش نعمل العرض',
        });
    },

    deleteFlashDeal(id, token) {
        return request(`/admin/flash-deals/${id}`, {
            method: 'DELETE',
            token,
            fallback: 'معرفناش نمسح العرض',
        });
    },

    broadcastNotification(title, body, token) {
        return request('/admin/broadcast', {
            method: 'POST',
            body: { title, body },
            token,
            fallback: 'معرفناش نبعت الإشعار',
        });
    },
};

export default api;
