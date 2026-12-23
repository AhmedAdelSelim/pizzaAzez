/**
 * Customer-site colour themes the admin can switch between (admin pages keep
 * "classic"). Every theme is dark: pages use white text and white/alpha borders
 * throughout. Only brand/background colours change; status colours (pending,
 * shipping, delivered, …), VIP gold and food illustrations stay the same.
 *
 * Keep the ids in step with THEME_IDS in backend/src/services/storeHoursService.js.
 */
export const DEFAULT_THEME = 'classic';
export const THEME_STORAGE_KEY = '@pizzaAzez_theme';

export const THEMES = [
    {
        id: 'classic',
        name: 'الكلاسيك',
        emoji: '🍕',
        description: 'كحلي وبرتقالي — الشكل الأصلي',
        colors: {
            primary: '#e85d2c', 'primary-light': '#ff7b4f', 'primary-dark': '#c44a1e',
            secondary: '#f4a442', 'secondary-light': '#ffb95e',
            background: '#1a1a2e', 'background-light': '#16213e',
            surface: '#232946', 'surface-light': '#2d3561',
            'text-secondary': '#eebbc3', muted: '#8b8fa3',
            accent: '#00c9a7', 'accent-light': '#33d4b8', border: '#3a3f5c',
        },
    },
    {
        id: 'ramadan',
        name: 'رمضان',
        emoji: '🌙',
        description: 'بنفسجي غامق وفوانيس دهبي',
        colors: {
            primary: '#d9731a', 'primary-light': '#f0a040', 'primary-dark': '#b35d10',
            secondary: '#f0b429', 'secondary-light': '#ffcb57',
            background: '#15102b', 'background-light': '#1b1538',
            surface: '#251d4a', 'surface-light': '#33295f',
            'text-secondary': '#f3d9a4', muted: '#9a93b8',
            accent: '#2ec4b6', 'accent-light': '#5fd6cb', border: '#3d3366',
        },
    },
    {
        id: 'italian',
        name: 'إيطالي',
        emoji: '🫒',
        description: 'أخضر زيتوني وأحمر طماطم',
        colors: {
            primary: '#d64535', 'primary-light': '#ef6a5a', 'primary-dark': '#b03325',
            secondary: '#e8c15a', 'secondary-light': '#f2d27e',
            background: '#121f19', 'background-light': '#172a21',
            surface: '#1e3329', 'surface-light': '#284436',
            'text-secondary': '#f2e3c6', muted: '#8fa596',
            accent: '#7cc36b', 'accent-light': '#9bd38d', border: '#345243',
        },
    },
    {
        id: 'ember',
        name: 'فحم ونار',
        emoji: '🔥',
        description: 'أسود فحمي وبرتقالي نار',
        colors: {
            primary: '#f2551b', 'primary-light': '#ff7d4a', 'primary-dark': '#c9420c',
            secondary: '#ffb020', 'secondary-light': '#ffc552',
            background: '#121212', 'background-light': '#181818',
            surface: '#222222', 'surface-light': '#2e2e2e',
            'text-secondary': '#ffd2bd', muted: '#9a9a9a',
            accent: '#3ddc97', 'accent-light': '#6be6b0', border: '#3a3a3a',
        },
    },
    {
        id: 'sea',
        name: 'بحر الزرقا',
        emoji: '🌊',
        description: 'أزرق بحري ومرجاني',
        colors: {
            primary: '#f0643c', 'primary-light': '#ff8a66', 'primary-dark': '#cc4d28',
            secondary: '#ffc857', 'secondary-light': '#ffd780',
            background: '#0b1d2a', 'background-light': '#0f2636',
            surface: '#133146', 'surface-light': '#1b4059',
            'text-secondary': '#bfe6f2', muted: '#86a5b8',
            accent: '#2ec4b6', 'accent-light': '#5fd6cb', border: '#24506b',
        },
    },
];

export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

/** Admin pages always use the classic look. */
export const isAdminPath = (path) => path === '/admin' || path?.startsWith('/admin/');

/** Put a theme's colours on <html>, or clear them back to the stylesheet's. */
export function applyTheme(id) {
    const root = document.documentElement;
    const theme = themeById(id);
    for (const [name, value] of Object.entries(theme.colors)) {
        root.style.setProperty(`--color-${name}`, value);
    }
    root.dataset.theme = theme.id;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.colors.background);
}

/**
 * Runs inline in <head> before the first paint, so a returning visitor never
 * sees the classic colours flash before their theme. Built only from THEMES
 * above (no user input).
 */
export function themeBootScript() {
    const palettes = Object.fromEntries(THEMES.map((t) => [t.id, t.colors]));
    return `(function(){try{
var p=location.pathname;if(p==='/admin'||p.indexOf('/admin/')===0)return;
var id=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
var t=${JSON.stringify(palettes)}[id];if(!t)return;
var s=document.documentElement.style;for(var k in t)s.setProperty('--color-'+k,t[k]);
document.documentElement.dataset.theme=id;
}catch(e){}})();`.replace(/</g, '\\u003c');
}
