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
import { THEMES, THEME_PREVIEW_PARAM, themeById } from '@/lib/themes';
import { cx } from '@/lib/utils';
import ThemeDecor from '@/components/ThemeDecor';

const FILTERS = [
    { id: 'all', label: 'الكل' },
    { id: 'dark', label: '🌙 غامق' },
    { id: 'light', label: '☀️ فاتح' },
];

/**
 * Pick the customer site's colours: tap a theme to see it large, try it on the
 * real site in your own tab, then apply it for everyone. Customers' open pages
 * switch live; the admin dashboard keeps the classic look.
 */
export default function AdminThemePage() {
    const { token } = useAuth();
    const { alert, confirm, toast } = useUI();
    const fetchSettings = useCallback(() => api.getAdminStoreHours(token), [token]);
    const { data, loading, error, reload, setData } = useApiResource(fetchSettings, { enabled: Boolean(token) });

    // The theme the admin chose; during Ramadan the site may be showing the
    // Ramadan theme on top of it (status.theme) when the automatic switch is on.
    const applied = data?.status?.baseTheme || data?.status?.theme || 'classic';
    const showing = data?.status?.theme || applied;
    const autoRamadan = Boolean(data?.status?.autoRamadan);
    const [savingAuto, setSavingAuto] = useState(false);

    const toggleAutoRamadan = async () => {
        setSavingAuto(true);
        try {
            const result = await api.setAdminAutoRamadan(!autoRamadan, token);
            setData(result);
            toast(
                result.status.autoRamadan ? 'ثيم رمضان هيشتغل لوحده في رمضان 🌙' : 'وقفنا التبديل الأوتوماتيك لرمضان',
                'success'
            );
        } catch (e) {
            alert('خطأ', e.message);
        } finally {
            setSavingAuto(false);
        }
    };
    const [selectedId, setSelectedId] = useState(null);
    const [filter, setFilter] = useState('all');
    const [saving, setSaving] = useState(false);

    const selected = themeById(selectedId || applied);
    const visible = THEMES.filter((t) => filter === 'all' || t.mode === filter);

    const apply = async () => {
        if (selected.id === applied || saving) return;
        const ok = await confirm(
            `تطبيق ثيم ${selected.name}`,
            'الألوان هتتغير عند كل العملاء على طول، حتى اللي فاتحين الموقع دلوقتي.',
            { confirmText: 'طبّق' }
        );
        if (!ok) return;
        setSaving(true);
        try {
            const result = await api.setAdminTheme(selected.id, token);
            setData(result);
            toast(`الموقع بقى بثيم ${selected.name} ${selected.emoji}`, 'success');
        } catch (e) {
            alert('خطأ', e.message);
        } finally {
            setSaving(false);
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
                <div className="flex flex-col gap-5 p-5">
                    <p className="text-xs leading-5 text-muted">
                        دوس على أي ثيم تشوفه كبير، جرّبه على الموقع الحقيقي من عندك بس، وبعدين طبّقه على كل العملاء.
                        لوحة الإدارة بتفضل بالشكل الكلاسيك.
                    </p>

                    {/* Automatic Ramadan theme */}
                    <button
                        type="button"
                        aria-pressed={autoRamadan}
                        disabled={savingAuto}
                        onClick={toggleAutoRamadan}
                        data-testid="auto-ramadan"
                        className={cx(
                            'flex items-center gap-3 rounded-2xl border-[1.5px] p-4 text-start transition disabled:opacity-60',
                            autoRamadan ? 'border-star/60 bg-star/10' : 'border-border bg-surface'
                        )}
                    >
                        <Icon
                            name={autoRamadan ? 'checkbox' : 'square-outline'}
                            size={24}
                            className={autoRamadan ? 'text-star' : 'text-muted'}
                        />
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-text">🌙 ثيم رمضان أوتوماتيك</span>
                            <span className="block text-[11px] leading-5 text-muted">
                                الموقع يلبس ثيم رمضان لوحده من أول يوم في رمضان لحد تالت يوم العيد، وبعدها يرجع للثيم
                                اللي إنت مختاره. (حسب التقويم الهجري — ممكن يفرق يوم عن الرؤية)
                            </span>
                        </span>
                    </button>
                    {showing !== applied && (
                        <p className="-mt-2 rounded-xl bg-star/10 px-3 py-2 text-[11px] font-semibold text-star">
                            ثيم رمضان شغال دلوقتي عند العملاء، وبعد العيد هيرجع لثيم {themeById(applied).name}.
                        </p>
                    )}

                    {/* Large preview of the selected theme */}
                    <section className="overflow-hidden rounded-3xl border border-border bg-surface shadow-lg-soft">
                        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
                            <span className="text-2xl" aria-hidden>
                                {selected.emoji}
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-extrabold text-text">{selected.name}</p>
                                <p className="text-[11px] text-muted">{selected.description}</p>
                            </div>
                            <span
                                className={cx(
                                    'rounded-full px-2.5 py-1 text-[10px] font-bold',
                                    selected.mode === 'light' ? 'bg-star/20 text-star' : 'bg-surface-light text-text-secondary'
                                )}
                            >
                                {selected.mode === 'light' ? '☀️ فاتح' : '🌙 غامق'}
                            </span>
                        </div>

                        <SitePreview theme={selected} />

                        <div className="flex flex-wrap gap-2 border-t border-border p-3">
                            <button
                                type="button"
                                onClick={apply}
                                disabled={selected.id === applied || saving}
                                data-testid="apply-theme"
                                className="flex min-w-[9rem] flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                            >
                                {saving ? (
                                    <span className="size-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                ) : (
                                    <Icon name={selected.id === applied ? 'checkmark-circle' : 'color-palette-outline'} size={18} />
                                )}
                                {selected.id === applied ? 'ده الثيم المطبّق دلوقتي' : 'طبّق على كل العملاء'}
                            </button>
                            <a
                                href={`/?${THEME_PREVIEW_PARAM}=${selected.id}`}
                                target="_blank"
                                rel="noopener"
                                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-surface-light px-4 py-3 text-sm font-bold text-text transition hover:border-muted active:scale-[0.98]"
                            >
                                <Icon name="eye-outline" size={18} />
                                جرّبه على الموقع
                            </a>
                        </div>
                    </section>

                    {/* Filter */}
                    <div className="flex gap-2" role="tablist">
                        {FILTERS.map((f) => (
                            <button
                                key={f.id}
                                type="button"
                                role="tab"
                                aria-selected={filter === f.id}
                                onClick={() => setFilter(f.id)}
                                className={cx(
                                    'rounded-full px-4 py-2 text-xs font-bold transition',
                                    filter === f.id ? 'bg-primary text-white' : 'bg-surface text-muted hover:text-text'
                                )}
                            >
                                {f.label}
                            </button>
                        ))}
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {visible.map((theme) => (
                            <ThemeSwatch
                                key={theme.id}
                                theme={theme}
                                selected={theme.id === selected.id}
                                applied={theme.id === applied}
                                onSelect={() => setSelectedId(theme.id)}
                            />
                        ))}
                    </div>
                </div>
            )}
        </main>
    );
}

