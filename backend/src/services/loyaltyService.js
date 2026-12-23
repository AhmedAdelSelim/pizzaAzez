const { userRepository } = require('../repositories');
const { getDb } = require('../config/db');
const { cairoToday } = require('../utils/cairoDate');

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
            // Already redeemed, waiting to come off the next order.
            points_credit: Number(user?.points_credit) || 0,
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
        const credit = (Number(user?.points_credit) || 0) + discount;
        // Only while the balance is still what was read, so two taps cannot
        // both spend the same points.
        const { data, error } = await getDb()
            .from('users')
            .update({ loyalty_points: current - pointsToRedeem, points_credit: credit })
            .eq('id', userId)
            .eq('loyalty_points', current)
            .select('id');
        if (error) throw new Error(error.message);
        if (!data?.length) throw new Error('رصيد نقاطك اتغير، جرّب تاني');
        return { discount, points_used: pointsToRedeem, credit };
    }

    /**
     * Spend `use` EGP of the customer's points credit on an order, only if the
     * credit is still `expected` (nothing else spent it meanwhile).
     */
    async claimPointsCredit(userId, expected, use) {
        if (!(use > 0)) return;
        const { data, error } = await getDb()
            .from('users')
            .update({ points_credit: expected - use })
            .eq('id', userId)
            .eq('points_credit', expected)
            .select('id');
        if (error) throw new Error(error.message);
        if (!data?.length) throw new Error('رصيد نقاطك اتغير، جرّب تاني');
    }

    /** Give back credit claimed for an order that then failed to save. */
    async releasePointsCredit(userId, use) {
        if (!(use > 0)) return;
        const user = await userRepository.findOne({ id: userId });
        await userRepository.update(
            { id: userId },
            { points_credit: (Number(user?.points_credit) || 0) + use }
        );
    }

    async applyReferral(referralCode, newUserId) {
        const suffix = referralCode.toUpperCase().replace('AZEZ', '');
        const { data } = await getDb().from('users').select('*').ilike('phone', `%${suffix}`);
        if (!data || data.length === 0) throw new Error('كود الإحالة غلط');

        const referrer = data[0];
        if (referrer.id === newUserId) throw new Error('مينفعش تستخدم الكود بتاعك');

        const REFERRAL_POINTS = 500; // 5 EGP at 100 points = 1 EGP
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
        // Stored as YYYY-MM-DD; compared with the date in Egypt, not on the server.
        const [, month, day] = String(user.birthday).slice(0, 10).split('-').map(Number);
        const today = cairoToday();
        return month === today.month && day === today.day;
    }

    /** Today is their birthday and this year's discount is still unused. */
    async checkBirthdayDiscount(userId) {
        const user = await userRepository.findOne({ id: userId });
        const eligible =
            this._isBirthdayToday(user) &&
            user.birthday_discount_year !== cairoToday().year;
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
        const year = cairoToday().year;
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
