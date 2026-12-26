'use client';

import { createContext, useCallback, useContext, useEffect, useReducer } from 'react';
import api from '@/lib/api';
import { storage } from '@/lib/storage';
import { loadToppings } from '@/lib/toppings';
import { searchFilter } from '@/lib/utils';

// The last menu seen, shown instantly on the next visit while a fresh copy loads.
const MENU_CACHE_KEY = '@pizzaAzez_menu_cache';

const MenuContext = createContext(null);

const initialState = {
    categories: [],
    menuItems: [],
    // True only until the menu has loaded once: later refreshes (an admin
    // saving an item) keep the current menu on screen instead of a spinner.
    isLoading: true,
    loaded: false,
    // Set only when there is no menu to show at all; pages show <LoadError>.
    error: null,
};

function menuReducer(state, action) {
    switch (action.type) {
        case 'SET_LOADING':
            return state.loaded ? state : { ...state, isLoading: true, error: null };
        case 'SET_MENU':
            return {
                ...state,
                categories: action.payload.categories,
                menuItems: action.payload.menuItems,
                isLoading: false,
                loaded: true,
                error: null,
            };
        case 'SET_ERROR':
            return { ...state, error: state.loaded ? null : action.payload, isLoading: false };
        default:
            return state;
    }
}

export function MenuProvider({ children }) {
    const [state, dispatch] = useReducer(menuReducer, initialState);

    const fetchMenu = useCallback(async () => {
        dispatch({ type: 'SET_LOADING' });
        try {
            const [categories, menuItems] = await Promise.all([
                api.getCategories(),
                api.getMenuItems(),
            ]);

            // Enrich menu items with category icons for easier rendering fallback
            const enrichedItems = menuItems.map(item => {
                const category = categories.find(c => c.id === item.category_id);
                return { ...item, categoryIcon: category?.icon || '🍕' };
            });

            dispatch({ type: 'SET_MENU', payload: { categories, menuItems: enrichedItems } });
            storage.setJSON(MENU_CACHE_KEY, { categories, menuItems: enrichedItems });
        } catch (error) {
            dispatch({ type: 'SET_ERROR', payload: error.message });
        }
    }, []);

    useEffect(() => {
        const cached = storage.getJSON(MENU_CACHE_KEY);
        if (Array.isArray(cached?.menuItems) && Array.isArray(cached?.categories)) {
            dispatch({ type: 'SET_MENU', payload: cached });
        }
        fetchMenu();
        // The admin's toppings and their prices, loaded alongside the menu.
        loadToppings();
    }, [fetchMenu]);

    const getByCategory = (categoryId) =>
        state.menuItems.filter(item => item.category_id === categoryId);

    const getPopularItems = () => state.menuItems.filter(item => item.is_popular);

    const getSpecialOffers = () => state.menuItems.filter(item => item.is_special);

    const getItemById = (id) => state.menuItems.find(item => String(item.id) === String(id));

    const searchItems = (query) => searchFilter(state.menuItems, query, ['name', 'description']);

    return (
        <MenuContext.Provider
            value={{
                ...state,
                fetchMenu,
                getByCategory,
                getPopularItems,
                getSpecialOffers,
                getItemById,
                searchItems,
            }}
        >
            {children}
        </MenuContext.Provider>
    );
}

export const useMenu = () => {
    const context = useContext(MenuContext);
    if (!context) throw new Error('useMenu must be used within MenuProvider');
    return context;
};
