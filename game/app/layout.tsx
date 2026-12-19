import type { Metadata } from 'next';
import { Lilita_One, Nunito } from 'next/font/google';
import '../styles/globals.css';
import { AppProviders } from '@/components/providers/AppProviders';

const lilitaOne = Lilita_One({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-lilita-one',
  display: 'swap',
});

const nunito = Nunito({
  weight: ['600', '700', '800'],
  subsets: ['latin'],
  variable: '--font-nunito',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Trailmates Online',
  description:
    'Real-time online multiplayer 2D adventure. Collect coins, steal loot, team up with friends, climb Ranked tiers, and customize your Trailmate.',
  openGraph: {
    title: 'Trailmates Online',
    description:
      'Real-time online multiplayer 2D adventure. Collect coins, steal loot, team up with friends, climb Ranked tiers, and customize your Trailmate.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Trailmates Online',
    description:
      'Real-time online multiplayer 2D adventure. Collect coins, steal loot, team up with friends, climb Ranked tiers, and customize your Trailmate.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${lilitaOne.variable} ${nunito.variable}`}>
      <body suppressHydrationWarning className="min-h-screen antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
