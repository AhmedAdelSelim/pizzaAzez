'use client';

import { useState } from 'react';
import Button from './Button';
import EmptyState from './EmptyState';
import Icon from './Icon';

/**
 * What a page shows when its data could not be loaded. Kept apart from the
 * page's "nothing here yet" state on purpose: a failed request must never read
 * as "you have no orders" or "this item does not exist".
 */
const DEFAULT_MESSAGE = 'تحقق من اتصالك بالإنترنت ثم حاول مرة أخرى.';

// The API's own messages are written for customers, in Arabic. Anything else
// (a crashed server's stack text, a proxy's error page) is not shown.
const friendly = (message) => (message && /[\u0600-\u06FF]/.test(message) ? message : DEFAULT_MESSAGE);

export default function LoadError({ message, onRetry, title = 'تعذر تحميل البيانات' }) {
    const [retrying, setRetrying] = useState(false);

    const retry = async () => {
        setRetrying(true);
        try {
            await onRetry();
        } finally {
            setRetrying(false);
        }
    };

    return (
        <div data-testid="load-error" className="flex flex-1 flex-col">
            <EmptyState
                icon="wifi-outline"
                title={title}
                message={friendly(message)}
                action={
                    onRetry && (
                        <Button icon={<Icon name="refresh-outline" size={18} className="ml-2" />} loading={retrying} onClick={retry}>
                            إعادة المحاولة
                        </Button>
                    )
                }
            />
        </div>
    );
}
