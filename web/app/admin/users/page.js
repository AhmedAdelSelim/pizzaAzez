'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import PageHeader from '@/components/PageHeader';
import SearchBar from '@/components/SearchBar';
import LoadError from '@/components/LoadError';
import PageLoading from '@/components/PageLoading';
import { useAuth } from '@/context/AuthContext';
import { useSSE } from '@/context/SSEContext';
import { useUI } from '@/context/UIContext';
import { useApiResource } from '@/hooks/useApiResource';
import api from '@/lib/api';
import { cx, egp, storyCount } from '@/lib/utils';
import { VIP_MONTHLY_FEE } from '@/lib/restaurant';

export default function AdminUsersPage() {
    const { token } = useAuth();
    const sse = useSSE();
    const { alert, choose, confirm, toast } = useUI();
    const [searchQuery, setSearchQuery] = useState('');
    // Customers set their birthday once; only an admin can change it after.
    const [birthdayFor, setBirthdayFor] = useState(null);
    const [birthdayValue, setBirthdayValue] = useState('');
    const [savingBirthday, setSavingBirthday] = useState(false);

    const fetchUsers = useCallback(() => api.getAdminUsers(token), [token]);
    const {
        data: users,
        loading,
        error: loadError,
        reload: loadUsers,
    } = useApiResource(fetchUsers, {
        enabled: Boolean(token),
        initialData: [],
    });

    // VIP badges follow requests and decisions made anywhere, live.
    useEffect(() => {
        if (!sse) return;
        const offs = ['vip_request', 'vip_updated', 'resync'].map((e) => sse.on(e, loadUsers));
        return () => offs.forEach((off) => off());
    }, [sse, loadUsers]);

    const filteredUsers = useMemo(() => {
        if (!searchQuery) return users;
        const q = searchQuery.toLowerCase();
        return users.filter(
            (user) => user.name?.toLowerCase().includes(q) || user.phone?.includes(searchQuery)
        );
    }, [users, searchQuery]);

    const toggleUserStatus = async (user) => {
        const isActive = user.is_active !== false;
        const actionText = isActive ? 'تعطيل' : 'تفعيل';

        const ok = await confirm(
            `تأكيد ال${actionText}`,
            `متأكد من ${actionText} الحساب ده؟`,
            { confirmText: 'تأكيد', destructive: isActive }
        );
        if (!ok) return;

        try {
            await api.updateUserStatus(user.id, !isActive, token);
            toast(isActive ? 'الحساب اتعطّل' : 'الحساب اتفعّل', 'success');
            loadUsers();
        } catch (error) {
            alert('خطأ', error.message);
        }
    };

    const toggleVipStatus = async (user) => {
        const isVip = user.vip_status === 'vip';
        const ok = await confirm(
            isVip ? 'إلغاء VIP' : 'تفعيل VIP',
            isVip
                ? 'عايز تلغي عضوية VIP للمستخدم ده؟'
                : `اتأكد إنك استلمت رسوم الاشتراك (${egp(VIP_MONTHLY_FEE)}) قبل التفعيل. العضوية هتتفعّل لمدة شهر.`,
            { confirmText: 'تأكيد', destructive: isVip }
        );
        if (!ok) return;

        try {
            await api.handleVipRequest(user.id, isVip ? 'none' : 'vip', token);
            loadUsers();
        } catch (error) {
            alert('خطأ', error.message);
        }
    };

    // For a VIP who has used up the month and phoned in for more.
    const grantStoryCredits = async (user) => {
        const quota = user.story_quota;
        const amount = await choose(
            'قصص إضافية',
            `${user.name || user.phone} — استخدم ${quota?.used ?? 0} من ${quota?.limit ?? 10} قصص الشهر ده.`,
            [
                { label: `+${storyCount(5)}`, value: 5 },
                { label: `+${storyCount(10)}`, value: 10 },
                { label: `+${storyCount(20)}`, value: 20 },
            ]
        );
        if (!amount) return;

        try {
            await api.grantStoryCredits(user.id, amount, token);
            toast(`اتضاف ${storyCount(amount)} زيادة`, 'success');
            loadUsers();
        } catch (error) {
            alert('خطأ', error.message);
        }
    };

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader title="إدارة العملاء" backHref="/admin" />

            <div className="p-5 pb-3">
                <SearchBar
                    placeholder="دوّر بالاسم أو رقم التليفون..."
                    value={searchQuery}
                    onChange={setSearchQuery}
                />
            </div>

            {loading ? (
                <PageLoading />
            ) : loadError ? (
                <LoadError message={loadError} onRetry={loadUsers} />
            ) : filteredUsers.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-muted">
                    <Icon name="people-outline" size={64} />
                    <p className="text-sm">ملقيناش مستخدمين</p>
                </div>
            ) : (
                <div className="flex flex-col gap-3 p-5 pt-2">
                    {filteredUsers.map((user) => {
                        const isActive = user.is_active !== false;
                        const isVip = user.vip_status === 'vip';
                        const isPending = user.vip_status === 'pending';

                        return (
                            <article
                                key={user.id}
                                className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-4"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="text-sm font-bold text-text">
                                            {user.name || 'من غير اسم'}
                                        </p>
                                        {isVip && (
                                            <span
                                                className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                                                style={{ background: 'linear-gradient(to left, #FFD700, #FFA000)' }}
                                            >
                                                <Icon name="star" size={10} />
                                                VIP
                                            </span>
                                        )}
                                        {isPending && (
                                            <span className="rounded-full bg-warning/20 px-2 py-0.5 text-[10px] font-bold text-warning">
                                                معلق
                                            </span>
                                        )}
                                        {!isActive && (
                                            <span className="rounded-full bg-error/20 px-2 py-0.5 text-[10px] font-bold text-error">
                                                معطل
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-muted" dir="ltr">
                                        {user.phone}
                                    </p>
                                    <p className="text-[11px] text-muted">
                                        {user.role === 'admin' ? 'مدير' : 'عميل'}
                                        {user.birthday && (
                                            <>
                                                {' · 🎂 '}
                                                <span dir="ltr">{String(user.birthday).slice(0, 10)}</span>
                                            </>
                                        )}
                                    </p>
                                    {isVip && user.story_quota && (
                                        <p className="mt-0.5 text-[11px] text-star">
                                            القصص: {user.story_quota.used}/{user.story_quota.limit}
                                            {user.story_quota.bonus > 0 &&
                                                ` (+${user.story_quota.bonus} إضافية)`}
                                            {user.vip_expires_at &&
                                                ` • ينتهي ${new Date(
                                                    user.vip_expires_at
                                                ).toLocaleDateString('ar-EG')}`}
                                        </p>
                                    )}
                                </div>

                                {user.role !== 'admin' && (
                                    <div className="flex shrink-0 flex-wrap gap-2">
                                        {isVip && (
                                            <button
                                                type="button"
                                                onClick={() => grantStoryCredits(user)}
                                                className="flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-[11px] font-semibold text-white transition hover:brightness-110"
                                            >
                                                <Icon name="add-circle-outline" size={13} />
                                                قصص إضافية
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setBirthdayFor(user);
                                                setBirthdayValue(user.birthday ? String(user.birthday).slice(0, 10) : '');
                                            }}
                                            className="flex items-center gap-1 rounded-lg bg-surface-light px-3 py-2 text-[11px] font-semibold text-text transition hover:brightness-110"
                                        >
                                            <Icon name="calendar-outline" size={13} />
                                            الميلاد
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => toggleVipStatus(user)}
                                            className={cx(
                                                'flex items-center gap-1 rounded-lg px-3 py-2 text-[11px] font-semibold text-white transition hover:brightness-110',
                                                isVip ? 'bg-muted' : 'bg-star/80'
                                            )}
                                        >
                                            <Icon name={isVip ? 'star' : 'star-outline'} size={13} />
                                            {isVip ? 'إلغاء VIP' : 'VIP'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => toggleUserStatus(user)}
                                            className={cx(
                                                'flex items-center gap-1 rounded-lg px-3 py-2 text-[11px] font-semibold text-white transition hover:brightness-110',
                                                isActive ? 'bg-error' : 'bg-accent'
                                            )}
                                        >
                                            <Icon
                                                name={isActive ? 'ban-outline' : 'checkmark-circle-outline'}
                                                size={13}
                                            />
                                            {isActive ? 'تعطيل' : 'تفعيل'}
                                        </button>
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}

            <Modal
                open={Boolean(birthdayFor)}
                onClose={() => setBirthdayFor(null)}
                title={`تاريخ ميلاد ${birthdayFor?.name || ''}`}
            >
                <p className="mb-3 text-xs text-muted">
                    العميل مش بيقدر يغيّره بنفسه بعد ما يسجله. خصم عيد الميلاد بيتاخد مرة واحدة في السنة.
                </p>
                <input
                    type="date"
                    dir="ltr"
                    className="az-input mb-4"
                    value={birthdayValue}
                    onChange={(e) => setBirthdayValue(e.target.value)}
                />
                <div className="flex gap-3">
                    <Button title="إلغاء" variant="secondary" onClick={() => setBirthdayFor(null)} />
                    <Button
                        title={savingBirthday ? 'بنحفظ...' : 'حفظ'}
                        loading={savingBirthday}
                        onClick={async () => {
                            setSavingBirthday(true);
                            try {
                                await api.setUserBirthday(birthdayFor.id, birthdayValue || null, token);
                                toast('تاريخ الميلاد اتعدّل', 'success');
                                setBirthdayFor(null);
                                loadUsers();
                            } catch (e) {
                                alert('خطأ', e.message);
                            } finally {
                                setSavingBirthday(false);
                            }
                        }}
                    />
                </div>
            </Modal>
        </main>
    );
}
