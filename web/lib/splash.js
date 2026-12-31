/**
 * Whether the opening splash has had its turn in this tab. sessionStorage, so
 * a reload or signing out doesn't replay it but a new visit does. The variable
 * covers browsers with storage switched off.
 */
const KEY = '@pizzaAzez_splash_seen';
let seen = false;

export function splashSeen() {
    if (seen) return true;
    try {
        return sessionStorage.getItem(KEY) === '1';
    } catch {
        return false;
    }
}

export function markSplashSeen() {
    seen = true;
    try {
        sessionStorage.setItem(KEY, '1');
    } catch {
        // Storage off: the variable lasts until the page is reloaded.
    }
}
