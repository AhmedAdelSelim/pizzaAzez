const { userRepository } = require('../repositories');
const { getDb } = require('../config/db');

class LoyaltyService {
    // 1 point per EGP spent; every 100 points redeem for 1 EGP off.
    POINTS_PER_EGP = 1;
    POINTS_PER_DISCOUNT = 100;
    DISCOUNT_PER_BLOCK = 1;

    async getPoints(userId) {
        const user = await userRepository.findOne({ id: userId });
        const points = user?.loyalty_points || 0;
        return {
            points,
            discount_available: Math.floor(points / this.POINTS_PER_DISCOUNT) * this.DISCOUNT_PER_BLOCK,
        };
    }

    async awardPoints(userId, orderTotal) {
        const user = await userRepository.findOne({ id: userId });
        const current = user?.loyalty_points || 0;
        const earned = Math.floor(orderTotal * this.POINTS_PER_EGP);
        await userRepository.update({ id: userId }, { loyalty_points: current + earned });
        return earned;
    }

    async redeemPoints(userId, pointsToRedeem) {
        if (pointsToRedeem < this.POINTS_PER_DISCOUNT)
            throw new Error(`أقل حاجة تستبدلها ${this.POINTS_PER_DISCOUNT} نقطة`);
        if (pointsToRedeem % this.POINTS_PER_DISCOUNT !== 0)
            throw new Error(`لازم تستبدل النقاط بمضاعفات ${this.POINTS_PER_DISCOUNT}`);

        const user = await userRepository.findOne({ id: userId });
        const current = user?.loyalty_points || 0;
        if (current < pointsToRedeem) throw new Error('نقاطك مش كفاية');

        const discount = (pointsToRedeem / this.POINTS_PER_DISCOUNT) * this.DISCOUNT_PER_BLOCK;
        await userRepository.update({ id: userId }, { loyalty_points: current - pointsToRedeem });
        return { discount, points_used: pointsToRedeem };
    }

    async applyReferral(referralCode, newUserId) {
        const suffix = referralCode.toUpperCase().replace('AZEZ', '');
        const { data } = await getDb().from('users').select('*').ilike('phone', `%${suffix}`);
        if (!data || data.length === 0) throw new Error('كود الإحالة غلط');

        const referrer = data[0];
        if (referrer.id === newUserId) throw new Error('مينفعش تستخدم الكود بتاعك');

        const REFERRAL_POINTS = 50;
        await this.awardPoints(referrer.id, REFERRAL_POINTS);
        await this.awardPoints(newUserId, REFERRAL_POINTS);

        // Track referral count
        const currentCount = referrer.referral_count || 0;
        await userRepository.update({ id: referrer.id }, { referral_count: currentCount + 1 });

        return { success: true, points_awarded: REFERRAL_POINTS };
    }

    async getReferralStats(userId) {
        const user = await userRepository.findOne({ id: userId });
        return {
            referral_count: user?.referral_count || 0,
            points_from_referrals: (user?.referral_count || 0) * 50,
            referral_code: user?.phone ? `AZEZ${user.phone.slice(-4)}` : null,
        };
    }

    BIRTHDAY_DISCOUNT_PERCENT = 10;

    _isBirthdayToday(user) {
        if (!user?.birthday) return false;
        const today = new Date();
        const bday = new Date(user.birthday);
        return bday.getMonth() === today.getMonth() && bday.getDate() === today.getDate();
    }

    /** Today is their birthday and this year's discount is still unused. */
    async checkBirthdayDiscount(userId) {
        const user = await userRepository.findOne({ id: userId });
        const eligible =
            this._isBirthdayToday(user) &&
            user.birthday_discount_year !== new Date().getFullYear();
        return { has_discount: eligible, discount_percent: eligible ? this.BIRTHDAY_DISCOUNT_PERCENT : 0 };
    }

    /**
     * Use this year's birthday discount, once. The conditional update only
     * matches while the year is unrecorded, so two orders sent at the same
     * moment cannot both claim it.
     * @returns the year previously recorded, to undo the claim if the order
     *          then fails to save.
     */
    async claimBirthdayDiscount(userId) {
        const user = await userRepository.findOne({ id: userId });
        if (!this._isBirthdayToday(user)) {
            throw new Error('خصم عيد الميلاد متاح يوم عيد ميلادك بس');
        }
        const year = new Date().getFullYear();
        const previous = user.birthday_discount_year ?? null;
        const { data, error } = await getDb()
            .from('users')
            .update({ birthday_discount_year: year })
            .eq('id', userId)
            .or(`birthday_discount_year.is.null,birthday_discount_year.neq.${year}`)
            .select('id');
        if (error) throw new Error(error.message);
        if (!data?.length) {
            throw new Error('خصم عيد الميلاد اتستخدم قبل كده، هيرجعلك في عيد ميلادك الجاي 🎂');
        }
        return previous;
    }

    async releaseBirthdayDiscount(userId, previous) {
        await userRepository.update({ id: userId }, { birthday_discount_year: previous });
    }
}

module.exports = new LoyaltyService();
