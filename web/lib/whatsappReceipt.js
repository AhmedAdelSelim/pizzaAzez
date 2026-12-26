/**
 * The order summary as a WhatsApp message, and the link that opens WhatsApp
 * with it ready to send to the customer. Nothing is sent automatically: the
 * admin sees the message in WhatsApp and taps send. Free (a wa.me link).
 */
import { OWNER_INFO, SHOP_NAME } from './restaurant';

const STATUS = {
    pending: 'وصلنا ومستني المراجعة',
    preparing: 'اتقبل وبيتجهز',
    baking: 'في الفرن',
    shipping: 'في الطريق ليك',
    delivered: 'اتسلّم',
    cancelled: 'اتلغى',
};

const money = (n) => `${Math.round((Number(n) || 0) * 100) / 100} ج.م`;

/** 01012345678 / +20 10… / 0020… → 201012345678; null if it isn't an Egyptian mobile. */
export function whatsappNumber(phone) {
    let digits = String(phone || '').replace(/[^\d]/g, '');
    if (digits.startsWith('0020')) digits = digits.slice(2);
    if (digits.startsWith('20') && digits.length === 12) return digits;
    if (digits.startsWith('01') && digits.length === 11) return `2${digits}`;
    if (digits.startsWith('1') && digits.length === 10) return `20${digits}`;
    return null;
}

export function receiptText(order) {
    const items = Array.isArray(order.items) ? order.items : [];
    const lines = items.map((item) => {
        const qty = Number(item.quantity) || 1;
        const size = item.selectedSize || item.size;
        const extras = Array.isArray(item.selectedExtras) && item.selectedExtras.length
            ? `\n   + ${item.selectedExtras.join('، ')}`
            : '';
        return `• ${qty}× ${item.name}${size ? ` (${size})` : ''} — ${money((Number(item.price) || 0) * qty)}${extras}`;
    });
    const subtotal = items.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);
    const fee = Number(order.delivery_fee ?? order.deliveryFee) || 0;
    const discount = Number(order.discount) || 0;
    const name = order.customer_name ? ` يا ${order.customer_name}` : '';

    return [
        `أهلاً${name} 👋`,
        `ده ملخص طلبك من *${SHOP_NAME}* 🍕`,
        '',
        `*طلب رقم:* #${order.id}`,
        STATUS[order.status] ? `*الحالة:* ${STATUS[order.status]}` : null,
        '',
        ...lines,
        '',
        `المجموع: ${money(subtotal)}`,
        fee > 0 ? `التوصيل: ${money(fee)}` : order.delivery_zone ? 'التوصيل: مجاني 🎉' : null,
        discount > 0 ? `الخصم: ${money(discount)}` : null,
        `*الإجمالي: ${money(order.total)}*`,
        '',
        order.address ? `📍 ${order.address}${order.delivery_zone ? ` — ${order.delivery_zone}` : ''}` : null,
        order.estimated_time && !['delivered', 'cancelled'].includes(order.status)
            ? `⏱️ وقت التوصيل المتوقع: ${order.estimated_time}`
            : null,
        '',
        `لأي استفسار كلمنا: ${OWNER_INFO.phone}`,
        'بالهنا والشفا ❤️',
    ]
        .filter((l) => l !== null)
        .join('\n');
}

/** wa.me link to the customer's chat with the receipt typed in, or null without a usable number. */
export function whatsappReceiptLink(order) {
    const number = whatsappNumber(order.phone);
    if (!number) return null;
    return `https://wa.me/${number}?text=${encodeURIComponent(receiptText(order))}`;
}
