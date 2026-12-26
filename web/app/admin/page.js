'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import { useAuth } from '@/context/AuthContext';
import { useSSE } from '@/context/SSEContext';
import { useUI } from '@/context/UIContext';
import { useApiResource } from '@/hooks/useApiResource';
import api from '@/lib/api';
import { egp } from '@/lib/utils';
import NotificationsToggle from '@/components/NotificationsToggle';

const SECTIONS = [
    {
        title: 'إدارة العمليات',
        cards: [
            { title: 'طلب جديد', subtitle: 'سجّل طلب تليفون أو من المطعم وابعته للمطبخ', icon: 'add-circle-outline', href: '/admin/new-order' },
            { title: 'إدارة الطلبات', subtitle: 'متابعة وتحديث حالة طلبات العملاء', icon: 'list', href: '/admin/orders', badge: 'pendingOrders' },
            { title: 'شكاوي واقتراحات', subtitle: 'متابعة آراء واقتراحات العملاء', icon: 'chatbubbles-outline', href: '/admin/suggestions' },
            { title: 'طلبات الـ VIP', subtitle: 'مراجعة وقبول طلبات العضوية المميزة', icon: 'star-outline', href: '/admin/vip-requests', badge: 'pendingVipRequests' },
            { title: 'أنشط العملاء', subtitle: 'عرض وترتيب العملاء حسب عدد الطلبات', icon: 'people-outline', href: '/admin/active-users' },
            { title: 'إدارة العملاء', subtitle: 'إيقاف وتفعيل حسابات المستخدمين', icon: 'people-circle-outline', href: '/admin/users' },
            { title: 'إحصائيات الأيام', subtitle: 'متابعة أداء الطلبات اليومي', icon: 'bar-chart-outline', href: '/admin/stats' },
            { title: 'تقرير اليوم', subtitle: 'الإيراد والأصناف والمناطق — وتطبعه آخر اليوم', icon: 'receipt-outline', href: '/admin/reports' },
        ],
    },
    {
        title: 'إدارة المحتوى',
        cards: [
            { title: 'إدارة القائمة', subtitle: 'إضافة، تعديل وحذف عناصر القائمة', icon: 'restaurant', href: '/admin/menu' },
            { title: 'إدارة الأقسام', subtitle: 'إدارة أقسام الأطعمة والمشروبات', icon: 'folder-open-outline', href: '/admin/categories' },
            { title: 'الإضافات والأسعار', subtitle: 'إضافات البيتزا والفطير وسعرها لكل حجم', icon: 'pizza', href: '/admin/toppings' },
            { title: 'إدارة القصص', subtitle: 'إضافة وحذف وتعديل القصص', icon: 'images-outline', href: '/admin/stories' },
        ],
    },
    {
        title: 'الإعدادات والخصومات',
        cards: [
            { title: 'إدارة الكوبونات', subtitle: 'إدارة أكواد الخصم والعروض', icon: 'ticket-outline', href: '/admin/coupons' },
            { title: 'ثيم الموقع', subtitle: 'اختار ألوان الموقع اللي العملاء بيشوفوها', icon: 'color-palette-outline', href: '/admin/theme' },
            { title: 'مواعيد العمل', subtitle: 'مواعيد الفتح والقفل وإيقاف الطلبات', icon: 'time-outline', href: '/admin/store-hours' },
            { title: 'الطابعات', subtitle: 'طابعات المطبخ والكاشير ونوع الورق', icon: 'print-outline', href: '/admin/printers' },
            { title: 'مناطق التوصيل', subtitle: 'المناطق وسعر التوصيل ووقته', icon: 'map-outline', href: '/admin/delivery-zones' },
        ],
    },
];

