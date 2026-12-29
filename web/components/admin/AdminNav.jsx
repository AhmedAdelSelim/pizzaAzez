'use client';

import Link from 'next/link';
import Icon from '@/components/Icon';
import { useAuth } from '@/context/AuthContext';
import { useUI } from '@/context/UIContext';
import { cx } from '@/lib/utils';

const HOME = '/admin';

/** `badge` names the counter in the admin stats shown next to the entry. */
const SECTIONS = [
    {
        items: [{ title: 'لوحة الإدارة', icon: 'home-outline', href: HOME }],
    },
    {
        title: 'إدارة العمليات',
        items: [
            { title: 'طلب جديد', icon: 'add-circle-outline', href: '/admin/new-order' },
            { title: 'إدارة الطلبات', icon: 'list', href: '/admin/orders', badge: 'pendingOrders' },
            { title: 'شكاوي واقتراحات', icon: 'chatbubbles-outline', href: '/admin/suggestions' },
            { title: 'طلبات الـ VIP', icon: 'star-outline', href: '/admin/vip-requests', badge: 'pendingVipRequests' },
            { title: 'أنشط العملاء', icon: 'people-outline', href: '/admin/active-users' },
            { title: 'إدارة العملاء', icon: 'people-circle-outline', href: '/admin/users' },
            { title: 'إحصائيات الأيام', icon: 'bar-chart-outline', href: '/admin/stats' },
            { title: 'تقرير اليوم', icon: 'receipt-outline', href: '/admin/reports' },
        ],
    },
    {
        title: 'إدارة المحتوى',
        items: [
            { title: 'إدارة القائمة', icon: 'restaurant', href: '/admin/menu' },
            { title: 'إدارة الأقسام', icon: 'folder-open-outline', href: '/admin/categories' },
            { title: 'الإضافات والأسعار', icon: 'pizza', href: '/admin/toppings' },
            { title: 'إدارة القصص', icon: 'images-outline', href: '/admin/stories' },
        ],
    },
    {
        title: 'الإعدادات والخصومات',
        items: [
            { title: 'إدارة الكوبونات', icon: 'ticket-outline', href: '/admin/coupons' },
            { title: 'ثيم الموقع', icon: 'color-palette-outline', href: '/admin/theme' },
            { title: 'مواعيد العمل', icon: 'time-outline', href: '/admin/store-hours' },
            { title: 'الطابعات', icon: 'print-outline', href: '/admin/printers' },
            { title: 'مناطق التوصيل', icon: 'map-outline', href: '/admin/delivery-zones' },
        ],
    },
    {
        title: 'التسويق',
        items: [{ title: 'إشعار جماعي', icon: 'megaphone-outline', href: '/admin/broadcast' }],
    },
];

/** Sub-screens (a menu item's form, say) keep their parent entry lit. */
const isActive = (pathname, href) =>
    pathname === href || (href !== HOME && pathname.startsWith(`${href}/`));

/** The admin menu itself. `onClose` is passed only by the phone drawer. */
export default function AdminNav({ pathname, stats, onClose }) {
    const { logout } = useAuth();
    const { confirm } = useUI();

    const handleLogout = async () => {
        const ok = await confirm('تسجيل الخروج', 'متأكد إنك عايز تخرج؟', {
            confirmText: 'خروج',
            destructive: true,
        });
        if (ok) logout();
    };

    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <span className="text-lg font-extrabold text-text">بيتزا عزيز</span>
                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="إغلاق القائمة"
                        className="grid size-10 place-items-center rounded-full text-muted transition hover:text-text"
                    >
                        <Icon name="close" size={24} />
                    </button>
                )}
            </div>

            <nav aria-label="قائمة الإدارة" className="flex-1 overflow-y-auto overscroll-contain px-3 py-3">
                {SECTIONS.map((section) => (
                    <div key={section.title || HOME} className="mb-4">
                        {section.title && (
                            <p className="mb-1 px-3 text-xs font-bold text-muted">{section.title}</p>
                        )}
                        {section.items.map((item) => {
                            const active = isActive(pathname, item.href);
                            const count = item.badge ? stats?.[item.badge] : 0;
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={onClose}
                                    aria-current={active ? 'page' : undefined}
                                    className={cx(
                                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition',
                                        active
                                            ? 'bg-primary/15 font-bold text-primary'
                                            : 'font-semibold text-text hover:bg-surface-light'
                                    )}
                                >
                                    <Icon name={item.icon} size={20} />
                                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                                    {count > 0 && (
                                        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-error px-1 text-[10px] font-bold text-white">
                                            {count > 99 ? '99+' : count}
                                        </span>
                                    )}
                                </Link>
                            );
                        })}
                    </div>
                ))}
            </nav>

            <div className="safe-bottom border-t border-border">
                <div className="p-3">
                    <Link
                        href="/"
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-text transition hover:bg-surface-light"
                    >
                        <Icon name="storefront-outline" size={20} />
                        عرض المتجر
                    </Link>
                    <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-error transition hover:bg-error/10"
                    >
                        <Icon name="log-out-outline" size={20} />
                        تسجيل الخروج
                    </button>
                </div>
            </div>
        </div>
    );
}
