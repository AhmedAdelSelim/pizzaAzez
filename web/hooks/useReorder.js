'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { currentPrice, useCart } from '@/context/CartContext';
import { useMenu } from '@/context/MenuContext';
import { useUI } from '@/context/UIContext';

/**
 * "اطلب تاني": put a past order back in the cart at today's prices.
 * Anything no longer on the menu (removed, out of stock, size dropped) is
 * left out and named, so checkout doesn't fail on it later.
 */
export function useReorder() {
    const router = useRouter();
    const { items: cartItems, addItem, clearCart } = useCart();
    const { menuItems, loaded } = useMenu();
    const { alert, confirm, toast } = useUI();

    return useCallback(
        async (order) => {
            const lines = Array.isArray(order?.items) ? order.items : [];
            if (!lines.length) return;

            const ready = [];
            const missing = [];
            for (const item of lines) {
                const line = {
                    id: item.id,
                    name: item.name,
                    quantity: Number(item.quantity) || 1,
                    selectedSize: item.selectedSize || item.size || null,
                    selectedExtras: Array.isArray(item.selectedExtras) ? item.selectedExtras : [],
                    toppings: Array.isArray(item.toppings) ? item.toppings : [],
                    category_id: item.category_id ?? item.categoryId,
                    image: item.image || null,
                };
                const menuItem = menuItems.find((m) => String(m.id) === String(item.id));
                const price = loaded ? currentPrice(line, menuItems) : Number(item.price) || 0;
                if (loaded && (price == null || menuItem?.is_available === false)) {
                    missing.push(item.name);
                    continue;
                }
                ready.push({ ...line, price, image: menuItem?.image || line.image });
            }

            if (!ready.length) {
                alert('مش متاح دلوقتي', 'الأصناف اللي في الطلب ده مش موجودة في المنيو دلوقتي 😕');
                return;
            }

            const notes = [];
            if (missing.length) notes.push(`مش هنقدر نضيف: ${missing.join('، ')} (مش متاح دلوقتي).`);
            if (cartItems.length) notes.push('السلة فيها حاجات دلوقتي وهتتشال.');
            const ok = await confirm(
                'اطلبه تاني',
                ['هنحط نفس الطلب في السلة بأسعار النهارده.', ...notes].join('\n'),
                { confirmText: 'آه، حطه في السلة' }
            );
            if (!ok) return;

            clearCart();
            ready.forEach(addItem);
            toast('🛒 الطلب اتحط في السلة — راجعه واطلب', 'success');
            router.push('/cart');
        },
        [menuItems, loaded, cartItems.length, addItem, clearCart, alert, confirm, toast, router]
    );
}