/** A compact card: the theme's palette as stripes, its name, and status. */
function ThemeSwatch({ theme, selected, applied, onSelect }) {
    const c = theme.colors;
    return (
        <button
            type="button"
            onClick={onSelect}
            aria-pressed={selected}
            data-testid={`theme-${theme.id}`}
            className={cx(
                'relative overflow-hidden rounded-2xl border-2 text-start transition active:scale-[0.97]',
                selected ? 'border-primary shadow-lg-soft' : 'border-border hover:border-muted'
            )}
        >
            <div className="flex h-16 items-end gap-1.5 p-2.5" style={{ background: c.background }}>
                <span className="h-full flex-1 rounded-lg" style={{ background: c.surface, border: `1px solid ${c.border}` }} />
                <span className="flex h-full w-5 flex-col gap-1">
                    <span className="flex-1 rounded-md" style={{ background: c.primary }} />
                    <span className="flex-1 rounded-md" style={{ background: c.secondary }} />
                    <span className="flex-1 rounded-md" style={{ background: c.accent }} />
                </span>
            </div>
            <div className="flex items-center gap-1.5 bg-surface px-2.5 py-2">
                <span aria-hidden>{theme.emoji}</span>
                <span className="min-w-0 flex-1 truncate text-xs font-bold text-text">{theme.name}</span>
                {theme.mode === 'light' && (
                    <span className="text-[10px]" aria-label="فاتح">
                        ☀️
                    </span>
                )}
            </div>
            {applied && (
                <span className="absolute end-1.5 top-1.5 rounded-full bg-success px-2 py-0.5 text-[9px] font-bold text-white shadow">
                    مطبّق
                </span>
            )}
        </button>
    );
}

