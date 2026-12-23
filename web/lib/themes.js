/**
 * Customer-site colour themes the admin can switch between (admin pages keep
 * "classic"). A theme only replaces the design tokens below; status colours
 * (pending, shipping, delivered, …), VIP gold and food illustrations stay put.
 *
 * Light themes also flip `text` and `ink` (the colour used for faint edges and
 * tints on cards) to dark, and darken the gold/green/orange used as text so it
 * stays readable on white.
 *
 * Keep the ids in step with THEME_IDS in backend/src/services/storeHoursService.js.
 */
export const DEFAULT_THEME = 'classic';
export const THEME_STORAGE_KEY = '@pizzaAzez_theme';
export const THEME_PREVIEW_KEY = '@pizzaAzez_theme_preview';
export const THEME_PREVIEW_PARAM = 'theme_preview';

const DARK_BASE = {
    text: '#fffffe', ink: '#ffffff',
    error: '#ff6b6b', success: '#00c9a7', warning: '#f4a442', star: '#ffd700',
};
const LIGHT_BASE = {
    ink: '#1f1a17',
    error: '#d63c3c', warning: '#c97a10', star: '#d99a00',
};

export const THEMES = [
    // ── Dark ──────────────────────────────────────────────────────────────
    {
        id: 'classic', mode: 'dark', name: 'الكلاسيك', emoji: '🍕',
        description: 'كحلي وبرتقالي — الشكل الأصلي',
        colors: {
            ...DARK_BASE,
            primary: '#e85d2c', 'primary-light': '#ff7b4f', 'primary-dark': '#c44a1e',
            secondary: '#f4a442', 'secondary-light': '#ffb95e',
            background: '#1a1a2e', 'background-light': '#16213e',
            surface: '#232946', 'surface-light': '#2d3561',
            'text-secondary': '#eebbc3', muted: '#8b8fa3',
            accent: '#00c9a7', 'accent-light': '#33d4b8', border: '#3a3f5c',
        },
    },
    {
        id: 'ramadan', mode: 'dark', name: 'رمضان', emoji: '🌙',
        description: 'بنفسجي غامق وفوانيس دهبي',
        colors: {
            ...DARK_BASE,
            primary: '#d9731a', 'primary-light': '#f0a040', 'primary-dark': '#b35d10',
            secondary: '#f0b429', 'secondary-light': '#ffcb57',
            background: '#15102b', 'background-light': '#1b1538',
            surface: '#251d4a', 'surface-light': '#33295f',
            'text-secondary': '#f3d9a4', muted: '#9a93b8',
            accent: '#2ec4b6', 'accent-light': '#5fd6cb', border: '#3d3366',
        },
    },
    {
        id: 'italian', mode: 'dark', name: 'إيطالي', emoji: '🫒',
        description: 'أخضر زيتوني وأحمر طماطم',
        colors: {
            ...DARK_BASE,
            primary: '#d64535', 'primary-light': '#ef6a5a', 'primary-dark': '#b03325',
            secondary: '#e8c15a', 'secondary-light': '#f2d27e',
            background: '#121f19', 'background-light': '#172a21',
            surface: '#1e3329', 'surface-light': '#284436',
            'text-secondary': '#f2e3c6', muted: '#8fa596',
            accent: '#7cc36b', 'accent-light': '#9bd38d', border: '#345243', success: '#7cc36b',
        },
    },
    {
        id: 'ember', mode: 'dark', name: 'فحم ونار', emoji: '🔥',
        description: 'أسود فحمي وبرتقالي نار',
        colors: {
            ...DARK_BASE,
            primary: '#f2551b', 'primary-light': '#ff7d4a', 'primary-dark': '#c9420c',
            secondary: '#ffb020', 'secondary-light': '#ffc552',
            background: '#121212', 'background-light': '#181818',
            surface: '#222222', 'surface-light': '#2e2e2e',
            'text-secondary': '#ffd2bd', muted: '#9a9a9a',
            accent: '#3ddc97', 'accent-light': '#6be6b0', border: '#3a3a3a',
        },
    },
    {
        id: 'sea', mode: 'dark', name: 'بحر الزرقا', emoji: '🌊',
        description: 'أزرق بحري ومرجاني',
        colors: {
            ...DARK_BASE,
            primary: '#f0643c', 'primary-light': '#ff8a66', 'primary-dark': '#cc4d28',
            secondary: '#ffc857', 'secondary-light': '#ffd780',
            background: '#0b1d2a', 'background-light': '#0f2636',
            surface: '#133146', 'surface-light': '#1b4059',
            'text-secondary': '#bfe6f2', muted: '#86a5b8',
            accent: '#2ec4b6', 'accent-light': '#5fd6cb', border: '#24506b',
        },
    },
    {
        id: 'choco', mode: 'dark', name: 'شوكولاتة', emoji: '🍫',
        description: 'بني شوكولاتة وكراميل',
        colors: {
            ...DARK_BASE,
            primary: '#d9622b', 'primary-light': '#f08452', 'primary-dark': '#b34c1d',
            secondary: '#e8a95b', 'secondary-light': '#f2c07f',
            background: '#1c1310', 'background-light': '#22170f',
            surface: '#2d1f17', 'surface-light': '#3b2a1f',
            'text-secondary': '#f1d3bc', muted: '#a8907e',
            accent: '#5fc9a0', 'accent-light': '#85d8b8', border: '#4a3528',
        },
    },
    {
        id: 'neon', mode: 'dark', name: 'سهرة', emoji: '🌃',
        description: 'كحلي ليلي ونيون وردي',
        colors: {
            ...DARK_BASE,
            primary: '#f0306f', 'primary-light': '#ff6b9c', 'primary-dark': '#c81f58',
            secondary: '#ffd23f', 'secondary-light': '#ffe175',
            background: '#0d0d1a', 'background-light': '#121226',
            surface: '#1a1a33', 'surface-light': '#252545',
            'text-secondary': '#c9c3ff', muted: '#8a88b0',
            accent: '#22d3ee', 'accent-light': '#67e8f9', border: '#2f2f55',
        },
    },
    // ── Light ─────────────────────────────────────────────────────────────
    {
        id: 'cream', mode: 'light', name: 'كريمي', emoji: '🧀',
        description: 'فاتح كريمي وبرتقالي — زي ورق الفرن',
        colors: {
            ...LIGHT_BASE,
            primary: '#d4501f', 'primary-light': '#e8703f', 'primary-dark': '#a83d14',
            secondary: '#b8741a', 'secondary-light': '#d0913a',
            background: '#fbf6ee', 'background-light': '#f4ece0',
            surface: '#ffffff', 'surface-light': '#f3e9da',
            text: '#2a1d14', 'text-secondary': '#7a4a2c', muted: '#8c7b6b',
            accent: '#0f8f73', 'accent-light': '#2bb596', success: '#0f8f73', border: '#e6d8c4',
        },
    },
    {
        id: 'mint', mode: 'light', name: 'نعناع', emoji: '🌿',
        description: 'أبيض منعش وأخضر نعناع',
        colors: {
            ...LIGHT_BASE,
            primary: '#c8402e', 'primary-light': '#e0604d', 'primary-dark': '#9f3021',
            secondary: '#2a7f51', 'secondary-light': '#4fae7a',
            background: '#f2f8f4', 'background-light': '#e7f1ea',
            surface: '#ffffff', 'surface-light': '#e3efe6',
            text: '#16261d', 'text-secondary': '#3d6b52', muted: '#6f8a7a',
            accent: '#2a7f51', 'accent-light': '#4fae7a', success: '#2a7f51', border: '#d3e4d8',
        },
    },
    {
        id: 'summer', mode: 'light', name: 'صيفي', emoji: '☀️',
        description: 'أصفر شمس وأزرق بحر',
        colors: {
            ...LIGHT_BASE,
            primary: '#e0560c', 'primary-light': '#f57c3a', 'primary-dark': '#b54507',
            secondary: '#0a7f9e', 'secondary-light': '#31a9c7',
            background: '#fff8e8', 'background-light': '#fdefd0',
            surface: '#ffffff', 'surface-light': '#fdf0d6',
            text: '#2b2118', 'text-secondary': '#8a5a1c', muted: '#8f8170',
            accent: '#0a7f9e', 'accent-light': '#31a9c7', success: '#0f8f73', border: '#f0dfb8',
        },
    },
    {
        id: 'berry', mode: 'light', name: 'فراولة', emoji: '🍓',
        description: 'وردي فاتح وأحمر فراولة',
        colors: {
            ...LIGHT_BASE,
            primary: '#d6336c', 'primary-light': '#e8578a', 'primary-dark': '#a8244f',
            secondary: '#c4652a', 'secondary-light': '#ec9a63',
            background: '#fdf3f5', 'background-light': '#f9e6ea',
            surface: '#ffffff', 'surface-light': '#f8e4e9',
            text: '#2d1820', 'text-secondary': '#8f3e5b', muted: '#8f7880',
            accent: '#0f8f7a', 'accent-light': '#33b8a1', success: '#0f8f7a', border: '#f0d4dc',
        },
    },
];

