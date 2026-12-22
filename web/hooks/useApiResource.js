'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Loads a resource on mount and exposes a manual `reload` for refresh buttons,
 * live updates and post-mutation refetches.
 *
 * - `loading` is true only until the first load settles. Later reloads keep the
 *   current data on screen and set `refreshing` instead, so a live update or a
 *   30-second poll never blanks a list the user is reading (or scrolls it).
 * - `error` is set when nothing could be loaded at all, so a page can show
 *   <LoadError onRetry={reload}> instead of an empty list. A failed background
 *   refresh keeps the data already shown and only reaches `onError`.
 *
 * `fetcher` must be stable (wrap it in `useCallback`). Pass `enabled: false`
 * to hold off until a dependency such as the auth token is available.
 */
export function useApiResource(fetcher, { enabled = true, initialData = null, onError } = {}) {
    const [data, setData] = useState(initialData);
    const [loading, setLoading] = useState(enabled);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const loadedRef = useRef(false);
    const onErrorRef = useRef(onError);

    useEffect(() => {
        onErrorRef.current = onError;
    });

    // Kicked off in a microtask so nothing updates state synchronously when an
    // effect calls this.
    const run = useCallback(() => {
        if (!enabled) return Promise.resolve();
        return Promise.resolve()
            .then(fetcher)
            .then((result) => {
                loadedRef.current = true;
                setData(result);
                setError(null);
            })
            .catch((err) => {
                if (!loadedRef.current) setError(err?.message || 'حصلت مشكلة مش متوقعة');
                onErrorRef.current?.(err);
            })
            .finally(() => {
                setLoading(false);
                setRefreshing(false);
            });
    }, [fetcher, enabled]);

    useEffect(() => {
        run();
    }, [run]);

    const reload = useCallback(() => {
        if (loadedRef.current) {
            setRefreshing(true);
        } else {
            // Retrying after a failed first load: back to the spinner.
            setError(null);
            setLoading(true);
        }
        return run();
    }, [run]);

    return { data, loading, refreshing, error, reload, setData };
}
