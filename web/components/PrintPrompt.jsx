'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import { useAuth } from '@/context/AuthContext';
import { useUI } from '@/context/UIContext';
import api from '@/lib/api';
import { PAPER_LABELS, TICKET_LABELS } from '@/lib/printers';
import { printOnPrinters } from '@/lib/printReceipt';
import { cx } from '@/lib/utils';

/**
 * Asks before anything prints: "تطبع الطلب؟", with the restaurant's printers
 * to tick. With no printers set up it sends the admin to set them up first,
 * since printing has nowhere to go until then.
 *
 *   const [askToPrint, printPrompt] = usePrintPrompt();
 *   await askToPrint(order, { title: 'الطلب اتقبل ✅' });  // resolves when done or skipped
 *   ...
 *   {printPrompt}
 */
export function usePrintPrompt() {
    const { token } = useAuth();
    const { toast } = useUI();
    const router = useRouter();

    const [state, setState] = useState(null); // { order, title, printers, picked, loading, error }
    const resolver = useRef(null);

    const close = useCallback(() => {
        setState(null);
        resolver.current?.();
        resolver.current = null;
    }, []);

    const ask = useCallback(
        (order, { title } = {}) => {
            resolver.current?.();
            setState({ order, title, printers: [], picked: {}, loading: true, error: '' });
            api.getAdminPrinters(token)
                .then(({ printers = [] }) =>
                    setState((s) =>
                        s && s.order === order
                            ? {
                                  ...s,
                                  loading: false,
                                  printers,
                                  picked: Object.fromEntries(printers.map((p) => [p.id, p.preselected !== false])),
                              }
                            : s
                    )
                )
                .catch((e) => setState((s) => (s && s.order === order ? { ...s, loading: false, error: e.message } : s)));
            return new Promise((resolve) => {
                resolver.current = resolve;
            });
        },
        [token]
    );

    const print = async () => {
        const chosen = state.printers.filter((p) => state.picked[p.id]);
        const { order } = state;
        close();
        // The dialogs open one after another; nothing here can undo the order.
        const failed = await printOnPrinters(order, chosen);
        if (failed) toast('الطباعة منفعتش على طابعة أو أكتر — دوس "طباعة" على الطلب وجرّب تاني', 'error');
    };

    const element = (
        <Modal open={Boolean(state)} onClose={close} title={state?.title || 'تطبع الطلب؟'}>
            {state && (
                <div className="flex flex-col gap-4" data-testid="print-prompt">
                    <p className="text-sm text-muted">
                        طلب <span dir="ltr">#{String(state.order.id).substring(0, 8)}</span> — تحب تطبعه دلوقتي؟
                    </p>

                    {state.loading ? (
                        <p className="py-4 text-center text-sm text-muted">بنجيب الطابعات...</p>
                    ) : state.error ? (
                        <p className="rounded-xl bg-error/10 p-3 text-sm text-error">{state.error}</p>
                    ) : state.printers.length === 0 ? (
                        <div className="rounded-2xl border border-star/40 bg-star/10 p-4 text-sm">
                            <p className="font-bold text-text">لسه مفيش طابعات متظبطة للمطعم 🖨️</p>
                            <p className="mt-1 text-[12px] text-muted">
                                ظبط الطابعات الأول (المطبخ، الكاشير...) وبعدها هنسألك تطبع على أنهي واحدة كل ما تقبل طلب.
                            </p>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {state.printers.map((p) => {
                                const on = Boolean(state.picked[p.id]);
                                return (
                                    <button
                                        key={p.id}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() =>
                                            setState((s) => ({ ...s, picked: { ...s.picked, [p.id]: !on } }))
                                        }
                                        className={cx(
                                            'flex items-center gap-3 rounded-xl border-[1.5px] p-3 text-start transition',
                                            on ? 'border-primary bg-primary/10' : 'border-border bg-background-light'
                                        )}
                                    >
                                        <Icon
                                            name={on ? 'checkbox' : 'square-outline'}
                                            size={22}
                                            className={on ? 'text-primary' : 'text-muted'}
                                        />
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-sm font-bold text-text">{p.name}</span>
                                            <span className="block text-[11px] text-muted">
                                                {TICKET_LABELS[p.ticket]} · {PAPER_LABELS[p.paper]}
                                                {p.copies > 1 ? ` · ${p.copies} نسخ` : ''}
                                            </span>
                                        </span>
                                    </button>
                                );
                            })}
                            <p className="text-[11px] text-muted">
                                هيفتحلك شاشة طباعة لكل طابعة، واسمها مكتوب فوق عشان تختار الطابعة الصح.
                            </p>
                        </div>
                    )}

                    <div className="flex gap-2">
                        {state.printers.length === 0 && !state.loading ? (
                            <Button
                                title="ظبط الطابعات"
                                onClick={() => {
                                    close();
                                    router.push('/admin/printers');
                                }}
                                className="flex-1"
                            />
                        ) : (
                            <Button
                                title="اطبع"
                                onClick={print}
                                disabled={state.loading || !state.printers.some((p) => state.picked[p.id])}
                                className="flex-1"
                            />
                        )}
                        <button
                            type="button"
                            onClick={close}
                            className="flex-1 rounded-xl border border-border py-3 text-sm font-bold text-text transition hover:border-primary"
                        >
                            لا، من غير طباعة
                        </button>
                    </div>
                </div>
            )}
        </Modal>
    );

    return [ask, element];
}