/** Every token any theme sets, so switching clears what the old one set. */
const ALL_KEYS = [...new Set(THEMES.flatMap((t) => Object.keys(t.colors)))];

export const isThemeId = (id) => THEMES.some((t) => t.id === id);
export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

/** Admin pages always use the classic look. */
export const isAdminPath = (path) => path === '/admin' || path?.startsWith('/admin/');

/**
 * Put a theme's colours on <html>. When the theme actually changes on a page
 * that is already showing, colours cross-fade instead of snapping.
 */
export function applyTheme(id) {
    const root = document.documentElement;
    const theme = themeById(id);
    const changing = root.dataset.theme && root.dataset.theme !== theme.id;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (changing && !reduced) {
        root.classList.add('theme-fading');
        clearTimeout(applyTheme.timer);
        applyTheme.timer = setTimeout(() => root.classList.remove('theme-fading'), 700);
    }
    for (const key of ALL_KEYS) {
        const value = theme.colors[key];
        if (value) root.style.setProperty(`--color-${key}`, value);
        else root.style.removeProperty(`--color-${key}`);
    }
    root.style.colorScheme = theme.mode;
    root.dataset.theme = theme.id;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.colors.background);
}

/**
 * Runs inline in <head> before the first paint, so a returning visitor never
 * sees the classic colours flash before their theme. Built only from THEMES
 * above; ids read from storage or the URL are only used to look a palette up.
 */
export function themeBootScript() {
    const palettes = Object.fromEntries(THEMES.map((t) => [t.id, { c: t.colors, m: t.mode }]));
    return `(function(){try{
var p=location.pathname;if(p==='/admin'||p.indexOf('/admin/')===0)return;
var P=${JSON.stringify(palettes)};
var q=new URLSearchParams(location.search).get(${JSON.stringify(THEME_PREVIEW_PARAM)});
if(q&&Object.prototype.hasOwnProperty.call(P,q))sessionStorage.setItem(${JSON.stringify(THEME_PREVIEW_KEY)},q);
var id=sessionStorage.getItem(${JSON.stringify(THEME_PREVIEW_KEY)})||localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
if(!id||!Object.prototype.hasOwnProperty.call(P,id))return;
var t=P[id],s=document.documentElement.style;for(var k in t.c)s.setProperty('--color-'+k,t.c[k]);
s.colorScheme=t.m;document.documentElement.dataset.theme=id;
}catch(e){}})();`.replace(/</g, '\\u003c');
}
