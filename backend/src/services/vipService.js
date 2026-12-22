const { userRepository } = require('../repositories');
const sseService = require('./sseService');

/**
 * Live VIP updates. The customer hears about their own membership; admins hear
 * about every change so request lists and counters stay current. Only the
 * fields a screen needs go out, never the user row.
 */
function announceVip(user, previousStatus) {
    if (!user?.id) return;
    const status = user.vip_status;
    sseService.sendToUser(user.id, 'vip_status', {
        status,
        previousStatus,
        expiresAt: user.vip_expires_at || null,
    });
    sseService.sendToAdmins('vip_updated', { userId: user.id, status });
}

class VipService {
    async requestVip(userId) {
        console.log('vipService: Requesting VIP for userId:', userId);
        try {
            const before = await userRepository.findOne({ id: userId });
            const result = await userRepository.update({ id: userId }, { vip_status: 'pending' });
            console.log('vipService: Update result success');
            if (before?.vip_status !== 'pending') {
                sseService.sendToAdmins('vip_request', { userId, name: result?.name || '' });
            }
            announceVip(result, before?.vip_status);
            return result;
        } catch (error) {
            console.error('vipService requestVip error:', error);
            throw error;
        }
    }

    async getPendingRequests() {
        console.log('vipService: Getting pending requests');
        return await userRepository.find({ vip_status: 'pending' });
    }

    async handleVipRequest(userId, status) {
        // status should be 'vip' or 'none' (declined)
        const finalStatus = status === 'vip' ? 'vip' : 'none';
        console.log('vipService: Handling VIP request for:', userId, 'Status:', finalStatus);

        const updates = { vip_status: finalStatus };
        const current = await userRepository.findOne({ id: userId });

        if (finalStatus === 'vip') {
            // Approving starts a one-month subscription. An existing unexpired
            // membership is extended rather than truncated, so approving twice
            // never costs the member time.
            const now = new Date();
            const existing = current?.vip_expires_at ? new Date(current.vip_expires_at) : null;
            const from = existing && existing > now ? existing : now;

            const expires = new Date(from);
            expires.setMonth(expires.getMonth() + 1);
            updates.vip_expires_at = expires.toISOString();
        } else {
            updates.vip_expires_at = null;
        }

        const result = await userRepository.update({ id: userId }, updates);
        announceVip(result, current?.vip_status);
        return result;
    }

    /** Extend an active membership by whole months (admin renewal). */
    async extendSubscription(userId, months = 1) {
        const count = parseInt(months, 10);
        if (!Number.isFinite(count) || count <= 0) {
            throw new Error('عدد الشهور مش صحيح');
        }

        const user = await userRepository.findOne({ id: userId });
        if (!user) throw new Error('المستخدم ده مش موجود');

        const now = new Date();
        const existing = user.vip_expires_at ? new Date(user.vip_expires_at) : null;
        const from = existing && existing > now ? existing : now;

        const expires = new Date(from);
        expires.setMonth(expires.getMonth() + count);

        const result = await userRepository.update(
            { id: userId },
            { vip_status: 'vip', vip_expires_at: expires.toISOString() }
        );
        announceVip(result, user.vip_status);
        return result;
    }
}

module.exports = new VipService();
module.exports.announceVip = announceVip;
