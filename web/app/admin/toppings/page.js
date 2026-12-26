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
import api from '@/lib/api';
import { setToppings, TOPPING_SIZES } from '@/lib/toppings';
import { cx } from '@/lib/utils';

const GROUPS = {
    savory: { label: 'حادق', hint: 'بتظهر على البيتزا والفطير الحادق' },
    sweet: { label: 'حلو', hint: 'بتظهر على الفطير الحلو' },
};

const newTopping = () => ({ id: `new${Date.now().toString(36)}`, label: '', price: 10, emoji: '✨', available: true });

/**
 * The toppings customers can add, and what they cost. Saved on the server,
 * which charges from this same list, so a price changes in one place.
 */
export default function AdminToppingsPage() {
    const { token } = useAuth();
    const { alert, confirm, toast } = useUI();

    const fetchToppings = useCallback(() => api.getToppings(), []);
    const { data, loading, error, reload, setData } = useApiResource(fetchToppings, { enabled: Boolean(token) });

    const [list, setList] = useState(null);
    const [seededFrom, setSeededFrom] = useState(null);
    const [group, setGroup] = useState('savory');
    const [saving, setSaving] = useState(false);
    if (data && seededFrom !== data) {
        setSeededFrom(data);
        setList(data.toppings);
    }

    const dirty = data && list && JSON.stringify(list) !== JSON.stringify(data.toppings);
    const items = list?.[group] || [];
    const update = (id, patch) =>
        setList((l) => ({ ...l, [group]: l[group].map((t) => (t.id === id ? { ...t, ...patch } : t)) }));

    const setSizePrice = (t, size, value) => {
        const prices = { ...(t.prices || {}) };
        if (value === '') delete prices[size];
        else prices[size] = value;
        update(t.id, { prices: Object.keys(prices).length ? prices : undefined });
    };

    const save = async () => {
        setSaving(true);
        try {
            const result = await api.setAdminToppings(list, token);
            setData(result);
            setToppings(result.toppings);
            toast('الإضافات اتحفظت ✅ — الأسعار الجديدة شغالة على الطلبات من دلوقتي', 'success');
        } catch (e) {
            alert('خطأ', e.message);
        } finally {
            setSaving(false);
        }
    };

    const remove = async (t) => {
        const ok = await confirm(
            'تمسح الإضافة؟',
            `"${t.label || 'الإضافة'}" هتختفي من المنيو. لو عايز توقفها شوية بس، شيل علامة "ظاهرة للعملاء" بدل ما تمسحها.`,
            { confirmText: 'امسح', destructive: true }
        );
        if (ok) setList((l) => ({ ...l, [group]: l[group].filter((x) => x.id !== t.id) }));
    };

    if (loading || error || !list) {
        return (
            <main className="flex flex-1 flex-col">
                <PageHeader title="الإضافات والأسعار" backHref="/admin" />
                {error ? <LoadError message={error} onRetry={reload} /> : <PageLoading />}
            </main>
        );
    }

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader title="الإضافات والأسعار" backHref="/admin" />
            <div className="flex flex-col gap-4 p-4 pb-28">
                <div className="flex gap-2" role="tablist">
                    {Object.entries(GROUPS).map(([key, g]) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={group === key}
                            onClick={() => setGroup(key)}
                            className={cx(
                                'flex-1 rounded-xl border py-2.5 text-sm font-bold transition',
                                group === key ? 'border-primary bg-primary text-white' : 'border-border text-muted'
                            )}
                        >
                            {g.label} ({list[key].length})
                        </button>
                    ))}
                </div>
                <p className="rounded-2xl border border-border bg-surface p-4 text-[12px] leading-6 text-muted">
                    {GROUPS[group].hint}. السعر واحد لكل الأحجام، إلا لو كتبت سعر مختلف لحجم معيّن (S / M / L / XL).
                    الإضافة اللي مش ظاهرة بتختفي من عند العملاء بس بتفضل محفوظة هنا.
                </p>

                {items.map((t, i) => (
                    <section
                        key={t.id}
                        data-testid="topping-card"
                        className={cx(
                            'rounded-2xl border bg-surface p-4',
                            t.available === false ? 'border-dashed border-border opacity-70' : 'border-border'
                        )}
                    >
                        <div className="mb-3 flex items-center gap-2">
                            <input
                                className="az-input !w-14 shrink-0 !px-1 !py-2 text-center text-lg"
                                value={t.emoji || ''}
                                maxLength={8}
                                aria-label={`رمز الإضافة ${i + 1}`}
                                onChange={(e) => update(t.id, { emoji: e.target.value })}
                            />
                            <input
                                className="az-input flex-1 !py-2 font-bold"
                                value={t.label}
                                maxLength={30}
                                aria-label={`اسم الإضافة ${i + 1}`}
                                placeholder="مثلاً: تونة"
                                onChange={(e) => update(t.id, { label: e.target.value })}
                            />
                            <button
                                type="button"
                                onClick={() => remove(t)}
                                aria-label={`امسح ${t.label}`}
                                className="rounded-xl p-2 text-error transition hover:bg-error/10"
                            >
                                <Icon name="trash-outline" size={20} />
                            </button>
                        </div>

                        <label className="mb-3 flex items-center gap-2 text-sm text-text">
                            <span className="w-16 shrink-0 text-xs font-semibold text-muted">السعر</span>
                            <input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                className="az-input !w-28 !py-2"
                                value={t.price}
                                aria-label={`سعر ${t.label || `الإضافة ${i + 1}`}`}
                                onChange={(e) => update(t.id, { price: e.target.value })}
                            />
                            <span className="text-xs text-muted">ج.م</span>
                        </label>

                        <div className="mb-2">
                            <p className="mb-1.5 text-xs font-semibold text-muted">سعر مختلف لحجم معيّن (اختياري)</p>
                            <div className="grid grid-cols-4 gap-2">
                                {TOPPING_SIZES.map((size) => (
                                    <label key={size} className="flex flex-col items-center gap-1">
                                        <span className="text-[11px] font-bold text-text" dir="ltr">
                                            {size}
                                        </span>
                                        <input
                                            type="number"
                                            inputMode="decimal"
                                            min="0"
                                            className="az-input !px-1 !py-1.5 text-center text-sm"
                                            placeholder={String(t.price ?? '')}
                                            value={t.prices?.[size] ?? ''}
                                            aria-label={`سعر ${t.label || `الإضافة ${i + 1}`} لحجم ${size}`}
                                            onChange={(e) => setSizePrice(t, size, e.target.value)}
                                        />
                                    </label>
                                ))}
                            </div>
                        </div>

                        <button
                            type="button"
                            aria-pressed={t.available !== false}
                            onClick={() => update(t.id, { available: t.available === false })}
                            className="mt-1 flex w-full items-center gap-2 py-2 text-start text-sm text-text"
                        >
                            <Icon
                                name={t.available !== false ? 'checkbox' : 'square-outline'}
                                size={20}
                                className={t.available !== false ? 'text-primary' : 'text-muted'}
                            />
                            ظاهرة للعملاء
                        </button>
                    </section>
                ))}

                <button
                    type="button"
                    onClick={() => setList((l) => ({ ...l, [group]: [...l[group], newTopping()] }))}
                    className="flex items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-primary/60 py-3.5 text-sm font-bold text-primary transition hover:bg-primary/10"
                >
                    <Icon name="add" size={20} />
                    ضيف إضافة {GROUPS[group].label}
                </button>

                <Button
                    title={saving ? 'بنحفظ...' : dirty ? 'حفظ الإضافات' : 'محفوظ ✓'}
                    onClick={save}
                    loading={saving}
                    disabled={!dirty}
                />
            </div>
        </main>
    );
}
