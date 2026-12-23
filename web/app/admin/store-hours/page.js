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
// The Egyptian week starts on Saturday. Keys are weekday numbers (0 = Sunday).
const DAYS = [
    { key: '6', label: 'السبت' },
    { key: '0', label: 'الحد' },
    { key: '1', label: 'الاتنين' },
    { key: '2', label: 'التلات' },
    { key: '3', label: 'الأربع' },
    { key: '4', label: 'الخميس' },
    { key: '5', label: 'الجمعة' },
];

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
        const week = data.settings.weekly_hours || {};
        setForm({
            alwaysOpen: !data.settings.opens_at,
            opensAt: data.settings.opens_at || '12:00',
            closesAt: data.settings.closes_at || '02:00',
            forceClosed: Boolean(data.settings.force_closed),
            weekly: Object.fromEntries(
                DAYS.map(({ key }) => {
                    const rule = week[key];
                    return [
                        key,
                        {
                            mode: rule?.closed ? 'closed' : rule?.opens ? 'custom' : 'normal',
                            opens: rule?.opens || '12:00',
                            closes: rule?.closes || '02:00',
                        },
                    ];
                })
            ),
            ramadanOn: Boolean(data.settings.ramadan_hours),
            ramadanOpens: data.settings.ramadan_hours?.opens || '18:00',
            ramadanCloses: data.settings.ramadan_hours?.closes || '04:00',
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
                    weeklyHours: Object.fromEntries(
                        Object.entries(next.weekly)
                            .filter(([, r]) => r.mode !== 'normal')
                            .map(([k, r]) => [k, r.mode === 'closed' ? { closed: true } : { opens: r.opens, closes: r.closes }])
                    ),
                    ramadanHours: next.ramadanOn ? { opens: next.ramadanOpens, closes: next.ramadanCloses } : null,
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
                                : status?.open
                                    ? status.closesAt
                                        ? `بنقفل الساعة ${formatTime(status.closesAt)} (بتوقيت مصر)`
                                        : 'مفتوح طول اليوم'
                                    : status?.opensAt
                                        ? `بنفتح ${status.opensDay ? `${status.opensDay} ` : ''}الساعة ${formatTime(status.opensAt)}`
                                        : 'مقفول طول الأسبوع'}
                            {status?.ramadan && ' · 🌙 مواعيد رمضان'}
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

                </section>

                {/* Days that differ from the normal hours */}
                <section className="rounded-2xl border border-border bg-surface p-4">
                    <h2 className="mb-1 text-base font-bold text-text">أيام ليها مواعيد مختلفة</h2>
                    <p className="mb-3 text-[11px] text-muted">
                        سيب اليوم &quot;زي كل يوم&quot; لو مواعيده عادية. مواعيد اليوم اللي بتعدي نص الليل بتحسب على اليوم
                        اللي فتحنا فيه.
                    </p>
                    <div className="flex flex-col divide-y divide-border">
                        {DAYS.map(({ key, label }) => {
                            const rule = form.weekly[key];
                            const setRule = (patch) =>
                                setForm((f) => ({ ...f, weekly: { ...f.weekly, [key]: { ...f.weekly[key], ...patch } } }));
                            return (
                                <div key={key} className="flex flex-wrap items-center gap-2 py-2.5" data-testid={`day-${key}`}>
                                    <span className="w-16 text-sm font-semibold text-text">{label}</span>
                                    <div className="flex gap-1 rounded-xl bg-background-light p-1 text-[11px] font-bold">
                                        {[
                                            ['normal', 'زي كل يوم'],
                                            ['custom', 'مواعيد تانية'],
                                            ['closed', 'إجازة'],
                                        ].map(([mode, text]) => (
                                            <button
                                                key={mode}
                                                type="button"
                                                aria-pressed={rule.mode === mode}
                                                onClick={() => setRule({ mode })}
                                                className={cx(
                                                    'rounded-lg px-2.5 py-1.5 transition',
                                                    rule.mode === mode
                                                        ? mode === 'closed'
                                                            ? 'bg-error text-white'
                                                            : 'bg-primary text-white'
                                                        : 'text-muted hover:text-text'
                                                )}
                                            >
                                                {text}
                                            </button>
                                        ))}
                                    </div>
                                    {rule.mode === 'custom' && (
                                        <div className="flex w-full items-center gap-2 ps-16 text-xs text-muted">
                                            من
                                            <input
                                                type="time"
                                                dir="ltr"
                                                aria-label={`فتح يوم ${label}`}
                                                className="az-input !w-auto !py-1.5"
                                                value={rule.opens}
                                                onChange={(e) => setRule({ opens: e.target.value })}
                                            />
                                            لحد
                                            <input
                                                type="time"
                                                dir="ltr"
                                                aria-label={`قفل يوم ${label}`}
                                                className="az-input !w-auto !py-1.5"
                                                value={rule.closes}
                                                onChange={(e) => setRule({ closes: e.target.value })}
                                            />
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* Ramadan */}
                <section className="rounded-2xl border border-border bg-surface p-4">
                    <button
                        type="button"
                        aria-pressed={form.ramadanOn}
                        onClick={() => setForm((f) => ({ ...f, ramadanOn: !f.ramadanOn }))}
                        className="flex w-full items-center gap-2.5 text-start"
                    >
                        <Icon
                            name={form.ramadanOn ? 'checkbox' : 'square-outline'}
                            size={22}
                            className={form.ramadanOn ? 'text-primary' : 'text-muted'}
                        />
                        <span className="min-w-0 flex-1">
                            <span className="block text-base font-bold text-text">🌙 مواعيد رمضان</span>
                            <span className="block text-[11px] text-muted">
                                بتتطبق لوحدها كل أيام رمضان (حسب التقويم الهجري — ممكن يفرق يوم عن الرؤية)، وبعدها نرجع
                                للمواعيد العادية.
                            </span>
                        </span>
                    </button>
                    {form.ramadanOn && (
                        <div className="mt-3 grid grid-cols-2 gap-3">
                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-text">بنفتح (بعد الفطار مثلاً)</span>
                                <input
                                    type="time"
                                    dir="ltr"
                                    className="az-input"
                                    value={form.ramadanOpens}
                                    onChange={(e) => setForm((f) => ({ ...f, ramadanOpens: e.target.value }))}
                                />
                                <span className="mt-1 block text-[11px] text-muted">{formatTime(form.ramadanOpens)}</span>
                            </label>
                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-text">بنقفل (قبل السحور مثلاً)</span>
                                <input
                                    type="time"
                                    dir="ltr"
                                    className="az-input"
                                    value={form.ramadanCloses}
                                    onChange={(e) => setForm((f) => ({ ...f, ramadanCloses: e.target.value }))}
                                />
                                <span className="mt-1 block text-[11px] text-muted">{formatTime(form.ramadanCloses)}</span>
                            </label>
                        </div>
                    )}
                </section>

                <Button title={saving ? 'بنحفظ...' : 'حفظ المواعيد'} onClick={() => save()} loading={saving} />
            </div>
        </main>
    );
}
