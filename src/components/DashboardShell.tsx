'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Bot,
  Calendar,
  Database,
  FileText,
  Filter,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Moon,
  Network,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useDashboard } from '@/context/DashboardContext';
import type { DateRangePreset, PlatformType, SentimentType } from '@/types/database';
import { AddProjectModal } from './AddProjectModal';

const NAV_ITEMS = [
  {
    href: '/dashboard',
    matchPaths: ['/dashboard'],
    label: 'Overview (Brand24 View)',
    shortLabel: 'Overview',
    icon: LayoutDashboard,
  },
  {
    href: '/network',
    matchPaths: ['/network', '/dashboard/network'],
    label: 'Network Map (SNA View)',
    shortLabel: 'Network Map',
    icon: Network,
  },
  {
    href: '/dashboard/mentions',
    matchPaths: ['/dashboard/mentions'],
    label: 'Mentions Feed',
    shortLabel: 'Mentions Feed',
    icon: MessageSquareText,
  },
  {
    href: '/influencers',
    matchPaths: ['/influencers', '/dashboard/influencers'],
    label: 'Influencers & Bots',
    shortLabel: 'Influencers & Bots',
    icon: Bot,
  },
  {
    href: '/reports',
    matchPaths: ['/reports'],
    label: 'Executive Reports',
    shortLabel: 'Reports',
    icon: FileText,
  },
  {
    href: '/settings',
    matchPaths: ['/settings', '/dashboard/settings'],
    label: 'Project Settings',
    shortLabel: 'Project Settings',
    icon: Settings,
  },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [crawlMaxTweets, setCrawlMaxTweets] = useState<number>(500);

  const {
    mode,
    supabaseError,
    seeding,
    crawling,
    projects,
    filters,
    theme,
    toggleTheme,
    setProjectId,
    setDateRange,
    setPlatform,
    setSentiment,
    setSearchQuery,
    loadSampleData,
    crawlLiveData,
    toastMessage,
  } = useDashboard();

  const handleLoadSeed = async () => {
    await loadSampleData();
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#080d1a] dark:text-slate-100 print:block print:bg-white print:text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-68 flex-col border-r border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0c1324] transition-transform duration-200 lg:static lg:translate-x-0 print:hidden ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800/80">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-lg shadow-sky-500/20">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-wide text-slate-900 dark:text-white">
                AMBARAKSA
              </div>
              <div className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                Social Intelligence
              </div>
            </div>
          </Link>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Brand24-style Add New Project CTA */}
        <div className="px-4 pt-4">
          <button
            onClick={() => {
              setMobileMenuOpen(false);
              setAddProjectOpen(true);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-500/20 hover:bg-emerald-400 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add new project
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Intelligence Modules
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/dashboard'
                ? pathname === '/dashboard'
                : item.matchPaths.some((p) => pathname.startsWith(p));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? 'bg-sky-500/12 text-sky-600 ring-1 ring-sky-500/30 dark:bg-sky-500/15 dark:text-sky-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Footer: DB Status & Quick Seed */}
        <div className="border-t border-slate-200 p-4 dark:border-slate-800/80 space-y-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Database className="h-3.5 w-3.5 text-sky-500" />
                {mode === 'supabase' ? 'Supabase Live' : 'Demo Store Mode'}
              </span>
              <span
                className={`h-2 w-2 rounded-full ${
                  mode === 'supabase' ? 'bg-emerald-500' : 'bg-amber-400'
                }`}
              />
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {mode === 'supabase'
                ? 'Terhubung langsung ke PostgreSQL Supabase.'
                : supabaseError
                  ? `Fallback aktif: ${supabaseError}`
                  : 'Mode siap uji lokal. Atur .env.local untuk Supabase live.'}
            </p>
          </div>

          <button
            onClick={handleLoadSeed}
            disabled={seeding}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-md shadow-sky-500/20 hover:from-sky-400 hover:to-indigo-500 disabled:opacity-60 transition-all cursor-pointer"
          >
            {seeding ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {seeding ? 'Memuat 150 Data...' : 'Load Sample Data'}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Global Filter Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0b1120]/90 lg:px-6 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
                aria-label="Buka menu"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Project Dropdown + Quick Add + Fetch Live Data */}
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
                  <Filter className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                  <select
                    aria-label="Pilih Proyek"
                    value={filters.projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="max-w-[190px] truncate bg-transparent text-xs font-semibold text-slate-800 focus:outline-none dark:text-slate-100"
                  >
                    <option value="all" className="dark:bg-slate-900">
                      Semua Proyek
                    </option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id} className="dark:bg-slate-900">
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setAddProjectOpen(true)}
                  title="Add new project"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <select
                  aria-label="Volume Penarikan Apify"
                  value={crawlMaxTweets}
                  onChange={(e) => setCrawlMaxTweets(Number(e.target.value))}
                  disabled={crawling}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                  title="Target volume penarikan tweet Apify"
                >
                  <option value={100} className="dark:bg-slate-900">
                    100 Tweets (Cepat)
                  </option>
                  <option value={500} className="dark:bg-slate-900">
                    500 Tweets (Standar SNA)
                  </option>
                  <option value={1500} className="dark:bg-slate-900">
                    1.500 Tweets (Deep Network)
                  </option>
                </select>
                <button
                  type="button"
                  onClick={() => crawlLiveData(crawlMaxTweets)}
                  disabled={crawling}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-sky-500/20 hover:from-sky-400 hover:to-indigo-500 disabled:opacity-60 transition-all cursor-pointer"
                  title="Tarik tweet Apify, berita Google News RSS & media sosial via Serper API"
                >
                  {crawling ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Radar className="h-3.5 w-3.5" />
                  )}
                  <span>{crawling ? 'Crawling & Analisis...' : 'Fetch Live Data'}</span>
                </button>
              </div>

              {/* Date Range */}
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
                <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <select
                  aria-label="Rentang Tanggal"
                  value={filters.dateRange}
                  onChange={(e) => setDateRange(e.target.value as DateRangePreset)}
                  className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none dark:text-slate-200"
                >
                  <option value="24h" className="dark:bg-slate-900">
                    24 Jam Terakhir
                  </option>
                  <option value="7d" className="dark:bg-slate-900">
                    7 Hari Terakhir
                  </option>
                  <option value="14d" className="dark:bg-slate-900">
                    14 Hari Terakhir
                  </option>
                  <option value="30d" className="dark:bg-slate-900">
                    30 Hari Terakhir
                  </option>
                  <option value="all" className="dark:bg-slate-900">
                    Semua Waktu
                  </option>
                </select>
              </div>
            </div>

            {/* Platform, Sentiment, Search & Theme Toggle */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Platform Filter Pills */}
              <select
                aria-label="Filter Platform"
                value={filters.platform}
                onChange={(e) => setPlatform(e.target.value as PlatformType | 'all')}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="all" className="dark:bg-slate-900">
                  Platform: All
                </option>
                <option value="x" className="dark:bg-slate-900">
                  X (Twitter)
                </option>
                <option value="tiktok" className="dark:bg-slate-900">
                  TikTok
                </option>
                <option value="instagram" className="dark:bg-slate-900">
                  IG (Instagram)
                </option>
                <option value="youtube" className="dark:bg-slate-900">
                  YouTube
                </option>
                <option value="facebook" className="dark:bg-slate-900">
                  Facebook
                </option>
                <option value="news" className="dark:bg-slate-900">
                  Berita Daring
                </option>
              </select>

              {/* Sentiment Filter */}
              <select
                aria-label="Filter Sentimen"
                value={filters.sentiment}
                onChange={(e) => setSentiment(e.target.value as SentimentType | 'all')}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="all" className="dark:bg-slate-900">
                  Sentimen: All
                </option>
                <option value="positive" className="dark:bg-slate-900">
                  Positif
                </option>
                <option value="neutral" className="dark:bg-slate-900">
                  Netral
                </option>
                <option value="negative" className="dark:bg-slate-900">
                  Negatif
                </option>
              </select>

              {/* Quick Search */}
              <div className="relative hidden sm:block">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={filters.searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kata kunci / @akun..."
                  className="w-44 rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Load Sample Data Button (always visible in header for quick testing) */}
              <button
                onClick={handleLoadSeed}
                disabled={seeding}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-600 hover:bg-sky-500/20 dark:text-sky-400 transition-colors cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {seeding ? 'Loading...' : 'Load Sample Data'}
              </button>

              {/* Theme Toggle */}
              <button
                onClick={toggleTheme}
                aria-label="Toggle Dark/Light Mode"
                className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                title={theme === 'dark' ? 'Beralih ke Light Mode' : 'Beralih ke Dark Mode'}
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-700" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-sky-500/30 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-2xl print:hidden">
            <Sparkles className="h-4 w-4 text-sky-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 print:p-0">{children}</main>
      </div>

      {/* Brand24-Style Add New Project Wizard Modal */}
      <AddProjectModal open={addProjectOpen} onClose={() => setAddProjectOpen(false)} />
    </div>
  );
}
