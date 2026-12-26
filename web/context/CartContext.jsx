'use client';

import { createContext, useContext, useEffect, useReducer, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useMenu } from '@/context/MenuContext';
import { COMBO_OPTIONS, FREE_DELIVERY_OVER, VIP_FREE_DELIVERY_OVER, isVipActive } from '@/lib/restaurant';
import { CART_STORAGE_KEY, storage } from '@/lib/storage';
import { toppingsTotal, useToppings } from '@/lib/toppings';

/**
 * A cart line's price from the current menu, or null when the menu no longer
 * has it (the server then refuses it with a message). Mirrors the server's
 * pricing in backend/src/utils/pricing.js.
 */
export function currentPrice(line, menuItems) {
    const id = String(line.id);
    if (id.startsWith('combo-')) {
        return COMBO_OPTIONS.find((c) => `combo-${c.id}` === id)?.price ?? null;
    }
    const item = menuItems.find((m) => String(m.id) === id);
    if (!item) return null;
    let base = Number(item.price) || 0;
    let sizeName = null;
    if (item.sizes?.length) {
        const name = typeof line.selectedSize === 'object' ? line.selectedSize?.name : line.selectedSize;
        const size = item.sizes.find((s) => s.name === name);
        if (!size) return null;
        base = Number(size.price) || 0;
        sizeName = size.name;
    }
    return base + toppingsTotal(line.toppings || [], sizeName);
}

const CartContext = createContext(null);

const initialState = {
    items: [],
    selectedZone: null,
    appliedCoupon: null,
    isLoading: true,
};

function cartReducer(state, action) {
    switch (action.type) {
        case 'HYDRATE':
            return { ...state, ...action.payload, isLoading: false };
        case 'SET_ZONE':
            return { ...state, selectedZone: action.payload };
        case 'APPLY_COUPON':
            return { ...state, appliedCoupon: action.payload };
        case 'REMOVE_COUPON':
            return { ...state, appliedCoupon: null };
        case 'ADD_ITEM': {
            // Same item, size and extras stack up; a different set of toppings
            // is its own line.
            const extrasKey = (i) => [...(i.selectedExtras || [])].sort().join('|');
            const existingIndex = state.items.findIndex(
                i =>
                    i.id === action.payload.id &&
                    i.selectedSize === action.payload.selectedSize &&
                    extrasKey(i) === extrasKey(action.payload)
            );
            const newItems =
                existingIndex >= 0
                    ? state.items.map((item, index) =>
                        index === existingIndex
                            ? { ...item, quantity: item.quantity + action.payload.quantity }
                            : item
                    )
                    : [...state.items, action.payload];
            return { ...state, items: newItems };
        }
        case 'REMOVE_ITEM':
            return {
                ...state,
                items: state.items.filter(
                    (item, index) => !(item.id === action.payload.id && index === action.payload.index)
                ),
            };
        case 'UPDATE_QUANTITY':
            return {
                ...state,
                items: state.items.map((item, index) =>
                    index === action.payload.index
                        ? { ...item, quantity: Math.max(1, action.payload.quantity) }
                        : item
                ),
            };
        case 'REPRICE':
            return { ...state, items: action.payload };
        case 'CLEAR_CART':
            return { ...state, items: [] };
        default:
            return state;
    }
}

export function CartProvider({ children }) {
    const [state, dispatch] = useReducer(cartReducer, initialState);
    const hydrated = useRef(false);
    const { menuItems, loaded: menuLoaded } = useMenu();
    // Topping prices are the admin's; wait for them before repricing the cart.
    const { toppings, loaded: toppingsReady } = useToppings();
    const { user } = useAuth();
    const isVip = isVipActive(user);
    const freeDeliveryThreshold = isVip ? VIP_FREE_DELIVERY_OVER : FREE_DELIVERY_OVER;

    // A cart saved days ago keeps the prices of that day; bring them up to
    // the current menu so the total shown is the total charged.
    useEffect(() => {
        if (state.isLoading || !menuLoaded || !toppingsReady || !state.items.length) return;
        let changed = false;
        const repriced = state.items.map((line) => {
            const price = currentPrice(line, menuItems);
            if (price == null || price === line.price) return line;
            changed = true;
            return { ...line, price };
        });
        if (changed) dispatch({ type: 'REPRICE', payload: repriced });
    }, [state.isLoading, state.items, menuItems, menuLoaded, toppings, toppingsReady]);

    useEffect(() => {
        const stored = storage.getJSON(CART_STORAGE_KEY);
        dispatch({
            type: 'HYDRATE',
            payload: {
                items: stored?.items || [],
                selectedZone: stored?.selectedZone || null,
                appliedCoupon: stored?.appliedCoupon || null,
            },
        });
        hydrated.current = true;
    }, []);

    useEffect(() => {
        if (!hydrated.current || state.isLoading) return;
        storage.setJSON(CART_STORAGE_KEY, {
            items: state.items,
            selectedZone: state.selectedZone,
            appliedCoupon: state.appliedCoupon,
        });
    }, [state.items, state.selectedZone, state.appliedCoupon, state.isLoading]);

    const addItem = (item) => dispatch({ type: 'ADD_ITEM', payload: item });
    const removeItem = (id, index) => dispatch({ type: 'REMOVE_ITEM', payload: { id, index } });
    const updateQuantity = (index, quantity) =>
        dispatch({ type: 'UPDATE_QUANTITY', payload: { index, quantity } });
    const clearCart = () => dispatch({ type: 'CLEAR_CART' });
    const setDeliveryZone = (zone) => dispatch({ type: 'SET_ZONE', payload: zone });
    const applyCoupon = (coupon) => dispatch({ type: 'APPLY_COUPON', payload: coupon });
    const removeCoupon = () => dispatch({ type: 'REMOVE_COUPON' });

    const getSubtotal = () =>
        state.items.reduce((sum, item) => sum + item.price * item.quantity, 0);

    const getDeliveryFee = () => {
        if (!state.selectedZone) return 0;
        // Free once the food reaches the threshold (much lower for VIP).
        return getSubtotal() >= freeDeliveryThreshold ? 0 : state.selectedZone.price;
    };

    const getDiscount = () => {
        if (!state.appliedCoupon) return 0;
        const subtotal = getSubtotal();
        const discount = state.appliedCoupon.type === 'percentage'
            ? (subtotal * state.appliedCoupon.value) / 100
            : state.appliedCoupon.value;
        // Same cap as the server: a coupon never takes off more than the food.
        return Math.min(Math.max(0, Number(discount) || 0), subtotal);
    };

    const getTotal = () => getSubtotal() - getDiscount() + getDeliveryFee();

    const getItemCount = () => state.items.reduce((count, item) => count + item.quantity, 0);

    return (
        <CartContext.Provider
            value={{
                ...state,
                addItem,
                removeItem,
                updateQuantity,
                clearCart,
                setDeliveryZone,
                applyCoupon,
                removeCoupon,
                getSubtotal,
                getDeliveryFee,
                freeDeliveryThreshold,
                isVip,
                getDiscount,
                getTotal,
                getItemCount,
            }}
        >
            {children}
        </CartContext.Provider>
    );
}

export const useCart = () => {
    const context = useContext(CartContext);
    if (!context) throw new Error('useCart must be used within CartProvider');
    return context;
};
