'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import Ltr from '@/components/Ltr';
import Modal from '@/components/Modal';
import PageHeader from '@/components/PageHeader';
import PageLoading from '@/components/PageLoading';
import LoadError from '@/components/LoadError';
import PizzaBuilder from '@/components/PizzaBuilder';
import SearchBar from '@/components/SearchBar';
import { useAuth } from '@/context/AuthContext';
import { useMenu } from '@/context/MenuContext';
import { useUI } from '@/context/UIContext';
import api from '@/lib/api';
import { usePrintPrompt } from '@/components/PrintPrompt';
import { FREE_DELIVERY_OVER, VIP_FREE_DELIVERY_OVER, isVipActive, servesFor } from '@/lib/restaurant';
import { builderFor, toppingById, toppingPrice, toppingsTotal, useToppings } from '@/lib/toppings';
import { cx, egp, englishDigits, itemEmoji, searchFilter } from '@/lib/utils';
import { checkPhone, normalizeEgyptPhone } from '@/lib/phone';

/**
 * The admin takes an order by phone or at the counter: pick items (sizes and
 * toppings included), enter the customer, send. The order starts as already
 * accepted, so it goes straight to the kitchen.
 */

const lineKey = (line) => `${line.id}|${line.selectedSize || ''}|${[...line.selectedExtras].sort().join(',')}`;

function startingPrice(item) {
    if (item.sizes?.length) return Math.min(...item.sizes.map((s) => Number(s.price) || 0));
    return Number(item.price) || 0;
}

