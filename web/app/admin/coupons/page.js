'use client';

import { useCallback, useState } from 'react';
import Button from '@/components/Button';
import Ltr from '@/components/Ltr';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import PageHeader from '@/components/PageHeader';
import LoadError from '@/components/LoadError';
import PageLoading from '@/components/PageLoading';
import { useAuth } from '@/context/AuthContext';
import { useUI } from '@/context/UIContext';
import { useApiResource } from '@/hooks/useApiResource';
import api from '@/lib/api';
import { cx } from '@/lib/utils';

export default function AdminCouponsPage() {
    const { token } = useAuth();
    const { alert, confirm, toast } = useUI();

    const [modalOpen, setModalOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const [code, setCode] = useState('');
    const [discountType, setDiscountType] = useState('percentage');
    const [discountValue, setDiscountValue] = useState('');
    const [isActive, setIsActive] = useState(true);
    // Blank = no limit.
    const [maxUses, setMaxUses] = useState('');
    const [perUserLimit, setPerUserLimit] = useState('1');

    const fetchCoupons = useCallback(() => api.getAdminCoupons(token), [token]);
    const {
        data: coupons,
        loading,
        error: loadError,
        reload: loadCoupons,
    } = useApiResource(fetchCoupons, {
        enabled: Boolean(token),
        initialData: [],
    });

    const resetForm = () => {
        setCode('');
        setDiscountType('percentage');
        setDiscountValue('');
        setIsActive(true);
        setMaxUses('');
        setPerUserLimit('1');
    };

    const handleAddCoupon = async () => {
        if (!code.trim() || !discountValue) {
            alert('تنبيه', 'كمّل كل الخانات');
            return;
        }

        try {
            setSubmitting(true);
            await api.addCoupon(
                {
                    code: code.trim().toUpperCase(),
                    type: discountType,
                    value: parseFloat(discountValue),
                    is_active: isActive,
                    max_uses: maxUses ? parseInt(maxUses, 10) : null,
                    per_user_limit: perUserLimit ? parseInt(perUserLimit, 10) : null,
                },
                token
            );
            setModalOpen(false);
            resetForm();
            loadCoupons();
            toast('الكوبون اتضاف', 'success');
        } catch (error) {
            alert('خطأ', error.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeleteCoupon = async (coupon) => {
        const ok = await confirm('حذف الكوبون', `متأكد إنك عايز تمسح كود الخصم "${coupon.code}"؟`, {
            confirmText: 'حذف',
            destructive: true,
        });
        if (!ok) return;

        try {
            await api.deleteCoupon(coupon.id, token);
            loadCoupons();
            toast('الكوبون اتمسح', 'success');
        } catch (error) {
            alert('خطأ', error.message);
        }
    };

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader
                title="إدارة الكوبونات"
                backHref="/admin"
                action={
                    <button
                        type="button"
                        onClick={() => setModalOpen(true)}
                        aria-label="إضافة كوبون"
                        className="grid size-10 place-items-center rounded-full bg-primary text-white transition hover:bg-primary-dark"
                    >
                        <Icon name="add" size={24} />
                    </button>
                }
            />

            {loading ? (
                <PageLoading />
            ) : loadError ? (
                <LoadError message={loadError} onRetry={loadCoupons} />
            ) : coupons.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-muted">
                    <Icon name="ticket-outline" size={64} />
                    <p className="text-sm">مفيش كوبونات</p>
                </div>
            ) : (
                <div className="flex flex-col gap-3 p-5">
                    {coupons.map((coupon) => (
                        <div key={coupon.id} className="rounded-2xl border border-border bg-surface p-4">
                            <div className="mb-2 flex items-center justify-between">
                                <span className="text-base font-extrabold tracking-widest text-primary">
                                    <Ltr>{coupon.code}</Ltr>
                                </span>
                                <span
                                    className={cx(
                                        'rounded-full px-3 py-1 text-[11px] font-semibold',
                                        coupon.is_active
                                            ? 'bg-accent/15 text-accent'
                                            : 'bg-muted/20 text-muted'
                                    )}
                                >
                                    {coupon.is_active ? 'نشط' : 'معطل'}
                                </span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="flex flex-col gap-0.5 text-xs text-muted">
                                    <span>
                                        الخصم: {coupon.value}
                                        {coupon.type === 'percentage' ? '%' : ' ج.م'}
                                    </span>
                                    <span data-testid="coupon-usage">
                                        اتستخدم {coupon.uses ?? 0}
                                        {coupon.max_uses ? ` من ${coupon.max_uses}` : ''} مرة
                                        {' · '}
                                        {coupon.per_user_limit
                                            ? `${coupon.per_user_limit === 1 ? 'مرة واحدة' : `${coupon.per_user_limit} مرات`} لكل عميل`
                                            : 'مفتوح لكل عميل'}
                                    </span>
                                </span>
                                <button
                                    type="button"
                                    onClick={() => handleDeleteCoupon(coupon)}
                                    aria-label="حذف"
                                    className="grid size-9 place-items-center rounded-xl bg-error/15 text-error transition hover:bg-error/25"
                                >
                                    <Icon name="trash-outline" size={20} />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <Modal
                open={modalOpen}
                onClose={() => {
                    setModalOpen(false);
                    resetForm();
                }}
                title="إضافة كوبون جديد"
            >
                <label className="mb-3 block">
                    <span className="mb-2 block text-sm font-semibold text-text">كود الخصم</span>
                    <input
                        className="az-input uppercase"
                        placeholder="مثلاً: PIZZA10"
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                    />
                </label>

                <div className="mb-3">
                    <span className="mb-2 block text-sm font-semibold text-text">نوع الخصم</span>
                    <div className="flex gap-2">
                        {[
                            { value: 'percentage', label: 'نسبة مئوية (%)' },
                            { value: 'fixed', label: 'مبلغ ثابت' },
                        ].map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => setDiscountType(option.value)}
                                className={cx(
                                    'flex-1 rounded-xl border py-2.5 text-xs transition',
                                    discountType === option.value
                                        ? 'border-primary bg-primary font-bold text-white'
                                        : 'border-border bg-background-light text-muted'
                                )}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                </div>

                <label className="mb-3 block">
                    <span className="mb-2 block text-sm font-semibold text-text">قيمة الخصم</span>
                    <input
                        type="number"
                        className="az-input"
                        placeholder="القيمة"
                        value={discountValue}
                        onChange={(e) => setDiscountValue(e.target.value)}
                    />
                </label>

                <div className="mb-3 grid grid-cols-2 gap-3">
                    <label className="block">
                        <span className="mb-2 block text-sm font-semibold text-text">أقصى عدد مرات</span>
                        <input
                            type="number"
                            min="1"
                            inputMode="numeric"
                            className="az-input"
                            placeholder="فاضي = مفتوح"
                            value={maxUses}
                            onChange={(e) => setMaxUses(e.target.value)}
                        />
                    </label>
                    <label className="block">
                        <span className="mb-2 block text-sm font-semibold text-text">مرات لكل عميل</span>
                        <input
                            type="number"
                            min="1"
                            inputMode="numeric"
                            className="az-input"
                            placeholder="فاضي = مفتوح"
                            value={perUserLimit}
                            onChange={(e) => setPerUserLimit(e.target.value)}
                        />
                    </label>
                </div>

                <button
                    type="button"
                    onClick={() => setIsActive((v) => !v)}
                    className="mb-5 flex items-center gap-2.5 text-sm text-text"
                >
                    <Icon
                        name={isActive ? 'checkbox' : 'square-outline'}
                        size={24}
                        className={isActive ? 'text-primary' : 'text-muted'}
                    />
                    فعّل الكوبون على طول
                </button>

                <div className="flex gap-3">
                    <Button
                        title="إلغاء"
                        variant="secondary"
                        onClick={() => {
                            setModalOpen(false);
                            resetForm();
                        }}
                    />
                    <Button
                        title={submitting ? 'بنحفظ...' : 'حفظ'}
                        onClick={handleAddCoupon}
                        loading={submitting}
                    />
                </div>
            </Modal>
        </main>
    );
}
