/**
 * SSE client for the backend's /events stream.
 *
 * Uses fetch + ReadableStream rather than EventSource because the endpoint
 * requires an Authorization header, which EventSource cannot send.
 */

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

/** Set by AuthContext; invoked when the stream rejects our token. */
let onUnauthorized = null;
export function setSseUnauthorizedHandler(handler) {
    onUnauthorized = handler;
}

/** The server's heartbeat interval (see /api/events). */
const HEARTBEAT = 25_000;
/** Silence after which a connection is treated as dead: two missed heartbeats. */
const STALE_AFTER = HEARTBEAT * 2 + 10_000;

class SSEClient {
    constructor() {
        this.listeners = {};   // event name -> handler[]
        this.token = null;
        this.controller = null;
        this.reconnectTimer = null;
        this.connected = false;
        this.hasConnected = false;
        this.lastActivity = 0;
        this.stale = false;
        this.watchdog = null;
    }

    /*
     * Dead-connection watchdog.
     *
     * The server writes a heartbeat every 25s. A phone that locks its screen or
     * a browser that freezes a background tab can leave the socket dead without
     * ever closing it: reader.read() just never returns, nothing reconnects, and
     * every update after that is silently lost. So when nothing at all has
     * arrived for STALE_AFTER, or the page is shown again after a quiet spell,
     * drop the connection and open a fresh one. Reconnecting emits 'resync',
     * which makes every screen refetch what it missed.
     */
    _startWatchdog() {
        if (this.watchdog || typeof window === 'undefined') return;
        const check = (graceMs) => {
            if (!this.token || !this.controller) return;
            if (Date.now() - this.lastActivity > graceMs) this._restart();
        };
        this.watchdog = setInterval(() => check(STALE_AFTER), 10_000);
        this._onVisible = () => {
            if (document.visibilityState === 'visible') check(HEARTBEAT + 5_000);
        };
        document.addEventListener('visibilitychange', this._onVisible);
        window.addEventListener('online', this._onVisible);
    }

    _stopWatchdog() {
        clearInterval(this.watchdog);
        this.watchdog = null;
        if (this._onVisible) {
            document.removeEventListener('visibilitychange', this._onVisible);
            window.removeEventListener('online', this._onVisible);
            this._onVisible = null;
        }
    }

    /** Abandon a connection that has gone quiet and reconnect at once. */
    _restart() {
        this.stale = true;
        this.controller?.abort();
    }

    /** Connect (or reconnect) using the provided JWT token. */
    connect(token) {
        this.token = token;
        this._clearReconnect();
        this._startWatchdog();
        this._openConnection();
    }

    /** Disconnect and stop any pending reconnect. */
    disconnect() {
        this.token = null;
        this.hasConnected = false;
        this._stopWatchdog();
        this._clearReconnect();
        if (this.controller) {
            this.controller.abort();
            this.controller = null;
        }
        this.connected = false;
    }

    /** Subscribe to an SSE event. Returns an unsubscribe function. */
    on(event, handler) {
        if (!this.listeners[event]) this.listeners[event] = [];
        this.listeners[event].push(handler);
        return () => this.off(event, handler);
    }

    off(event, handler) {
        if (this.listeners[event]) {
            this.listeners[event] = this.listeners[event].filter(h => h !== handler);
        }
    }

    _emit(event, data) {
        (this.listeners[event] || []).forEach(h => h(data));
    }

    async _openConnection() {
        if (!this.token || typeof window === 'undefined') return;

        const controller = new AbortController();
        this.controller = controller;
        this.stale = false;
        this.lastActivity = Date.now();
        let endedCleanly = false;

        try {
            const response = await fetch(`${BASE_URL}/events`, {
                headers: {
                    // Only CORS-safelisted headers plus Authorization. Sending
                    // Cache-Control here puts it in the preflight, and the
                    // server's allow-list does not include it — Safari then
                    // blocks the stream outright ("access control checks").
                    // The response already carries Cache-Control: no-cache.
                    Authorization: `Bearer ${this.token}`,
                    Accept: 'text/event-stream',
                },
                signal: controller.signal,
            });

            // A rejected token will be rejected identically on every retry, so
            // reconnecting would poll the server forever and never recover.
            // Stop, and let the app force a fresh sign-in.
            if (response.status === 401 || response.status === 403) {
                this.disconnect();
                onUnauthorized?.();
                return;
            }

            if (!response.ok || !response.body) throw new Error('SSE connection failed');

            const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
            let buffer = '';

            while (true) {
                const { value, done } = await reader.read();
                if (done) {
                    endedCleanly = true;
                    break;
                }
                // Heartbeats count: they are how a live connection proves it.
                this.lastActivity = Date.now();
                buffer += value;

                // SSE messages are separated by double newlines
                const parts = buffer.split('\n\n');
                buffer = parts.pop(); // keep the incomplete trailing part

                for (const part of parts) {
                    if (!part.trim() || part.startsWith(':')) continue; // heartbeat / comment
                    let event = 'message';
                    let data = null;

                    for (const line of part.split('\n')) {
                        if (line.startsWith('event:')) {
                            event = line.slice(6).trim();
                        } else if (line.startsWith('data:')) {
                            const raw = line.slice(5).trim();
                            try {
                                data = JSON.parse(raw);
                            } catch {
                                data = raw;
                            }
                        }
                    }

                    if (data !== null) {
                        // The account was suspended while this tab was open.
                        if (event === 'session_revoked') {
                            this.disconnect();
                            onUnauthorized?.();
                            return;
                        }
                        if (event === 'connected') {
                            this.connected = true;
                            // Anything sent while we were away is lost, so tell
                            // screens to refetch.
                            if (this.hasConnected) this._emit('resync', data);
                            this.hasConnected = true;
                        }
                        this._emit(event, data);
                    }
                }
            }
        } catch {
            // fall through to reconnect
        }

        this.connected = false;
        if (this.controller === controller) this.controller = null;
        // Aborted by the watchdog: reconnect straight away. Aborted by
        // disconnect(): token is gone, so nothing reconnects.
        if (this.token && (this.stale || !controller.signal.aborted)) {
            this._scheduleReconnect(this.stale ? 0 : endedCleanly ? 500 : 5000);
        }
    }

    // A clean end is routine: on Vercel the server closes every stream before the
    // function limit.
    _scheduleReconnect(delay) {
        this._clearReconnect();
        this.reconnectTimer = setTimeout(() => this._openConnection(), delay);
    }

    _clearReconnect() {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
    }
}

const sseClient = new SSEClient();
export default sseClient;
