import type { Metadata } from 'next';
import './globals.css';
import { DashboardProvider } from '@/context/DashboardContext';

export const metadata: Metadata = {
  title: 'Ambaraksa | Social Media Monitoring & Intelligence Platform',
  description:
    'Platform intelijen percakapan media sosial, analisis sentimen VADER-ID, deteksi buzzer, dan Social Network Analysis (SNA).',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#080d1a] dark:text-slate-100 transition-colors duration-200">
        <DashboardProvider>{children}</DashboardProvider>
      </body>
    </html>
  );
}
