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
import { MAX_PRINTERS, newPrinter, PAPER_LABELS, TICKET_LABELS } from '@/lib/printers';
import { printTestPage } from '@/lib/printReceipt';
import { cx } from '@/lib/utils';

/**
 * The restaurant's printers. Saved on the server so every admin device asks
 * about the same ones when an order is accepted.
 */
export default function AdminPrintersPage() {
    const { token } = useAuth();
    const { alert, confirm, toast } = useUI();

    const fetchPrinters = useCallback(() => api.getAdminPrinters(token), [token]);
    const { data, loading, error, reload, setData } = useApiResource(fetchPrinters, { enabled: Boolean(token) });

    const [list, setList] = useState(null);
    const [seededFrom, setSeededFrom] = useState(null);
    const [saving, setSaving] = useState(false);
    if (data && seededFrom !== data) {
        setSeededFrom(data);
        setList(data.printers || []);
    }

    const dirty = data && list && JSON.stringify(list) !== JSON.stringify(data.printers || []);
    const update = (id, patch) => setList((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p)));

    const save = async () => {
        setSaving(true);
        try {
            const result = await api.setAdminPrinters(list, token);
            setData(result);
            toast('الطابعات اتحفظت ✅', 'success');
        } catch (e) {
            alert('خطأ', e.message);
        } finally {
            setSaving(false);
        }
    };

    const remove = async (p) => {
        if (await confirm('تشيل الطابعة؟', `"${p.name}" مش هتظهر تاني لما تقبل طلب.`)) {
            setList((l) => l.filter((x) => x.id !== p.id));
        }
    };

    const test = (p) =>
        printTestPage(p).catch(() => toast('مقدرناش نفتح شاشة الطباعة — جرّب تاني', 'error'));

    if (loading || error || !list) {
        return (
            <main className="flex flex-1 flex-col">
                <PageHeader title="الطابعات" backHref="/admin" />
                {error ? <LoadError message={error} onRetry={reload} /> : <PageLoading />}
            </main>
        );
    }

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader title="الطابعات" backHref="/admin" />
            <div className="flex flex-col gap-4 p-4 pb-28">
                <p className="rounded-2xl border border-border bg-surface p-4 text-[12px] leading-6 text-muted">
                    ضيف طابعات المطعم هنا (المطبخ، الكاشير...). كل ما تقبل طلب هنسألك تطبعه ولا لأ، وعلى أنهي طابعة.
                    شاشة الطباعة بتاعة الجهاز هي اللي بتختار الطابعة نفسها — اسم الطابعة هيبقى مكتوب فوق، فاختار
                    نفس الطابعة من القايمة. الجهاز بيفتكر آخر اختيار.
                </p>

                {list.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-border p-6 text-center">
                        <p className="text-3xl" aria-hidden>
                            🖨️
                        </p>
                        <p className="mt-2 text-sm font-bold text-text">لسه مفيش طابعات</p>
                        <p className="mt-1 text-[12px] text-muted">لازم تضيف طابعة واحدة على الأقل عشان تطبع الطلبات.</p>
                    </div>
                )}

                {list.map((p, i) => (
                    <section
                        key={p.id}
                        className="rounded-2xl border border-border bg-surface p-4"
                        data-testid="printer-card"
                    >
                        <div className="mb-3 flex items-center gap-2">
                            <Icon name="print-outline" size={20} className="text-primary" />
                            <input
                                className="az-input flex-1 !py-2 font-bold"
                                value={p.name}
                                maxLength={30}
                                aria-label={`اسم الطابعة ${i + 1}`}
                                placeholder="مثلاً: المطبخ"
                                onChange={(e) => update(p.id, { name: e.target.value })}
                            />
                            <button
                                type="button"
                                onClick={() => remove(p)}
                                aria-label={`شيل ${p.name}`}
                                className="rounded-xl p-2 text-error transition hover:bg-error/10"
                            >
                                <Icon name="trash-outline" size={20} />
                            </button>
                        </div>

                        <Choice
                            label="الورق"
                            value={p.paper}
                            options={PAPER_LABELS}
                            onChange={(paper) => update(p.id, { paper })}
                        />
                        <Choice
                            label="بيطبع إيه"
                            value={p.ticket}
                            options={TICKET_LABELS}
                            onChange={(ticket) => update(p.id, { ticket })}
                        />
                        <Choice
                            label="عدد النسخ"
                            value={String(p.copies)}
                            options={{ 1: 'نسخة', 2: 'نسختين', 3: '3 نسخ' }}
                            onChange={(c) => update(p.id, { copies: Number(c) })}
                        />

                        <button
                            type="button"
                            aria-pressed={p.preselected}
                            onClick={() => update(p.id, { preselected: !p.preselected })}
                            className="mt-1 flex w-full items-center gap-2 py-2 text-start text-sm text-text"
                        >
                            <Icon
                                name={p.preselected ? 'checkbox' : 'square-outline'}
                                size={20}
                                className={p.preselected ? 'text-primary' : 'text-muted'}
                            />
                            متعلّم عليها من الأول لما نسألك تطبع
                        </button>

                        <button
                            type="button"
                            onClick={() => test(p)}
                            className="mt-2 flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-bold text-text transition hover:border-primary hover:text-primary"
                        >
                            <Icon name="print-outline" size={16} />
                            اطبع صفحة تجربة
                        </button>
                    </section>
                ))}

                {list.length < MAX_PRINTERS && (
                    <button
                        type="button"
                        onClick={() => setList((l) => [...l, newPrinter(l.length + 1)])}
                        className="flex items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-primary/60 py-3.5 text-sm font-bold text-primary transition hover:bg-primary/10"
                    >
                        <Icon name="add" size={20} />
                        ضيف طابعة
                    </button>
                )}

                <Button
                    title={saving ? 'بنحفظ...' : dirty ? 'حفظ الطابعات' : 'محفوظ ✓'}
                    onClick={save}
                    loading={saving}
                    disabled={!dirty}
                />
            </div>
        </main>
    );
}

function Choice({ label, value, options, onChange }) {
    return (
        <div className="mb-3">
            <p className="mb-1.5 text-xs font-semibold text-muted">{label}</p>
            <div className="flex flex-wrap gap-1.5">
                {Object.entries(options).map(([key, text]) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={value === key}
                        onClick={() => onChange(key)}
                        className={cx(
                            'rounded-lg border px-3 py-1.5 text-xs font-bold transition',
                            value === key
                                ? 'border-primary bg-primary text-white'
                                : 'border-border text-muted hover:text-text'
                        )}
                    >
                        {text}
                    </button>
                ))}
            </div>
        </div>
    );
}
