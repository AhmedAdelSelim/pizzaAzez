'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import Icon from '@/components/Icon';
import LoadError from '@/components/LoadError';
import PageHeader from '@/components/PageHeader';
import PageLoading from '@/components/PageLoading';
import { useAuth } from '@/context/AuthContext';
import { useUI } from '@/context/UIContext';
import { useApiResource } from '@/hooks/useApiResource';
import api from '@/lib/api';
import { PAPER_LABELS } from '@/lib/printers';
import { printReport } from '@/lib/printReport';
import { cx, egp } from '@/lib/utils';

/** Calendar date N days before today in Cairo, as YYYY-MM-DD. */
function cairoDay(offset = 0) {
    const d = new Date(Date.now() - offset * 86400000 - 5 * 3600000); // business day starts 5 am
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d);
}

/**
 * End-of-day report: what came in, from where, and what sold, for one
 * business day (5 am to 5 am Cairo time). Printable on the shop's printers.
 */
export default function AdminReportsPage() {
    const { token } = useAuth();
    const { toast } = useUI();
    const [date, setDate] = useState(() => cairoDay(0));

    const fetchReport = useCallback(() => api.getAdminDayReport(date, token), [date, token]);
    const { data: report, loading, error, reload } = useApiResource(fetchReport, { enabled: Boolean(token) });
    const fetchPrinters = useCallback(() => api.getAdminPrinters(token), [token]);
    const { data: printerData } = useApiResource(fetchPrinters, { enabled: Boolean(token) });
    const printers = printerData?.printers || [];

    const print = (printer) =>
        printReport(report, printer).catch(() => toast('الطباعة منفعتش — جرّب تاني', 'error'));

    const quick = [
        ['النهارده', cairoDay(0)],
        ['امبارح', cairoDay(1)],
    ];

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader title="تقرير اليوم" backHref="/admin" />
            <div className="flex flex-col gap-4 p-4 pb-28">
                {/* Day picker */}
                <div className="flex flex-wrap items-center gap-2">
                    {quick.map(([label, value]) => (
                        <button
                            key={label}
                            type="button"
                            aria-pressed={date === value}
                            onClick={() => setDate(value)}
                            className={cx(
                                'rounded-xl border px-4 py-2 text-sm font-bold transition',
                                date === value ? 'border-primary bg-primary text-white' : 'border-border text-text hover:border-primary'
                            )}
                        >
                            {label}
                        </button>
                    ))}
                    <input
                        type="date"
                        dir="ltr"
                        aria-label="اختار يوم"
                        value={date}
                        max={cairoDay(0)}
                        onChange={(e) => e.target.value && setDate(e.target.value)}
                        className="az-input !w-auto !py-2"
                    />
                </div>
                <p className="-mt-2 text-[11px] text-muted">
                    اليوم بيتحسب من ٥ الصبح لـ ٥ الصبح اللي بعده، عشان طلبات بعد نص الليل تتحسب على نفس الليلة.
                </p>

                {loading ? (
                    <PageLoading />
                ) : error ? (
                    <LoadError message={error} onRetry={reload} />
                ) : report ? (
                    <>
                        {/* Headline */}
                        <section className="rounded-2xl border border-primary/30 bg-primary/10 p-5 text-center">
                            <p className="text-xs font-semibold text-muted">الإيراد (الطلبات اللي اتوصّلت)</p>
                            <p className="mt-1 text-3xl font-extrabold text-primary" data-testid="report-revenue">
                                {egp(report.revenue)}
                            </p>
                            <p className="mt-1 text-[11px] text-muted">
                                {report.orders.delivered} طلب · متوسط الطلب {egp(report.averageOrder)}
                            </p>
                        </section>

                        <div className="grid grid-cols-3 gap-2">
                            <Stat label="اتوصّلت" value={report.orders.delivered} tone="text-success" />
                            <Stat label="اتلغت" value={report.orders.cancelled} tone="text-error" />
                            <Stat label="لسه شغالة" value={report.orders.open} tone="text-star" />
                        </div>

                        <Card title="الفلوس">
                            <Row label="الأكل" value={egp(report.food)} />
                            <Row label="التوصيل" value={egp(report.deliveryFees)} />
                            <Row label="الخصومات" value={egp(report.discounts)} />
                            <Row label="الإجمالي" value={egp(report.revenue)} strong />
                        </Card>

                        <Card title="الطلبات جت منين">
                            <Row
                                label="من العملاء (الموقع)"
                                value={`${report.bySource.customer.orders} · ${egp(report.bySource.customer.revenue)}`}
                            />
                            <Row
                                label="من الإدارة (تليفون / المحل)"
                                value={`${report.bySource.admin.orders} · ${egp(report.bySource.admin.revenue)}`}
                            />
                        </Card>

                        {report.byZone.length > 0 && (
                            <Card title="المناطق">
                                {report.byZone.map((z) => (
                                    <Row key={z.name} label={z.name} value={`${z.orders} · ${egp(z.revenue)}`} />
                                ))}
                            </Card>
                        )}

                        {report.items.length > 0 && (
                            <Card title="الأصناف اللي اتباعت">
                                {report.items.map((i, n) => (
                                    <Row
                                        key={i.name}
                                        label={`${n < 3 ? ['🥇', '🥈', '🥉'][n] + ' ' : ''}${i.name}`}
                                        value={`${i.quantity}× · ${egp(i.revenue)}`}
                                    />
                                ))}
                            </Card>
                        )}

                        {report.orders.total === 0 && (
                            <p className="py-6 text-center text-sm text-muted">مفيش طلبات في اليوم ده.</p>
                        )}

                        {/* Print */}
                        <Card title="اطبع التقرير">
                            {printers.length === 0 ? (
                                <p className="text-sm text-muted">
                                    لسه مفيش طابعات متظبطة.{' '}
                                    <Link href="/admin/printers" className="font-bold text-primary underline">
                                        ظبط الطابعات
                                    </Link>
                                </p>
                            ) : (
                                <div className="flex flex-wrap gap-2">
                                    {printers.map((p) => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => print(p)}
                                            className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-bold text-text transition hover:border-primary hover:text-primary"
                                        >
                                            <Icon name="print-outline" size={16} />
                                            {p.name}
                                            <span className="text-[10px] font-normal text-muted">{PAPER_LABELS[p.paper]}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </Card>
                    </>
                ) : null}
            </div>
        </main>
    );
}

function Stat({ label, value, tone }) {
    return (
        <div className="rounded-2xl border border-border bg-surface p-3 text-center">
            <p className={cx('text-2xl font-extrabold', tone)}>{value}</p>
            <p className="text-[11px] text-muted">{label}</p>
        </div>
    );
}

function Card({ title, children }) {
    return (
        <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-2 text-sm font-bold text-text">{title}</h2>
            <div className="flex flex-col divide-y divide-border">{children}</div>
        </section>
    );
}

function Row({ label, value, strong }) {
    return (
        <div className={cx('flex items-center justify-between gap-3 py-2 text-sm', strong ? 'font-extrabold text-text' : 'text-text-secondary')}>
            <span className="min-w-0">{label}</span>
            <span className="shrink-0 font-semibold text-text" dir="ltr">
                {value}
            </span>
        </div>
    );
}
