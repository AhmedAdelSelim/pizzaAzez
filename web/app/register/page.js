'use client';

import { useState } from 'react';
import Link from 'next/link';
import AuthBackdrop from '@/components/AuthBackdrop';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import Logo from '@/components/Logo';
import { useAuth } from '@/context/AuthContext';
import { useClientSnapshot } from '@/lib/localStore';
import { MIN_BIRTHDAY, USERNAME_PATTERN, englishDigits, todayISO } from '@/lib/utils';

function readRefParam() {
    try {
        return (new URLSearchParams(window.location.search).get('ref') || '').toUpperCase().slice(0, 12);
    } catch {
        return '';
    }
}

export default function RegisterPage() {
    const { register, error, isLoading } = useAuth();
    // Resolved on the client so the server-rendered `max` can't disagree with
    // the browser's date and trip a hydration warning.
    const today = useClientSnapshot(todayISO, '');
    // A shared link (/register?ref=AZ7K2Q9P) fills in the friend's code.
    const codeFromLink = useClientSnapshot(readRefParam, '');
    const [form, setForm] = useState({
        name: '',
        username: '',
        phone: '',
        email: '',
        address: '',
        birthday: '',
        password: '',
        // null until typed in, so the code from a shared link shows instead.
        referralCode: null,
    });
    const referralCode = form.referralCode ?? codeFromLink;
    const [showPassword, setShowPassword] = useState(false);
    const [localError, setLocalError] = useState('');

    // The phone keeps English digits only, converting Arabic ones as they're typed.
    const set = (key) => (e) => {
        const value =
            key === 'phone'
                ? englishDigits(e.target.value)
                : key === 'referralCode'
                  ? englishDigits(e.target.value).toUpperCase().replace(/\s+/g, '')
                  : e.target.value;
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const fields = [
        { key: 'name', icon: 'person-outline', placeholder: 'الاسم الكامل', type: 'text', autoComplete: 'name' },
        // Any language: Arabic or English letters, digits, spaces, _ and .
        {
            key: 'username',
            icon: 'text-outline',
            placeholder: 'اسم المستخدم (عربي أو إنجليزي)',
            type: 'text',
            autoComplete: 'username',
        },
        {
            key: 'phone',
            icon: 'call-outline',
            placeholder: 'رقم التليفون (أرقام إنجليزي)',
            type: 'tel',
            autoComplete: 'tel',
            inputMode: 'numeric',
        },
        { key: 'email', icon: 'mail-outline', placeholder: 'الإيميل (اختياري)', type: 'email', autoComplete: 'email' },
        { key: 'address', icon: 'location-outline', placeholder: 'عنوان التوصيل', type: 'text', autoComplete: 'street-address' },
        // A date input ignores `placeholder`, so it carries a visible label instead.
        { key: 'birthday', icon: 'gift-outline', label: 'تاريخ الميلاد (اختياري)', type: 'date' },
        {
            key: 'referralCode',
            icon: 'people-outline',
            placeholder: 'كود صاحبك لو معاك (اختياري) — وخد 500 نقطة',
            type: 'text',
            autoComplete: 'off',
            dir: 'ltr',
        },
    ];

    const handleRegister = async (e) => {
        e.preventDefault();
        setLocalError('');
        if (!form.name.trim()) return setLocalError('اكتب الاسم');
        if (!form.username.trim()) return setLocalError('اكتب اسم المستخدم');
        // Mirrors the server rule so the user is told before a round trip.
        if (!USERNAME_PATTERN.test(form.username.trim().replace(/\s+/g, ' '))) {
            return setLocalError(
                'اسم المستخدم من ٣ لـ٢٠ خانة: حروف (عربي أو إنجليزي) وأرقام و _ . بس'
            );
        }
        if (!form.phone.trim()) return setLocalError('اكتب رقم التليفون');
        if (!/^[0-9]{8,15}$/.test(form.phone)) {
            return setLocalError('رقم التليفون لازم يكون أرقام إنجليزي بس (0-9)');
        }
        if (!form.password.trim()) return setLocalError('اكتب كلمة السر');
        if (form.password.length < 6) return setLocalError('كلمة السر لازم تكون ٦ حروف على الأقل');

        try {
            await register({
                name: form.name.trim(),
                username: form.username.trim(),
                email: form.email.trim(),
                password: form.password,
                phone: form.phone.trim(),
                address: form.address.trim(),
                birthday: form.birthday.trim() || null,
                referralCode: referralCode.trim() || undefined,
            });
        } catch (err) {
            setLocalError(err.message);
        }
    };

    return (
        <main className="relative flex flex-1 flex-col px-6 py-8">
            <AuthBackdrop />

            <div className="rise-in mb-8 mt-4 flex flex-col items-center">
                <Logo size={104} />
                <h1 className="rise-in mt-3 text-2xl font-extrabold text-text" style={{ '--d': '150ms' }}>
                    انضم لبيتزا عزيز
                </h1>
                <p className="rise-in text-xs text-text-secondary" style={{ '--d': '210ms' }}>
                    اعمل حسابك وابدأ اطلب
                </p>
            </div>

            <form
                onSubmit={handleRegister}
                className="rise-in rounded-3xl border border-border/60 bg-surface/85 p-6 shadow-lg-soft backdrop-blur-xl"
                style={{ '--d': '80ms' }}
            >
                {(localError || error) && (
                    <div
                        // Keyed on the message so a repeat of the same failure
                        // remounts and shakes again rather than sitting still.
                        key={localError || error}
                        className="animate-shake mb-4 flex items-center gap-2 rounded-lg bg-error/10 p-3"
                    >
                        <Icon name="alert-circle" size={18} className="text-error" />
                        <span className="flex-1 text-xs font-medium text-error">
                            {localError || error}
                        </span>
                    </div>
                )}

                <div className="mb-6 flex flex-col gap-3">
                    {fields.map((field, i) => (
                        <label
                            key={field.key}
                            className="rise-in flex items-center gap-3 rounded-xl border border-border bg-background-light px-4 py-3.5 transition duration-200 focus-within:border-primary focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-primary)_14%,transparent)] focus-within:-translate-y-0.5"
                            // 55ms apart: enough to read as a cascade, short
                            // enough that the last field is in under half a second.
                            style={{ '--d': `${240 + i * 55}ms` }}
                        >
                            <Icon name={field.icon} size={20} className="text-muted" />
                            {field.label && (
                                <span className="shrink-0 text-sm text-muted">{field.label}</span>
                            )}
                            <input
                                type={field.type}
                                autoComplete={field.autoComplete}
                                inputMode={field.inputMode}
                                dir={field.dir || (field.type === 'date' ? 'ltr' : undefined)}
                                max={field.type === 'date' ? today || undefined : undefined}
                                min={field.type === 'date' ? MIN_BIRTHDAY : undefined}
                                className="min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-muted"
                                placeholder={field.placeholder}
                                value={field.key === 'referralCode' ? referralCode : form[field.key]}
                                onChange={set(field.key)}
                            />
                        </label>
                    ))}

                    <label
                        className="rise-in flex items-center gap-3 rounded-xl border border-border bg-background-light px-4 py-3.5 transition duration-200 focus-within:border-primary focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-primary)_14%,transparent)] focus-within:-translate-y-0.5"
                        style={{ '--d': `${240 + fields.length * 55}ms` }}
                    >
                        <Icon name="lock-closed-outline" size={20} className="text-muted" />
                        <input
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            className="min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-muted"
                            placeholder="كلمة السر (٦ حروف على الأقل)"
                            value={form.password}
                            onChange={set('password')}
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'اخفي كلمة السر' : 'اظهر كلمة السر'}
                        >
                            <Icon
                                name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                                size={20}
                                className="text-muted"
                            />
                        </button>
                    </label>
                </div>

                <div
                    className="rise-in relative mb-5 overflow-hidden rounded-xl"
                    style={{ '--d': `${300 + fields.length * 55}ms` }}
                >
                    <Button type="submit" title="اعمل حساب" loading={isLoading} size="large" />
                    {!isLoading && (
                        <span
                            aria-hidden="true"
                            className="animate-shine pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                        />
                    )}
                </div>

                <p
                    className="rise-in text-center text-sm text-muted"
                    style={{ '--d': `${350 + fields.length * 55}ms` }}
                >
                    عندك حساب؟{' '}
                    <Link href="/login" className="font-bold text-primary">
                        تسجيل الدخول
                    </Link>
                </p>
            </form>
        </main>
    );
}
