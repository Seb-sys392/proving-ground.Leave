import { Inter, Inter_Tight } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--f-inter', display: 'swap' });
const tight = Inter_Tight({ subsets: ['latin'], variable: '--f-tight', weight: ['500', '600', '700'], display: 'swap' });

export const metadata = {
  title: { default: 'Proving Ground', template: '%s · Proving Ground' },
  description: 'Drive, race and learn vehicle engineering on real physics: engines, suspension, bypass shocks and tyres.',
};
export const viewport = { themeColor: '#0d0f11', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${tight.variable}`}>
      <body>{children}</body>
    </html>
  );
}
