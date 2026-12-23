/** The shop's trading name — what a customer-facing receipt should be headed with. */
export const SHOP_NAME = 'بيتزا عزيز';

/**
 * VIP membership fee, per month, in EGP. Collected by the restaurant (cash or
 * Vodafone Cash) before an admin approves or renews; the app only shows it.
 */
export const VIP_MONTHLY_FEE = 30;

/**
 * "Complete your meal" add-ons on the item page, added to the cart as
 * `combo-<id>`. KEEP IN SYNC with backend/src/utils/pricing.js (COMBOS).
 */
export const COMBO_OPTIONS = [
    { id: 'drink', label: 'مشروب غازي', price: 15, emoji: '🥤' },
    { id: 'fries', label: 'بطاطس مقلية', price: 20, emoji: '🍟' },
    { id: 'coleslaw', label: 'كولسلو', price: 12, emoji: '🥗' },
    { id: 'dessert', label: 'كيكة الشوكولاتة', price: 25, emoji: '🍰' },
];

/**
 * Delivery is free once the food reaches FREE_DELIVERY_OVER; for an active VIP
 * member from VIP_FREE_DELIVERY_OVER. KEEP IN SYNC with
 * backend/src/utils/pricing.js.
 */
export const FREE_DELIVERY_OVER = 1000;
export const VIP_FREE_DELIVERY_OVER = 100;

/** VIP and the paid month still running (no expiry = granted before tracking). */
export function isVipActive(user) {
    if (user?.vip_status !== 'vip') return false;
    return !user.vip_expires_at || new Date(user.vip_expires_at) > new Date();
}

/** Loyalty points: every LOYALTY_POINTS_PER_POUND points redeem for 1 EGP off. */
export const LOYALTY_POINTS_PER_POUND = 100;

export const OWNER_INFO = {
    name: 'عزيز (Aziz)',
    role: 'صاحب المطعم والشيف العمومي',
    phone: '01063411691',
    bio: 'حبيت البيتزا من أكتر من ١٥ سنة. في "بيتزا عزيز" إحنا مؤمنين إن السر دايماً في جودة المكونات والوصفة الأصلية المعمولة بحب. إحنا هنا عشان نقدّملكم أحلى طعم في الزرقا.',
    address: 'الزرقا - خلف مركز الشرطة - امتداد شارع البحر',
    socials: {
        facebook: 'https://facebook.com/pizzaaziz',
        instagram: 'https://instagram.com/pizza.aziz',
    },
};