/** The customer home screen in miniature, painted with the theme's colours. */
function SitePreview({ theme }) {
    const c = theme.colors;
    const edge = `color-mix(in srgb, ${c.ink} 10%, transparent)`;
    return (
        <div style={{ background: c.background, color: c.text, colorScheme: theme.mode }}>
            {/* The theme's own top decoration (no fixed backdrop: it would cover this page). */}
            <div className="mx-auto max-w-sm">
                <ThemeDecor theme={theme.id} backdrop={false} />
            </div>
            <div className="mx-auto flex max-w-sm flex-col gap-3 p-4">
                {/* header */}
                <div className="flex items-center justify-between">
                    <div>
                        <p className="text-[10px]" style={{ color: c.muted }}>
                            أهلاً بيك 👋
                        </p>
                        <p className="text-sm font-extrabold" style={{ color: c.text }}>
                            جعان؟ اطلب دلوقتي
                        </p>
                    </div>
                    <span
                        className="bg-clip-text text-sm font-extrabold tracking-widest text-transparent"
                        style={{ backgroundImage: `linear-gradient(to left, ${c.secondary}, ${c.star}, ${c.primary})` }}
                    >
                        PIZZA AZIZ
                    </span>
                </div>

                {/* search */}
                <div
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-[11px]"
                    style={{ background: c.surface, border: `1px solid ${edge}`, color: c.muted }}
                >
                    🔍 بتدوّر على إيه؟
                </div>

                {/* banner */}
                <div
                    className="flex items-center justify-between rounded-2xl p-3.5 text-white"
                    style={{ background: `linear-gradient(135deg, ${c.primary}, ${c['primary-dark']})` }}
                >
                    <div>
                        <p className="text-[10px] opacity-80">يومياً من الفرن 🍕</p>
                        <p className="text-base font-extrabold">بيتزا طازجة</p>
                        <span className="mt-1.5 inline-block rounded-lg bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                            اطلب دلوقتي
                        </span>
                    </div>
                    <span className="text-4xl" aria-hidden>
                        🍕
                    </span>
                </div>

                {/* categories */}
                <div className="flex gap-2">
                    {['🍕 بيتزا', '🥧 فطير', '🍫 حلو'].map((label, i) => (
                        <span
                            key={label}
                            className="rounded-full px-3 py-1 text-[10px] font-bold"
                            style={
                                i === 0
                                    ? { background: c.primary, color: '#fff' }
                                    : { background: c.surface, color: c['text-secondary'], border: `1px solid ${edge}` }
                            }
                        >
                            {label}
                        </span>
                    ))}
                </div>

                {/* food cards */}
                <div className="grid grid-cols-2 gap-2.5">
                    {[
                        ['🍕', 'مارجريتا', '120'],
                        ['🥧', 'فطيرة لحمة', '95'],
                    ].map(([emoji, name, price]) => (
                        <div
                            key={name}
                            className="overflow-hidden rounded-xl"
                            style={{ background: c.surface, border: `1px solid ${c.border}` }}
                        >
                            <div
                                className="grid h-14 place-items-center text-2xl"
                                style={{ background: `radial-gradient(circle at 50% 40%, ${c['surface-light']}, ${c.surface})` }}
                            >
                                {emoji}
                            </div>
                            <div className="p-2">
                                <p className="text-[11px] font-bold" style={{ color: c.text }}>
                                    {name}
                                </p>
                                <div className="mt-1 flex items-center justify-between">
                                    <span className="text-[11px] font-extrabold" style={{ color: c.secondary }}>
                                        {price} ج.م
                                    </span>
                                    <span className="text-[10px]" style={{ color: c.star }}>
                                        ★ 4.8
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* cart bar + tabs */}
                <div
                    className="flex items-center justify-between rounded-xl px-3 py-2.5 text-[11px] font-bold text-white"
                    style={{ background: c.primary }}
                >
                    <span>🛒 السلة (٢)</span>
                    <span>215 ج.م</span>
                </div>
                <div
                    className="flex justify-around rounded-xl py-2 text-[10px]"
                    style={{ background: c.surface, borderTop: `1px solid ${edge}`, color: c.muted }}
                >
                    <span style={{ color: c.primary }}>🏠 الرئيسية</span>
                    <span>📋 طلباتي</span>
                    <span style={{ color: c.accent }}>✓ اتوصّل</span>
                    <span>👤 حسابي</span>
                </div>
            </div>
        </div>
    );
}
