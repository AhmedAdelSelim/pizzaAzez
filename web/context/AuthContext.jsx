'use client';

import { createContext, useContext, useEffect, useReducer } from 'react';
import { useRouter } from 'next/navigation';
import api, { setUnauthorizedHandler } from '@/lib/api';
import { setSseUnauthorizedHandler } from '@/lib/sseClient';
import { AUTH_STORAGE_KEY, storage } from '@/lib/storage';
import { welcomeGuide } from '@/lib/welcomeGuide';

const AuthContext = createContext(null);

const initialState = {
    user: null,
    token: null,
    isLoading: false,
    isInitialLoading: true,
    error: null,
    // Set when the server rejected our token, so the redirect can say why.
    sessionExpired: false,
};

function authReducer(state, action) {
    switch (action.type) {
        case 'SET_LOADING':
            return { ...state, isLoading: true, error: null };
        case 'LOGIN_SUCCESS':
            return {
                ...state,
                user: action.payload.user,
                token: action.payload.token,
                isLoading: false,
                error: null,
                sessionExpired: false,
            };
        case 'LOGOUT':
            return {
                ...initialState,
                isInitialLoading: false,
                sessionExpired: Boolean(action.expired),
            };
        case 'SET_ERROR':
            return { ...state, error: action.payload, isLoading: false, isInitialLoading: false };
        case 'RESTORE_TOKEN':
            return {
                ...state,
                user: action.payload.user,
                token: action.payload.token,
                isInitialLoading: false,
            };
        case 'FINISH_RESTORE':
            return { ...state, isInitialLoading: false };
        case 'UPDATE_PROFILE':
            return {
                ...state,
                user: state.user ? { ...state.user, ...action.payload } : action.payload,
            };
        default:
            return state;
    }
}

/** True while `token` is still the saved session — checked after every await. */
const isCurrentToken = (token) => Boolean(token) && storage.getJSON(AUTH_STORAGE_KEY)?.token === token;

/**
 * The guide was closed on this phone but the server still says "not seen"
 * (the save was lost, e.g. the page reloaded mid-request): keep it closed
 * and send the save again rather than showing the guide a second time.
 */
function keepWelcomeSeen(fresh, local, token) {
    if (fresh?.welcome_seen !== false || local?.welcome_seen !== true || String(fresh.id) !== String(local.id)) {
        return fresh;
    }
    api.markWelcomeSeen(token).catch(() => {});
    return { ...fresh, welcome_seen: true };
}

