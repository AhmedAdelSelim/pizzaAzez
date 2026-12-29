'use client';

import { useState } from 'react';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { useUI } from '@/context/UIContext';
import api from '@/lib/api';

export default function AdminBroadcastPage() {
    const { token } = useAuth();
    const { alert, toast } = useUI();
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [sending, setSending] = useState(false);

    const send = async () => {
        if (!title.trim() || !body.trim()) {
            alert('تنبيه', 'اكتب العنوان والمحتوى');
            return;
        }
        setSending(true);
        try {
            const result = await api.broadcastNotification(title.trim(), body.trim(), token);
            setTitle('');
            setBody('');
            toast(`الإشعار اتبعت لـ ${result.sent} مستخدم`, 'success');
        } catch (error) {
            alert('خطأ', error.message);
        } finally {
            setSending(false);
        }
    };

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader title="إشعار جماعي" backHref="/admin" />
            <div className="w-full max-w-xl p-5">
                <p className="mb-4 text-sm text-muted">ابعت إشعار لكل المستخدمين</p>
                <input
                    className="az-input mb-3"
                    placeholder="عنوان الإشعار"
                    aria-label="عنوان الإشعار"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                />
                <textarea
                    className="az-input mb-4 min-h-28 resize-y"
                    placeholder="محتوى الإشعار"
                    aria-label="محتوى الإشعار"
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                />
                <Button
                    title="ابعت للكل"
                    onClick={send}
                    loading={sending}
                    icon={<Icon name="send-outline" size={18} />}
                />
            </div>
        </main>
    );
}
