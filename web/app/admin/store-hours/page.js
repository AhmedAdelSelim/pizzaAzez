'use client';

import { useCallback, useState } from 'react';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import LoadError from '@/components/LoadError';
import PageHeader from '@/components/PageHeader';
import PageLoading from '@/components/PageLoading';
import { useAuth } from '@/context/AuthContext';
import { useUI } from '@/context/UIContext';
import { useApiResource } from '@/hooks/useApiResource';
import { formatTime } from '@/hooks/useStoreStatus';
import api from '@/lib/api';
import { cx } from '@/lib/utils';

/**
 * Opening hours (Cairo time) and a "stop taking orders now" switch. Customers
 * can still browse while closed; only placing an order is blocked. Orders the
 * admin enters from the dashboard are never blocked.
 */
export default function AdminStoreHoursPage() {
    const { token } = useAuth();
    const { alert, toast } = useUI();

    const fetchHours = useCallback(() => api.getAdminStoreHours(token), [token]);
    const { data, loading, error, reload, setData } = useApiResource(fetchHours, { enabled: Boolean(token) });

    const [form, setForm] = useState(null);
    const [saving, setSaving] = useState(false);

    // Seed the form from the server once it answers.
    const [seededFrom, setSeededFrom] = useState(null);
    if (data?.settings && seededFrom !== data.settings) {
        setSeededFrom(data.settings);
        setForm({
            alwaysOpen: !data.settings.opens_at,
            opensAt: data.settings.opens_at || '12:00',
            closesAt: data.settings.closes_at || '02:00',
            forceClosed: Boolean(data.settings.force_closed),
        });
    }

    const save = async (next = form) => {
        setSaving(true);
        try {
            const result = await api.updateAdminStoreHours(
                {
                    opensAt: next.alwaysOpen ? null : next.opensAt,
                    closesAt: next.alwaysOpen ? null : next.closesAt,
                    forceClosed: next.forceClosed,
                },
                token
            );
            setData(result);
            toast(result.status.open ? 'المطعم مفتوح وبياخد طلبات ✅' : 'المطعم مقفول دلوقتي 🌙', 'success');
        } catch (e) {
            alert('خطأ', e.message);
        } finally {
            setSaving(false);
        }
    };

    if (loading || error || !form) {
        return (
            <main className="flex flex-1 flex-col">
                <PageHeader title="مواعيد العمل" backHref="/admin" />
                {error ? <LoadError message={error} onRetry={reload} /> : <PageLoading />}
            </main>
        );
    }

    const status = data?.status;

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader title="مواعيد العمل" backHref="/admin" />

            <div className="flex flex-col gap-5 p-5">
                {/* Right now */}
                <div
                    data-testid="store-status-now"
                    className={cx(
                        'flex items-center gap-3 rounded-2xl border p-4',
                        status?.open ? 'border-success/40 bg-success/10' : 'border-star/40 bg-star/10'
                    )}
                >
                    <span className="text-3xl" aria-hidden>
                        {status?.open ? '🍕' : '🌙'}
                    </span>
                    <div>
                        <p className={cx('text-base font-extrabold', status?.open ? 'text-success' : 'text-star')}>
                            {status?.open ? 'مفتوح وبياخد طلبات' : 'مقفول دلوقتي'}
                        </p>
                        <p className="text-xs text-muted">
                            {status?.forceClosed
                                ? 'إنت قافل الطلبات يدوي'
                                : status?.opensAt
                                    ? `من ${formatTime(status.opensAt)} لحد ${formatTime(status.closesAt)} (بتوقيت مصر)`
                                    : 'مفتوح طول اليوم'}
                        </p>
                    </div>
                </div>

                {/* Emergency switch, saved immediately */}
                <button
                    type="button"
                    aria-pressed={form.forceClosed}
                    disabled={saving}
                    onClick={() => {
                        const next = { ...form, forceClosed: !form.forceClosed };
                        setForm(next);
                        save(next);
                    }}
                    className={cx(
                        'flex items-center gap-3 rounded-2xl border-[1.5px] p-4 text-start transition',
                        form.forceClosed ? 'border-error bg-error/10' : 'border-border bg-surface'
                    )}
                >
                    <Icon
                        name={form.forceClosed ? 'checkbox' : 'square-outline'}
                        size={24}
                        className={form.forceClosed ? 'text-error' : 'text-muted'}
                    />
                    <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-text">اقفل الطلبات دلوقتي</span>
                        <span className="block text-[11px] text-muted">
                            لو المطبخ زحمة أو فيه ظرف — العملاء يقدروا يتفرجوا بس مش هيطلبوا لحد ما تفتح تاني
                        </span>
                    </span>
                </button>

                {/* Daily hours */}
                <section className="rounded-2xl border border-border bg-surface p-4">
                    <h2 className="mb-3 text-base font-bold text-text">المواعيد اليومية</h2>

                    <button
                        type="button"
                        aria-pressed={form.alwaysOpen}
                        onClick={() => setForm((f) => ({ ...f, alwaysOpen: !f.alwaysOpen }))}
                        className="mb-4 flex items-center gap-2.5 text-sm text-text"
                    >
                        <Icon
                            name={form.alwaysOpen ? 'checkbox' : 'square-outline'}
                            size={22}
                            className={form.alwaysOpen ? 'text-primary' : 'text-muted'}
                        />
                        مفتوح طول اليوم (من غير مواعيد)
                    </button>

                    {!form.alwaysOpen && (
                        <div className="grid grid-cols-2 gap-3">
                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-text">بنفتح الساعة</span>
                                <input
                                    type="time"
                                    dir="ltr"
                                    className="az-input"
                                    value={form.opensAt}
                                    onChange={(e) => setForm((f) => ({ ...f, opensAt: e.target.value }))}
                                />
                                <span className="mt-1 block text-[11px] text-muted">{formatTime(form.opensAt)}</span>
                            </label>
                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-text">بنقفل الساعة</span>
                                <input
                                    type="time"
                                    dir="ltr"
                                    className="az-input"
                                    value={form.closesAt}
                                    onChange={(e) => setForm((f) => ({ ...f, closesAt: e.target.value }))}
                                />
                                <span className="mt-1 block text-[11px] text-muted">{formatTime(form.closesAt)}</span>
                            </label>
                            <p className="col-span-2 text-[11px] text-muted">
                                لو ساعة القفل قبل ساعة الفتح (زي ١٢ الضهر لـ ٢ بالليل) يبقى بنقفل بعد نص الليل.
                            </p>
                        </div>
                    )}

                    <Button
                        title={saving ? 'بنحفظ...' : 'حفظ المواعيد'}
                        onClick={() => save()}
                        loading={saving}
                        className="mt-4"
                    />
                </section>
            </div>
        </main>
    );
}