export default function AdminNewOrderPage() {
    const router = useRouter();
    const [askToPrint, printPrompt] = usePrintPrompt();
    // Redraw when the toppings list (and its prices) arrives.
    useToppings();
    const { token } = useAuth();
    const { menuItems, categories, isLoading: menuLoading, error: menuError, fetchMenu } = useMenu();
    const { alert, toast, confirm } = useUI();

    const [categoryId, setCategoryId] = useState('all');
    const [query, setQuery] = useState('');
    const [lines, setLines] = useState([]);

    // Item being configured in the picker.
    const [picking, setPicking] = useState(null);
    const [pickSize, setPickSize] = useState(null);
    const [pickToppings, setPickToppings] = useState([]);
    const [pickQty, setPickQty] = useState(1);

    const [phone, setPhone] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [orderType, setOrderType] = useState('delivery');
    const [zones, setZones] = useState([]);
    const [zoneId, setZoneId] = useState('');
    const [address, setAddress] = useState('');
    const [notes, setNotes] = useState('');
    const [discount, setDiscount] = useState('');
    const [users, setUsers] = useState([]);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        api.getDeliveryZones().then((z) => Array.isArray(z) && setZones(z), () => {});
    }, []);

    useEffect(() => {
        if (!token) return;
        api.getAdminUsers(token).then((u) => Array.isArray(u) && setUsers(u), () => {});
    }, [token]);

    // A phone that belongs to an account: the order goes on that account.
    const knownCustomer = useMemo(
        () => {
            const wanted = normalizeEgyptPhone(phone);
            return wanted
                ? users.find((u) => normalizeEgyptPhone(u.phone) === wanted && u.role !== 'admin') || null
                : null;
        },
        [users, phone]
    );

    const [filledFor, setFilledFor] = useState(null);
    if (knownCustomer && filledFor !== knownCustomer.id) {
        setFilledFor(knownCustomer.id);
        if (!customerName) setCustomerName(knownCustomer.name || '');
        if (!address && knownCustomer.address) setAddress(knownCustomer.address);
    }

    const visibleItems = useMemo(() => {
        const list = (menuItems || []).filter((i) => i.is_available !== false);
        const inCategory = categoryId === 'all' ? list : list.filter((i) => String(i.category_id) === String(categoryId));
        return query.trim() ? searchFilter(inCategory, query, ['name']) : inCategory;
    }, [menuItems, categoryId, query]);

    const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
    const zone = zones.find((z) => String(z.id) === String(zoneId));
    // Same rules as the server: free from 1000, or from 100 for an active VIP.
    const customerIsVip = isVipActive(knownCustomer);
    const freeFrom = customerIsVip ? VIP_FREE_DELIVERY_OVER : FREE_DELIVERY_OVER;
    const deliveryFee =
        orderType === 'delivery' && zone && subtotal < freeFrom ? Number(zone.price) || 0 : 0;
    const discountValue = Math.min(Math.max(0, Number(discount) || 0), subtotal);
    const total = subtotal - discountValue + deliveryFee;
    const itemCount = lines.reduce((n, l) => n + l.quantity, 0);

    const addLine = (line) =>
        setLines((prev) => {
            const key = lineKey(line);
            const at = prev.findIndex((l) => lineKey(l) === key);
            if (at < 0) return [...prev, line];
            return prev.map((l, i) => (i === at ? { ...l, quantity: l.quantity + line.quantity } : l));
        });

    const openItem = (item) => {
        // Nothing to choose: one tap adds it.
        if (!item.sizes?.length && !builderFor(item)) {
            addLine({
                id: item.id,
                name: item.name,
                price: Number(item.price) || 0,
                quantity: 1,
                selectedSize: null,
                selectedExtras: [],
                toppings: [],
                category_id: item.category_id,
                image: item.image || null,
            });
            toast(`اتضاف ${item.name}`, 'success');
            return;
        }
        setPicking(item);
        setPickSize(item.sizes?.length === 1 ? item.sizes[0] : null);
        setPickToppings([]);
        setPickQty(1);
    };

    const pickBuilder = picking ? builderFor(picking) : null;
    const pickBase = picking ? (picking.sizes?.length ? pickSize?.price : picking.price) : null;
    const pickToppingSize = picking?.sizes?.length ? pickSize?.name || null : null;
    const pickUnit = pickBase == null ? null : Number(pickBase) + toppingsTotal(pickToppings, pickToppingSize);

    const confirmPick = () => {
        if (!picking || pickUnit == null) return;
        addLine({
            id: picking.id,
            name: picking.name,
            price: pickUnit,
            quantity: pickQty,
            selectedSize: pickSize?.name || null,
            selectedExtras: pickToppings.map((t) => toppingById(t)?.label).filter(Boolean),
            toppings: pickToppings,
            category_id: picking.category_id,
            image: picking.image || null,
        });
        setPicking(null);
    };

    const changeQty = (index, delta) =>
        setLines((prev) =>
            prev
                .map((l, i) => (i === index ? { ...l, quantity: l.quantity + delta } : l))
                .filter((l) => l.quantity > 0)
        );

    const submit = async () => {
        if (!lines.length) return alert('تنبيه', 'ضيف أصناف للطلب الأول');
        const phoneCheck = checkPhone(phone, { landline: true });
        if (!phoneCheck.ok) return alert('رقم التليفون', phoneCheck.message);
        if (orderType === 'delivery' && !zone) return alert('تنبيه', 'اختار منطقة التوصيل');
        if (orderType === 'delivery' && !address.trim()) return alert('تنبيه', 'اكتب عنوان التوصيل');

        const ok = await confirm('تأكيد الطلب', `هتبعت طلب بـ ${egp(total)} للمطبخ على طول؟`, {
            confirmText: 'ابعت للمطبخ',
        });
        if (!ok) return;

        setSubmitting(true);
        try {
            const order = await api.placeAdminOrder(
                {
                    items: lines,
                    phone: phoneCheck.value,
                    customerName: customerName.trim(),
                    orderType,
                    deliveryZoneId: orderType === 'delivery' ? zone.id : null,
                    address: orderType === 'delivery' ? address.trim() : '',
                    notes: notes.trim(),
                    discount: discountValue,
                },
                token
            );
            toast(`الطلب #${String(order.id).substring(0, 8)} اتبعت للمطبخ 🍕`, 'success');
            setSubmitting(false);
            // The order is saved; ask about printing, then go to the list.
            // Skipping is fine — the orders page can print it any time.
            await askToPrint(order, { title: 'الطلب اتبعت للمطبخ ✅ تطبعه؟' });
            router.push('/admin/orders');
        } catch (error) {
            alert('خطأ', error.message);
        } finally {
            setSubmitting(false);
        }
    };

    if (menuLoading && !menuItems?.length) {
        return (
            <main className="flex flex-1 flex-col">
                <PageHeader title="طلب جديد" backHref="/admin" />
                <PageLoading />
            </main>
        );
    }
    if (menuError && !menuItems?.length) {
        return (
            <main className="flex flex-1 flex-col">
                <PageHeader title="طلب جديد" backHref="/admin" />
                <LoadError message={menuError} onRetry={fetchMenu} />
            </main>
        );
    }

    return (
        <main className="flex flex-1 flex-col pb-28">
            {printPrompt}
            <PageHeader title="طلب جديد" backHref="/admin" />

            <div className="flex flex-col gap-6 p-5">
                {/* 1 — items */}
                <section>
                    <h2 className="mb-3 text-base font-bold text-text">١. الأصناف</h2>
                    <SearchBar placeholder="دوّر على صنف..." value={query} onChange={setQuery} />
                    <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
                        {[{ id: 'all', name: 'الكل' }, ...(categories || [])].map((c) => (
                            <button
                                key={c.id}
                                type="button"
                                onClick={() => setCategoryId(c.id)}
                                className={cx(
                                    'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
                                    String(categoryId) === String(c.id)
                                        ? 'border-primary bg-primary text-white'
                                        : 'border-border bg-surface text-muted hover:border-primary/50'
                                )}
                            >
                                {c.name}
                            </button>
                        ))}
                    </div>
                    <div className="mt-3 grid max-h-96 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3" data-testid="admin-order-menu">
                        {visibleItems.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => openItem(item)}
                                className="flex items-center gap-2 rounded-xl border border-border bg-surface p-2.5 text-start transition hover:border-primary/50"
                            >
                                <span className="text-xl">{itemEmoji(item)}</span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-xs font-bold text-text">{item.name}</span>
                                    <span className="block text-[10px] text-muted">
                                        {item.sizes?.length ? 'من ' : ''}
                                        {egp(startingPrice(item))}
                                    </span>
                                </span>
                                <Icon name="add-circle-outline" size={18} className="shrink-0 text-primary" />
                            </button>
                        ))}
                        {visibleItems.length === 0 && (
                            <p className="col-span-full py-6 text-center text-sm text-muted">مفيش أصناف</p>
                        )}
                    </div>
                </section>

                {/* 2 — the order so far */}
                <section>
                    <h2 className="mb-3 text-base font-bold text-text">
                        ٢. الطلب {itemCount > 0 && <span className="text-sm text-muted">({itemCount})</span>}
                    </h2>
                    {lines.length === 0 ? (
                        <p className="rounded-2xl border border-dashed border-border py-6 text-center text-sm text-muted">
                            لسه مفيش أصناف — دوس على أي صنف فوق
                        </p>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {lines.map((line, index) => {
                                const lineBuilder = line.toppings.length ? builderFor(line) : null;
                                return (
                                    <div key={lineKey(line)} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3">
                                        {lineBuilder && (
                                            <PizzaBuilder
                                                base={lineBuilder.base}
                                                toppings={line.toppings}
                                                animate={false}
                                                className="size-11 shrink-0"
                                            />
                                        )}
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-bold text-text">
                                                {line.name}
                                                {line.selectedSize && (
                                                    <span className="text-xs font-normal text-muted"> ({line.selectedSize})</span>
                                                )}
                                            </p>
                                            {line.selectedExtras.length > 0 && (
                                                <p className="truncate text-[11px] text-accent">+ {line.selectedExtras.join('، ')}</p>
                                            )}
                                            <p className="text-xs font-bold text-primary">{egp(line.price * line.quantity)}</p>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-2">
                                            <button
                                                type="button"
                                                aria-label="قلّل"
                                                onClick={() => changeQty(index, -1)}
                                                className="grid size-8 place-items-center rounded-full border border-border bg-surface-light text-text"
                                            >
                                                <Icon name={line.quantity <= 1 ? 'trash-outline' : 'remove'} size={15} />
                                            </button>
                                            <span className="min-w-5 text-center text-sm font-bold text-text">{line.quantity}</span>
                                            <button
                                                type="button"
                                                aria-label="زوّد"
                                                onClick={() => changeQty(index, 1)}
                                                className="grid size-8 place-items-center rounded-full bg-primary text-white"
                                            >
                                                <Icon name="add" size={15} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* 3 — customer */}
                <section className="flex flex-col gap-3">
                    <h2 className="text-base font-bold text-text">٣. العميل</h2>
                    <input
                        className="az-input"
                        placeholder="رقم التليفون (أرقام إنجليزي)"
                        inputMode="numeric"
                        dir="ltr"
                        value={phone}
                        onChange={(e) => setPhone(englishDigits(e.target.value))}
                    />
                    {knownCustomer && (
                        <p className="flex items-center gap-1.5 rounded-xl bg-success/10 px-3 py-2 text-xs font-semibold text-success">
                            <Icon name="person" size={14} />
                            عميل مسجّل: {knownCustomer.name}
                            {customerIsVip && ' 👑 VIP'} — الطلب هيظهر عنده وهياخد نقاطه
                        </p>
                    )}
                    <input
                        className="az-input"
                        placeholder="اسم العميل"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                    />

                    <div className="grid grid-cols-2 gap-2">
                        {[
                            { id: 'delivery', label: 'توصيل', icon: 'bicycle-outline' },
                            { id: 'pickup', label: 'استلام من المطعم', icon: 'storefront-outline' },
                        ].map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                aria-pressed={orderType === t.id}
                                onClick={() => setOrderType(t.id)}
                                className={cx(
                                    'flex items-center justify-center gap-2 rounded-xl border-[1.5px] py-3 text-sm font-bold transition',
                                    orderType === t.id
                                        ? 'border-primary bg-primary/15 text-primary'
                                        : 'border-border bg-surface text-muted'
                                )}
                            >
                                <Icon name={t.icon} size={18} />
                                {t.label}
                            </button>
                        ))}
                    </div>

                    {orderType === 'delivery' && (
                        <>
                            <select
                                className="az-input"
                                value={zoneId}
                                onChange={(e) => setZoneId(e.target.value)}
                                aria-label="منطقة التوصيل"
                            >
                                <option value="">اختار منطقة التوصيل</option>
                                {zones.map((z) => (
                                    <option key={z.id} value={z.id}>
                                        {z.name} — {egp(Number(z.price) || 0)}
                                    </option>
                                ))}
                            </select>
                            <textarea
                                className="az-input min-h-20 resize-y"
                                placeholder="العنوان بالتفصيل"
                                value={address}
                                onChange={(e) => setAddress(e.target.value)}
                            />
                        </>
                    )}
                    <textarea
                        className="az-input min-h-16 resize-y"
                        placeholder="ملاحظات للمطبخ (اختياري)"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                    />
                    <input
                        className="az-input"
                        placeholder="خصم بالجنيه (اختياري)"
                        inputMode="decimal"
                        dir="ltr"
                        value={discount}
                        onChange={(e) => setDiscount(englishDigits(e.target.value))}
                    />
                </section>

                {/* totals */}
                <section className="rounded-2xl border border-border bg-surface p-4 text-sm">
                    <div className="flex justify-between py-1 text-muted">
                        <span>المجموع</span>
                        <span>{egp(subtotal)}</span>
                    </div>
                    {orderType === 'delivery' && (
                        <div className="flex justify-between py-1 text-muted">
                            <span>التوصيل</span>
                            <span>{zone ? (deliveryFee === 0 ? 'مجاناً' : egp(deliveryFee)) : '—'}</span>
                        </div>
                    )}
                    {discountValue > 0 && (
                        <div className="flex justify-between py-1 text-success">
                            <span>الخصم</span>
                            <span>
                                <Ltr>-{egp(discountValue)}</Ltr>
                            </span>
                        </div>
                    )}
                    <div className="my-2 h-px bg-border" />
                    <div className="flex justify-between text-base font-extrabold text-text">
                        <span>الإجمالي</span>
                        <span className="text-primary">{egp(total)}</span>
                    </div>
                </section>
            </div>

            <div className="az-glass fixed inset-x-0 bottom-0 z-40 border-t border-white/5 lg:start-adminnav">
                <div className="app-width px-5 py-4">
                    <Button
                        title={submitting ? 'بنبعت...' : `ابعت للمطبخ · ${egp(total)}`}
                        onClick={submit}
                        loading={submitting}
                        disabled={!lines.length || submitting}
                        size="large"
                        icon={<Icon name="checkmark-circle" size={20} />}
                    />
                </div>
            </div>

            <Modal open={Boolean(picking)} onClose={() => setPicking(null)} title={picking?.name}>
                {picking && (
                    <div className="flex flex-col gap-4">
                        {picking.sizes?.length > 0 && (
                            <div>
                                <p className="mb-2 text-sm font-bold text-text">الحجم</p>
                                <div className="grid grid-cols-4 gap-2">
                                    {picking.sizes.map((s) => (
                                        <button
                                            key={s.name}
                                            type="button"
                                            aria-pressed={pickSize?.name === s.name}
                                            onClick={() => setPickSize(s)}
                                            className={cx(
                                                'rounded-xl border-[1.5px] p-2 text-center transition',
                                                pickSize?.name === s.name
                                                    ? 'border-primary bg-primary/15 text-primary'
                                                    : 'border-border bg-surface text-text'
                                            )}
                                        >
                                            <span className="block text-sm font-bold">{s.name}</span>
                                            <span className="block text-[10px]">{s.price} ج.م</span>
                                            {servesFor(picking, s.name) && (
                                                <span className="block text-[10px] opacity-80">
                                                    تكفي {servesFor(picking, s.name).short}
                                                </span>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {pickBuilder && (
                            <div>
                                <p className="mb-2 text-sm font-bold text-text">{pickBuilder.title}</p>
                                <div className="mx-auto mb-3 aspect-square w-36">
                                    <PizzaBuilder base={pickBuilder.base} toppings={pickToppings} className="size-full" />
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    {pickBuilder.toppings.map((t) => {
                                        const on = pickToppings.includes(t.id);
                                        return (
                                            <button
                                                key={t.id}
                                                type="button"
                                                aria-pressed={on}
                                                onClick={() =>
                                                    setPickToppings((prev) =>
                                                        on ? prev.filter((x) => x !== t.id) : [...prev, t.id]
                                                    )
                                                }
                                                className={cx(
                                                    'rounded-xl border-[1.5px] px-1 py-1.5 text-center transition',
                                                    on ? 'border-accent bg-accent/10 text-accent' : 'border-border bg-surface text-text'
                                                )}
                                            >
                                                <span className="block text-base">{t.emoji}</span>
                                                <span className="block truncate text-[10px] font-semibold">{t.label}</span>
                                                <span className="block text-[10px] text-muted">+{toppingPrice(t, pickToppingSize)}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3 rounded-xl bg-background-light px-3 py-1.5">
                                <button
                                    type="button"
                                    aria-label="قلّل الكمية"
                                    onClick={() => setPickQty((q) => Math.max(1, q - 1))}
                                    className="grid size-8 place-items-center rounded-full bg-surface-light text-text"
                                >
                                    <Icon name="remove" size={16} />
                                </button>
                                <span className="min-w-6 text-center font-bold text-text">{pickQty}</span>
                                <button
                                    type="button"
                                    aria-label="زوّد الكمية"
                                    onClick={() => setPickQty((q) => q + 1)}
                                    className="grid size-8 place-items-center rounded-full bg-primary text-white"
                                >
                                    <Icon name="add" size={16} />
                                </button>
                            </div>
                            <span className="text-lg font-extrabold text-primary">
                                {pickUnit == null ? 'اختار الحجم' : egp(pickUnit * pickQty)}
                            </span>
                        </div>

                        <Button title="ضيف للطلب" onClick={confirmPick} disabled={pickUnit == null} />
                    </div>
                )}
            </Modal>
        </main>
    );
}
