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

    /** Points each side gets: 500 = 5 EGP at 100 points to the pound. */
    REFERRAL_POINTS = 500;

    /**
     * Add points without losing a concurrent change: the update only lands
     * while the balance is still what was read, retrying a few times.
     */
    async addPoints(userId, points) {
        for (let attempt = 0; attempt < 5; attempt++) {
            const user = await userRepository.findOne({ id: userId });
            if (!user) return 0;
            const current = Number(user.loyalty_points) || 0;
            const { data, error } = await getDb()
                .from('users')
                .update({ loyalty_points: current + points })
                .eq('id', userId)
                .eq('loyalty_points', current)
                .select('id');
            if (error) throw new Error(error.message);
            if (data?.length) return points;
        }
        throw new Error('معرفناش نضيف النقاط، جرّب تاني');
    }

    /** A fresh, unused code: AZ + 6 characters that can't be misread. */
    async newReferralCode() {
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        for (let attempt = 0; attempt < 10; attempt++) {
            const bytes = require('crypto').randomBytes(6);
            const code = 'AZ' + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
            const taken = await userRepository.findOne({ referral_code: code });
            if (!taken) return code;
        }
        throw new Error('معرفناش نعمل كود إحالة، جرّب تاني');
    }

    /** The customer a code belongs to, or throws the message a customer sees. */
    async findReferrer(code) {
        const clean = String(code || '').trim().toUpperCase();
        if (!/^AZ[A-Z0-9]{6}$/.test(clean)) throw new Error('كود الإحالة غلط — اتأكد منه أو سيبه فاضي');
        const referrer = await userRepository.findOne({ referral_code: clean });
        if (!referrer) throw new Error('كود الإحالة غلط — اتأكد منه أو سيبه فاضي');
        return referrer;
    }

    /**
     * Link a customer to whoever referred them. Only once per account (the
     * update needs referred_by still empty) and only before their first
     * order. Both are paid when that first order is delivered.
     */
    async applyReferral(code, userId) {
        const referrer = await this.findReferrer(code);
        if (referrer.id === userId) throw new Error('مينفعش تستخدم الكود بتاعك');

        const { data: orders } = await getDb().from('orders').select('id').eq('user_id', userId).limit(1);
        if (orders?.length) throw new Error('كود الإحالة بيتكتب قبل أول طلب بس');

        const { data, error } = await getDb()
            .from('users')
            .update({ referred_by: referrer.id, referral_bonus_pending: true })
            .eq('id', userId)
            .is('referred_by', null)
            .select('id');
        if (error) throw new Error(error.message);
        if (!data?.length) throw new Error('إنت استخدمت كود إحالة قبل كده');

        return { success: true, points_pending: this.REFERRAL_POINTS };
    }

    /**
     * Called when an order is delivered: if it's the first delivered order of
     * someone who signed up with a code, pay them and their referrer, once
     * each (each payment is claimed by flipping its flag atomically).
     */
    async rewardReferrer(userId) {
        if (!userId) return;
        const { data: own, error: ownError } = await getDb()
            .from('users')
            .update({ referral_bonus_pending: false })
            .eq('id', userId)
            .eq('referral_bonus_pending', true)
            .select('id');
        if (ownError) throw new Error(ownError.message);
        if (own?.length) await this.addPoints(userId, this.REFERRAL_POINTS);

        const { data, error } = await getDb()
            .from('users')
            .update({ referral_rewarded: true })
            .eq('id', userId)
            .eq('referral_rewarded', false)
            .not('referred_by', 'is', null)
            .select('referred_by');
        if (error) throw new Error(error.message);
        const referrerId = data?.[0]?.referred_by;
        if (!referrerId) return;
        await this.addPoints(referrerId, this.REFERRAL_POINTS);
        const referrer = await userRepository.findOne({ id: referrerId });
        await userRepository.update(
            { id: referrerId },
            { referral_count: (Number(referrer?.referral_count) || 0) + 1 }
        );
    }

    async getReferralStats(userId) {
        const user = await userRepository.findOne({ id: userId });
        const { count: waiting } = await getDb()
            .from('users')
            .select('id', { count: 'exact', head: true })
            .eq('referred_by', userId)
            .eq('referral_rewarded', false);
        return {
            referral_code: user?.referral_code || null,
            // Friends whose first order arrived, so the points were paid.
            referral_count: user?.referral_count || 0,
            points_from_referrals: (user?.referral_count || 0) * this.REFERRAL_POINTS,
            // Signed up with the code, first order not delivered yet.
            referrals_waiting: waiting || 0,
            referral_points: this.REFERRAL_POINTS,
            referred: Boolean(user?.referred_by),
            // Signed up with a code; their own points come with their first delivered order.
            own_points_waiting: Boolean(user?.referral_bonus_pending),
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