export default function AdminDashboardPage() {
    const { token, logout } = useAuth();
    const sse = useSSE();
    const { alert, confirm, toast } = useUI();

    const [showBroadcast, setShowBroadcast] = useState(false);
    const [broadcastTitle, setBroadcastTitle] = useState('');
    const [broadcastBody, setBroadcastBody] = useState('');
    const [broadcastLoading, setBroadcastLoading] = useState(false);

    const fetchStats = useCallback(() => api.getAdminStats(token), [token]);
    const {
        data: stats,
        loading,
        refreshing,
        error: statsError,
        reload: loadStats,
    } = useApiResource(fetchStats, { enabled: Boolean(token) });

    // Keep the counters live as orders arrive.
    useEffect(() => {
        if (!sse) return;
        const unsubNew = sse.on('new_order', loadStats);
        const unsubUpdated = sse.on('order_updated', loadStats);
        const unsubResync = sse.on('resync', loadStats);
        // The pending-VIP counter too.
        const unsubVipRequest = sse.on('vip_request', loadStats);
        const unsubVipUpdated = sse.on('vip_updated', loadStats);
        return () => {
            unsubNew();
            unsubUpdated();
            unsubResync();
            unsubVipRequest();
            unsubVipUpdated();
        };
    }, [sse, loadStats]);

    const handleBroadcast = async () => {
        if (!broadcastTitle.trim() || !broadcastBody.trim()) {
            alert('تنبيه', 'اكتب العنوان والمحتوى');
            return;
        }
        setBroadcastLoading(true);
        try {
            const result = await api.broadcastNotification(
                broadcastTitle.trim(),
                broadcastBody.trim(),
                token
            );
            setShowBroadcast(false);
            setBroadcastTitle('');
            setBroadcastBody('');
            toast(`الإشعار اتبعت لـ ${result.sent} مستخدم`, 'success');
        } catch (error) {
            alert('خطأ', error.message);
        } finally {
            setBroadcastLoading(false);
        }
    };

    const handleLogout = async () => {
        const ok = await confirm('تسجيل الخروج', 'متأكد إنك عايز تخرج؟', {
            confirmText: 'خروج',
            destructive: true,
        });
        if (ok) logout();
    };

    return (
        <main className="flex flex-1 flex-col">
            <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border/60 bg-background/95 px-5 py-4 backdrop-blur">
                <span className="w-10" />
                <h1 className="text-xl font-bold text-text">لوحة الإدارة</h1>
                <div className="flex items-center gap-1">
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
                    <button
                        type="button"
                        onClick={handleLogout}
                        aria-label="تسجيل الخروج"
                        className="grid size-10 place-items-center rounded-full text-error transition hover:bg-error/10"
                    >
                        <Icon name="log-out-outline" size={24} />
                    </button>
                </div>
            </header>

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
                <div className="mb-6 grid grid-cols-2 gap-3">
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
                <NotificationsToggle audience="admin" className="mb-6 rounded-2xl border border-border bg-surface px-4" />

                {SECTIONS.map((section) => (
                    <section key={section.title} className="mb-6">
                        <h2 className="mb-3 text-base font-bold text-text">{section.title}</h2>
                        <div className="flex flex-col gap-3">
                            {section.cards.map((card) => (
                                <Link
                                    key={card.href}
                                    href={card.href}
                                    className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-4 transition hover:border-primary/50"
                                >
                                    <span className="relative grid size-12 shrink-0 place-items-center rounded-xl bg-background-light">
                                        <Icon name={card.icon} size={28} className="text-primary" />
                                        {card.badge && stats?.[card.badge] > 0 && (
                                            <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-error px-1 text-[10px] font-bold text-white">
                                                {stats[card.badge] > 99 ? '99+' : stats[card.badge]}
                                            </span>
                                        )}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-sm font-bold text-text">{card.title}</span>
                                        <span className="block text-[11px] text-muted">{card.subtitle}</span>
                                    </span>
                                    <Icon name="chevron-back" size={24} className="text-muted" />
                                </Link>
                            ))}
                        </div>
                    </section>
                ))}

                <section className="mb-6">
                    <h2 className="mb-3 text-base font-bold text-text">التسويق</h2>
                    <button
                        type="button"
                        onClick={() => setShowBroadcast(true)}
                        className="flex w-full items-center gap-4 rounded-2xl border border-primary/30 bg-surface p-4 text-start transition hover:border-primary"
                    >
                        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/15">
                            <Icon name="megaphone-outline" size={28} className="text-primary" />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-text">إشعار جماعي</span>
                            <span className="block text-[11px] text-muted">
                                ابعت إشعار لكل المستخدمين
                            </span>
                        </span>
                        <Icon name="chevron-back" size={24} className="text-muted" />
                    </button>
                </section>

                <Link
                    href="/"
                    className="mb-4 flex items-center justify-center gap-2 rounded-2xl border border-border py-3.5 text-sm font-semibold text-muted transition hover:text-text"
                >
                    <Icon name="home-outline" size={18} />
                    عرض المتجر
                </Link>
            </div>

            <Modal open={showBroadcast} onClose={() => setShowBroadcast(false)} title="ابعت إشعار للكل">
                <input
                    className="az-input mb-3"
                    placeholder="عنوان الإشعار"
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                />
                <textarea
                    className="az-input mb-4 min-h-20 resize-y"
                    placeholder="محتوى الإشعار"
                    value={broadcastBody}
                    onChange={(e) => setBroadcastBody(e.target.value)}
                />
                <Button
                    title={broadcastLoading ? 'بنبعت...' : 'ابعت للكل'}
                    onClick={handleBroadcast}
                    loading={broadcastLoading}
                    icon={<Icon name="send-outline" size={18} />}
                />
                <button
                    type="button"
                    onClick={() => setShowBroadcast(false)}
                    className="mt-2 w-full py-3 text-sm text-muted transition hover:text-text"
                >
                    إلغاء
                </button>
            </Modal>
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
