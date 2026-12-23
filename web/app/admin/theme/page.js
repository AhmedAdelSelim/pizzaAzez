'use client';

import { useCallback, useState } from 'react';
import Icon from '@/components/Icon';
import LoadError from '@/components/LoadError';
import PageHeader from '@/components/PageHeader';
import PageLoading from '@/components/PageLoading';
import { useAuth } from '@/context/AuthContext';
import { useUI } from '@/context/UIContext';
import { useApiResource } from '@/hooks/useApiResource';
import api from '@/lib/api';
import { THEMES } from '@/lib/themes';
import { cx } from '@/lib/utils';

/**
 * Pick the customer site's colours. Applies to every customer page at once,
 * including pages already open; the admin dashboard keeps the classic look.
 */
export default function AdminThemePage() {
    const { token } = useAuth();
    const { alert, toast } = useUI();
    const fetchSettings = useCallback(() => api.getAdminStoreHours(token), [token]);
    const { data, loading, error, reload, setData } = useApiResource(fetchSettings, { enabled: Boolean(token) });
    const [savingId, setSavingId] = useState(null);

    const current = data?.status?.theme || 'classic';

    const choose = async (theme) => {
        if (theme.id === current || savingId) return;
        setSavingId(theme.id);
        try {
            const result = await api.setAdminTheme(theme.id, token);
            setData(result);
            toast(`الموقع بقى بثيم ${theme.name} ${theme.emoji}`, 'success');
        } catch (e) {
            alert('خطأ', e.message);
        } finally {
            setSavingId(null);
        }
    };

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader title="ثيم الموقع" backHref="/admin" />
            {error ? (
                <LoadError message={error} onRetry={reload} />
            ) : loading || !data ? (
                <PageLoading />
            ) : (
                <div className="flex flex-col gap-4 p-5">
                    <p className="text-xs leading-5 text-muted">
                        الثيم بيتغير عند كل العملاء على طول، حتى اللي فاتحين الموقع دلوقتي. لوحة الإدارة بتفضل بالشكل
                        الكلاسيك.
                    </p>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {THEMES.map((theme) => (
                            <ThemeCard
                                key={theme.id}
                                theme={theme}
                                selected={theme.id === current}
                                saving={savingId === theme.id}
                                onSelect={() => choose(theme)}
                            />
                        ))}
                    </div>
                </div>
            )}
        </main>
    );
}

/** A miniature of the customer site painted in the theme's colours. */
function ThemeCard({ theme, selected, saving, onSelect }) {
    const c = theme.colors;
    return (
        <button
            type="button"
            onClick={onSelect}
            aria-pressed={selected}
            data-testid={`theme-${theme.id}`}
            className={cx(
                'overflow-hidden rounded-2xl border-2 text-start transition active:scale-[0.98]',
                selected ? 'border-primary shadow-lg-soft' : 'border-border hover:border-muted'
            )}
        >
            <div className="flex flex-col gap-2 p-3" style={{ background: c.background }}>
                <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold" style={{ color: c.primary }}>
                        بيتزا عزيز
                    </span>
                    <span className="size-6 rounded-full" style={{ background: c['surface-light'] }} />
                </div>
                <div
                    className="rounded-xl p-3 text-[11px] font-bold text-white"
                    style={{ background: `linear-gradient(135deg, ${c.primary}, ${c['primary-dark']})` }}
                >
                    بيتزا طازجة 🍕
                </div>
                <div className="grid grid-cols-2 gap-2">
                    {[0, 1].map((i) => (
                        <div
                            key={i}
                            className="rounded-lg p-2"
                            style={{ background: c.surface, border: `1px solid ${c.border}` }}
                        >
                            <div className="mb-1.5 h-8 rounded-md" style={{ background: c['surface-light'] }} />
                            <div className="mb-1 h-1.5 w-3/4 rounded" style={{ background: c['text-secondary'] }} />
                            <div className="h-1.5 w-1/2 rounded" style={{ background: c.secondary }} />
                        </div>
                    ))}
                </div>
                <div className="rounded-lg py-1.5 text-center text-[11px] font-bold text-white" style={{ background: c.primary }}>
                    أضف للسلة
                </div>
            </div>
            <div className="flex items-center gap-2 bg-surface px-3 py-2.5">
                <span className="text-xl" aria-hidden>
                    {theme.emoji}
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-text">{theme.name}</span>
                    <span className="block text-[11px] text-muted">{theme.description}</span>
                </span>
                {saving ? (
                    <span className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                ) : selected ? (
                    <Icon name="checkmark-circle" size={22} className="text-primary" />
                ) : null}
            </div>
        </button>
    );
}
