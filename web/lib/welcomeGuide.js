/**
 * The welcome guide a customer sees once, right after signing up.
 *
 * Sign-up marks the new account; the guide shows while the mark matches the
 * signed-in user and clears it when closed. The profile can open it again.
 * Kept in localStorage so a reload mid-guide doesn't lose it, and keyed by
 * user id so someone else signing in on the same phone never gets it.
 */
const KEY = '@pizzaAzez_welcome_guide';
const EVENT = 'az-welcome-guide';

const read = () => {
    try {
        return localStorage.getItem(KEY);
    } catch {
        return null;
    }
};

const write = (value) => {
    try {
        if (value == null) localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, value);
    } catch {
        // Private mode with storage off: the guide just doesn't show.
    }
    window.dispatchEvent(new Event(EVENT));
};

export const welcomeGuide = {
    subscribe(callback) {
        window.addEventListener(EVENT, callback);
        window.addEventListener('storage', callback);
        return () => {
            window.removeEventListener(EVENT, callback);
            window.removeEventListener('storage', callback);
        };
    },
    /** The user id the guide is waiting for, or null. */
    pendingFor: () => read(),
    serverSnapshot: () => null,
    open: (userId) => userId && write(String(userId)),
    close: () => write(null),
};
