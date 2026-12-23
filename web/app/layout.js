import { Cairo } from 'next/font/google';
import './globals.css';
import Providers from './providers';
import { themeBootScript } from '@/lib/themes';

const cairo = Cairo({
    variable: '--font-cairo',
    subsets: ['arabic', 'latin'],
    display: 'swap',
});

export const metadata = {
    title: 'بيتزا عزيز',
    description: 'بيتزا لذيذة وأكل شرقي — اطلب أونلاين من بيتزا عزيز بالزرقا',
};

export const viewport = {
    themeColor: '#1A1A2E',
    width: 'device-width',
    initialScale: 1,
};

export default function RootLayout({ children }) {
    return (
        // The boot script sets the theme's colours on <html> before React
        // hydrates, so its style attribute is expected to differ.
        <html lang="ar" dir="rtl" className={`${cairo.variable} h-full antialiased`} suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: themeBootScript() }} />
            </head>
            <body className="min-h-full font-sans">
                <Providers>{children}</Providers>
            </body>
        </html>
    );
}