export function AuthProvider({ children }) {
    const [state, dispatch] = useReducer(authReducer, initialState);
    const router = useRouter();

    useEffect(() => {
        const stored = storage.getJSON(AUTH_STORAGE_KEY);
        if (!stored?.token) {
            dispatch({ type: 'FINISH_RESTORE' });
            return;
        }

        // Trust the stored session for the first paint so the app doesn't stall
        // behind a network call, then confirm it against the server. A rejected
        // token trips the 401 handler above, which signs the user out — better
        // than letting them browse a shell where every action fails.
        dispatch({ type: 'RESTORE_TOKEN', payload: { user: stored.user, token: stored.token } });

        api.getProfile(stored.token)
            .then((fresh) => {
                // Signed out (or in as someone else) while this was in flight:
                // writing it back would silently sign the user in again.
                if (!isCurrentToken(stored.token)) return;
                const user = keepWelcomeSeen(fresh, stored.user, stored.token);
                storage.setJSON(AUTH_STORAGE_KEY, { user, token: stored.token });
                dispatch({ type: 'RESTORE_TOKEN', payload: { user, token: stored.token } });
            })
            .catch(() => {
                // 401 is already handled globally; anything else (offline, server
                // down) should leave the cached session alone.
            });
    }, []);

    const login = async (phone, password) => {
        dispatch({ type: 'SET_LOADING' });
        try {
            const result = await api.login(phone, password);
            if (!result?.user || !result?.token) {
                throw new Error('بيانات الدخول ناقصة من السيرفر');
            }
            storage.setJSON(AUTH_STORAGE_KEY, result);
            dispatch({ type: 'LOGIN_SUCCESS', payload: result });
            return result;
        } catch (error) {
            dispatch({ type: 'SET_ERROR', payload: error.message });
            throw error;
        }
    };

    const register = async (userData) => {
        dispatch({ type: 'SET_LOADING' });
        try {
            const result = await api.register(userData);
            if (!result?.user || !result?.token) {
                throw new Error('معرفناش نعمل الحساب، جرّب تاني');
            }
            storage.setJSON(AUTH_STORAGE_KEY, result);
            // A brand-new customer gets the welcome guide on their first page.
            if (result.user.role !== 'admin') welcomeGuide.open(result.user.id);
            dispatch({ type: 'LOGIN_SUCCESS', payload: result });
            return result;
        } catch (error) {
            dispatch({ type: 'SET_ERROR', payload: error.message });
            throw error;
        }
    };

    const logout = () => {
        storage.removeItem(AUTH_STORAGE_KEY);
        dispatch({ type: 'LOGOUT' });
        router.replace('/login');
    };

    // The API layer can't reach React state, so it calls back here when the
    // server rejects a token. There is no refresh token to trade in, so the
    // only recovery is a fresh sign-in.
    useEffect(() => {
        const forceReauth = () => {
            storage.removeItem(AUTH_STORAGE_KEY);
            // AppShell does the redirect. Doing it here as well raced with it,
            // and its bare /login sometimes won and dropped the explanation.
            dispatch({ type: 'LOGOUT', expired: true });
        };
        setUnauthorizedHandler(forceReauth);
        setSseUnauthorizedHandler(forceReauth);
        return () => {
            setUnauthorizedHandler(null);
            setSseUnauthorizedHandler(null);
        };
    }, []);

    // A tab left open says nothing to the server, so a deleted or suspended
    // account would sit there looking signed in. Check again whenever the user
    // comes back to it; a 401 trips the handler above. At most once a minute.
    useEffect(() => {
        if (!state.token) return;
        let lastCheck = Date.now();
        const recheck = () => {
            if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 60_000) return;
            lastCheck = Date.now();
            api.getProfile(state.token).catch(() => {});
        };
        document.addEventListener('visibilitychange', recheck);
        window.addEventListener('focus', recheck);
        return () => {
            document.removeEventListener('visibilitychange', recheck);
            window.removeEventListener('focus', recheck);
        };
    }, [state.token]);

    const updateProfile = async (updates, customToken = null) => {
        try {
            const activeToken = customToken || state.token;
            const updatedUser = await api.updateProfile(updates, activeToken);
            if (!isCurrentToken(state.token)) return updatedUser;
            storage.setJSON(AUTH_STORAGE_KEY, { user: updatedUser, token: state.token });
            dispatch({ type: 'UPDATE_PROFILE', payload: updates });
            return updatedUser;
        } catch (error) {
            dispatch({ type: 'SET_ERROR', payload: error.message });
            throw error;
        }
    };

    /** The welcome guide was closed: remember it here and on the server. */
    const markWelcomeSeen = () => {
        if (!state.token || !state.user || state.user.welcome_seen !== false) return;
        const user = { ...state.user, welcome_seen: true };
        storage.setJSON(AUTH_STORAGE_KEY, { user, token: state.token });
        dispatch({ type: 'UPDATE_PROFILE', payload: { welcome_seen: true } });
        // If this fails the guide may show once more next time; nothing worse.
        api.markWelcomeSeen(state.token).catch(() => {});
    };

    const refreshProfile = async () => {
        if (!state.token) return;
        try {
            const fresh = await api.getProfile(state.token);
            if (!isCurrentToken(state.token)) return fresh;
            const updatedUser = keepWelcomeSeen(fresh, state.user, state.token);
            storage.setJSON(AUTH_STORAGE_KEY, { user: updatedUser, token: state.token });
            dispatch({ type: 'RESTORE_TOKEN', payload: { user: updatedUser, token: state.token } });
            return updatedUser;
        } catch (error) {
            console.error('Refresh Profile Error:', error);
        }
    };

    return (
        <AuthContext.Provider
            value={{
                ...state,
                login,
                register,
                logout,
                updateProfile,
                refreshProfile,
                markWelcomeSeen,
                isAdmin: state.user?.role === 'admin',
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used within AuthProvider');
    return context;
};
