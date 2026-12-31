'use client';

import ReactDOM from 'react-dom';
import AppShell from '@/components/AppShell';
import SplashScreen from '@/components/SplashScreen';
import { AuthProvider } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';
import { MenuProvider } from '@/context/MenuContext';
import { SSEProvider } from '@/context/SSEContext';
import { UIProvider } from '@/context/UIContext';

const API_ORIGIN = (() => {
    try {
        return new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api').origin;
    } catch {
        return null;
    }
})();

export default function Providers({ children }) {
    // Open the connections every page needs before the first request asks.
    if (API_ORIGIN) ReactDOM.preconnect(API_ORIGIN, { crossOrigin: 'anonymous' });
    ReactDOM.preconnect('https://res.cloudinary.com');
    return (
        <UIProvider>
            <AuthProvider>
                <SplashScreen />
                <SSEProvider>
                    <MenuProvider>
                        <CartProvider>
                            <AppShell>{children}</AppShell>
                        </CartProvider>
                    </MenuProvider>
                </SSEProvider>
            </AuthProvider>
        </UIProvider>
    );
}
