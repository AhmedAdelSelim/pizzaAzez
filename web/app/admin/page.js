'use client';

import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import NotificationsToggle from '@/components/NotificationsToggle';
import PageHeader from '@/components/PageHeader';
import { useAdmin } from '@/context/AdminContext';
import { egp } from '@/lib/utils';

/** AdminShell mounts its provider for admins only; everyone else is redirected. */
export default function AdminDashboardPage() {
    return useAdmin() ? <Dashboard /> : null;
}

function Dashboard() {
    const { stats, loading, refreshing, error: statsError, reload: loadStats } = useAdmin();

    // AdminShell keeps the figures between screens: coming back here shows
    // them at once and refreshes them behind.
    const [cameBack] = useState(Boolean(stats));
    useEffect(() => {
        if (cameBack) loadStats();
    }, [cameBack, loadStats]);

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader
                title="لوحة الإدارة"
                back={false}
                action={
                    <button
                        type="button"
                        onClick={loadStats}
                        disabled={loading || refreshing}
                        aria-label="تحديث"
                        className="grid size-10 place-items-center rounded-full text-muted transition hover:bg-surface hover:text-text"
                    >
                        <Icon
                            name="refresh-outline"
                            size={20}
                            className={loading || refreshing ? 'animate-spin' : undefined}
                        />
                    </button>
                }
            />

            <div className="p-5">
                {statsError && (
                    <div
                        data-testid="load-error"
                        className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-error/40 bg-error/10 px-4 py-3 text-sm text-error"
                    >
                        <span>مقدرناش نحمّل الإحصائيات</span>
                        <button type="button" onClick={loadStats} className="font-bold underline">
                            جرّب تاني
                        </button>
                    </div>
                )}
                <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <StatCard
                        title="إجمالي المبيعات"
                        value={stats && egp(stats.totalRevenue || 0)}
                        icon="cash-outline"
                        color="#4CAF50"
                        loading={loading}
                    />
                    <StatCard
                        title="إجمالي الطلبات"
                        value={stats && (stats.totalOrders || 0)}
                        icon="cart-outline"
                        color="#2196F3"
                        loading={loading}
                    />
                    <StatCard
                        title="طلبات شغالين عليها"
                        value={stats && (stats.pendingOrders || 0)}
                        icon="time-outline"
                        color="#FF9800"
                        loading={loading}
                    />
                    <StatCard
                        title="إجمالي العملاء"
                        value={stats && (stats.totalUsers || 0)}
                        icon="people-outline"
                        color="#9C27B0"
                        loading={loading}
                    />
                </div>

                {/* A switch, so this device can be turned on and back off. */}
                <NotificationsToggle audience="admin" className="rounded-2xl border border-border bg-surface px-4" />
            </div>
        </main>
    );
}

function StatCard({ title, value, icon, color, loading }) {
    return (
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4">
            <span
                className="grid size-11 shrink-0 place-items-center rounded-xl"
                style={{ background: `${color}1A` }}
            >
                <Icon name={icon} size={24} color={color} />
            </span>
            <div className="min-w-0">
                <p className="truncate text-lg font-extrabold text-text">
                    {/* No figure until a real one arrives: a 0 here would read as a fact. */}
                    {value == null ? (
                        loading ? (
                            <span
                                data-testid="stat-skeleton"
                                aria-label="بنحمّل"
                                className="az-skeleton my-1 block h-5 w-16 rounded-md"
                            />
                        ) : (
                            <span>—</span>
                        )
                    ) : (
                        value
                    )}
                </p>
                <p className="truncate text-[11px] text-muted">{title}</p>
            </div>
        </div>
    );
}
