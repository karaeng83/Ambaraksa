'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  AtSign,
  Bot,
  Eye,
  Flame,
  Gauge,
  Hash,
  MessageSquare,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useDashboard } from '@/context/DashboardContext';
import {
  PLATFORM_META,
  computeDailyTrend,
  computeOverviewMetrics,
  computePlatformBreakdown,
  computeTrendingKeywords,
  formatCompactNumber,
} from '@/lib/analytics';

export default function OverviewDashboardPage() {
  const {
    loading,
    seeding,
    filteredMentions,
    projectMentions,
    projectTargetAccounts,
    filters,
    setSentiment,
    setTargetAccount,
    setSearchQuery,
    loadSampleData,
    theme,
  } = useDashboard();

  const [chartMode, setChartMode] = useState<'area' | 'line'>('area');

  const metrics = useMemo(
    () => computeOverviewMetrics(filteredMentions, projectMentions),
    [filteredMentions, projectMentions]
  );

  const dailyTrend = useMemo(
    () => computeDailyTrend(filteredMentions),
    [filteredMentions]
  );

  const platformBreakdown = useMemo(
    () => computePlatformBreakdown(filteredMentions),
    [filteredMentions]
  );

  const trendingKeywords = useMemo(
    () => computeTrendingKeywords(filteredMentions, 26),
    [filteredMentions]
  );

  const topReachMentions = useMemo(
    () => [...filteredMentions].sort((a, b) => b.reach - a.reach).slice(0, 5),
    [filteredMentions]
  );

  const gridStroke = theme === 'dark' ? '#1e293b' : '#e2e8f0';
  const tickColor = theme === 'dark' ? '#94a3b8' : '#64748b';

  if (loading && filteredMentions.length === 0) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 rounded-2xl bg-slate-200 dark:bg-slate-800/70" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800/70" />
          ))}
        </div>
        <div className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800/70" />
      </div>
    );
  }

  if (!loading && projectMentions.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#0f172a]">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-500">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
          Belum Ada Data Percakapan untuk Proyek Ini
        </h2>
        <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
          Muat 150 percakapan realistis berbahasa Indonesia (isu kebijakan publik, netizen, berita
          daring, dan buzzer) beserta relasi interaksi SNA dalam satu klik.
        </p>
        <button
          onClick={loadSampleData}
          disabled={seeding}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 hover:from-sky-400 hover:to-indigo-500 cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
          {seeding ? 'Memuat 150 Data...' : 'Load Sample Data (150 Percakapan)'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
            Overview Dashboard
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            Ringkasan intelijen percakapan, jangkauan sosial, sentimen VADER-ID, dan tren isu
            real-time.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-medium text-emerald-600 dark:text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Monitoring Aktif ({filteredMentions.length} mentions)
          </span>
        </div>
      </div>

      {/* Quick Filter: Monitored Target Accounts */}
      {projectTargetAccounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-[#0f172a]">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
            <AtSign className="h-3.5 w-3.5 text-sky-500" />
            Akun Target:
          </span>
          <button
            onClick={() => setTargetAccount('all')}
            className={`rounded-full px-3 py-1 font-semibold transition-colors cursor-pointer ${
              filters.targetAccount === 'all'
                ? 'bg-sky-500 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            Semua Akun
          </button>
          {projectTargetAccounts.map((ta) => {
            const active = filters.targetAccount === ta.username;
            return (
              <button
                key={ta.id}
                onClick={() => setTargetAccount(active ? 'all' : ta.username)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-sky-500 bg-sky-500/15 text-sky-500'
                    : 'border-slate-200 text-slate-600 hover:border-sky-500/40 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                <span className="uppercase text-[10px] opacity-70">{ta.platform}</span>
                <span>@{ta.username}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Automatic 24h Negative Spike Alert Banner */}
      {metrics.negativeSpikeAlert.triggered && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-rose-900 dark:bg-rose-950/40 dark:text-rose-100 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-500">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-rose-600 dark:text-rose-400">
                  Peringatan Lonjakan Sentimen Negatif (+{metrics.negativeSpikeAlert.increasePct}%)
                </span>
                <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                  Alert Otomatis &gt;30%
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-rose-800/90 dark:text-rose-200/90">
                Dalam 24 jam terakhir tercatat{' '}
                <strong>{metrics.negativeSpikeAlert.last24hNegative} percakapan negatif</strong>{' '}
                dibanding rata-rata harian{' '}
                <strong>{metrics.negativeSpikeAlert.dailyAvgNegative} per hari</strong>. Periksa
                indikasi amplifikasi buzzer dan narasi krisis terbaru.
              </p>
            </div>
          </div>
          <button
            onClick={() => setSentiment('negative')}
            className="shrink-0 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-500 transition-colors cursor-pointer"
          >
            Fokus Sentimen Negatif
          </button>
        </div>
      )}

      {/* 4 Main Brand24-Style KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Total Mentions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/90 dark:bg-[#0f172a]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Mentions
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-500">
              <MessageSquare className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {metrics.totalMentions.toLocaleString('id-ID')}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              <Bot className="h-3 w-3" />
              {metrics.botSuspectedCount} terindikasi bot
            </span>
          </div>
          <div className="mt-3 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="text-emerald-500 font-semibold">{metrics.positiveCount} Positif</span>
            <span>•</span>
            <span className="text-slate-400 font-semibold">{metrics.neutralCount} Netral</span>
            <span>•</span>
            <span className="text-rose-500 font-semibold">{metrics.negativeCount} Negatif</span>
          </div>
        </div>

        {/* KPI 2: Estimated Social Media Reach */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/90 dark:bg-[#0f172a]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Estimated Social Reach
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500">
              <Eye className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {formatCompactNumber(metrics.estimatedReach)}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              impresi potensial
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Total Engagement</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {formatCompactNumber(metrics.totalEngagement)} interaksi
            </span>
          </div>
        </div>

        {/* KPI 3: Net Sentiment Score */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/90 dark:bg-[#0f172a]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Net Sentiment Score
            </span>
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                metrics.netSentimentScore >= 0
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : 'bg-rose-500/15 text-rose-500'
              }`}
            >
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`text-3xl font-bold tracking-tight ${
                metrics.netSentimentScore >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {metrics.netSentimentScore > 0 ? '+' : ''}
              {metrics.netSentimentScore}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              ({metrics.positivePct}% Pos vs {metrics.negativePct}% Neg)
            </span>
          </div>
          {/* Sentiment Ratio Bar */}
          <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              style={{ width: `${metrics.positivePct}%` }}
              className="bg-emerald-500 transition-all"
              title={`Positif ${metrics.positivePct}%`}
            />
            <div
              style={{ width: `${metrics.neutralPct}%` }}
              className="bg-slate-400 dark:bg-slate-600 transition-all"
              title={`Netral ${metrics.neutralPct}%`}
            />
            <div
              style={{ width: `${metrics.negativePct}%` }}
              className="bg-rose-500 transition-all"
              title={`Negatif ${metrics.negativePct}%`}
            />
          </div>
        </div>

        {/* KPI 4: Presence Score (0-100) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/90 dark:bg-[#0f172a]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Presence Score
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
              <Gauge className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {metrics.presenceScore}
            </span>
            <span className="text-sm font-semibold text-slate-400">/ 100</span>
            <span className="ml-auto rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
              {metrics.presenceScore >= 75
                ? 'Sangat Tinggi'
                : metrics.presenceScore >= 50
                  ? 'Kuat'
                  : 'Moderat'}
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              style={{ width: `${metrics.presenceScore}%` }}
              className="h-full rounded-full bg-gradient-to-r from-sky-500 via-indigo-500 to-emerald-400 transition-all"
            />
          </div>
        </div>
      </section>

      {/* Main Volume & Sentiment Trend Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/90 dark:bg-[#0f172a]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Tren Volume &amp; Sentimen Harian
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Perbandingan harian percakapan Positif (hijau), Netral (abu-abu), dan Negatif (merah)
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-emerald-500 font-medium">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Positif
              </span>
              <span className="flex items-center gap-1.5 text-slate-400 font-medium">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Netral
              </span>
              <span className="flex items-center gap-1.5 text-rose-500 font-medium">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Negatif
              </span>
            </div>
            <div className="flex rounded-xl border border-slate-200 p-0.5 dark:border-slate-800">
              <button
                onClick={() => setChartMode('area')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  chartMode === 'area'
                    ? 'bg-sky-500 text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Area
              </button>
              <button
                onClick={() => setChartMode('line')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  chartMode === 'line'
                    ? 'bg-sky-500 text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Line
              </button>
            </div>
          </div>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'area' ? (
              <AreaChart data={dailyTrend} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradPos" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradNeu" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#94a3b8" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#94a3b8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradNeg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0]?.payload;
                    return (
                      <div className="rounded-xl border border-slate-700 bg-slate-900/95 p-3 text-xs text-slate-100 shadow-xl">
                        <div className="mb-1.5 font-bold text-white">
                          {label} ({row.date})
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-4 text-emerald-400">
                            <span>Positif:</span>
                            <span className="font-bold">{row.positive}</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-slate-300">
                            <span>Netral:</span>
                            <span className="font-bold">{row.neutral}</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-rose-400">
                            <span>Negatif:</span>
                            <span className="font-bold">{row.negative}</span>
                          </div>
                          <div className="mt-1 border-t border-slate-700 pt-1 flex items-center justify-between gap-4 text-sky-400">
                            <span>Total Volume:</span>
                            <span className="font-bold">{row.total}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="positive"
                  name="Positif"
                  stroke="#10b981"
                  strokeWidth={2.2}
                  fill="url(#gradPos)"
                />
                <Area
                  type="monotone"
                  dataKey="neutral"
                  name="Netral"
                  stroke="#94a3b8"
                  strokeWidth={2}
                  fill="url(#gradNeu)"
                />
                <Area
                  type="monotone"
                  dataKey="negative"
                  name="Negatif"
                  stroke="#ef4444"
                  strokeWidth={2.4}
                  fill="url(#gradNeg)"
                />
              </AreaChart>
            ) : (
              <LineChart data={dailyTrend} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Line type="monotone" dataKey="positive" name="Positif" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="neutral" name="Netral" stroke="#94a3b8" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="negative" name="Negatif" stroke="#ef4444" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </section>

      {/* Platform Breakdown Donut & Trending Keywords Cloud */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Donut Chart: Platform Distribution */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/90 dark:bg-[#0f172a] lg:col-span-5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Distribusi Sumber Platform
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Proporsi volume percakapan lintas kanal media sosial &amp; berita daring
          </p>

          <div className="mt-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
            <div className="relative h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={platformBreakdown}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {platformBreakdown.map((entry) => (
                      <Cell key={entry.platform} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-slate-900 dark:text-white">
                  {metrics.totalMentions}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">
                  Mentions
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              {platformBreakdown.map((item) => (
                <div key={item.platform} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{item.count}</span>
                    <span className="w-9 text-right text-[11px] text-slate-400">
                      {item.percentage}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Trending Keywords & Hashtag Cloud */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/90 dark:bg-[#0f172a] lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Flame className="h-4 w-4 text-amber-500" />
                Trending Keywords &amp; Tagar
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Klik kata kunci untuk memfilter percakapan terkait secara langsung
              </p>
            </div>
            <span className="text-[11px] text-slate-400">Top {trendingKeywords.length} istilah</span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {trendingKeywords.map((kw, idx) => {
              const biasClasses =
                kw.sentimentBias === 'positive'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                  : kw.sentimentBias === 'negative'
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300'
                    : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-700';

              const sizeClass =
                idx < 4
                  ? 'text-sm font-bold px-3.5 py-1.5'
                  : idx < 12
                    ? 'text-xs font-semibold px-3 py-1'
                    : 'text-[11px] font-medium px-2.5 py-1';

              return (
                <button
                  key={kw.term}
                  onClick={() => setSearchQuery(kw.term.replace(/^#/, ''))}
                  className={`inline-flex items-center gap-1.5 rounded-full border transition-all cursor-pointer ${biasClasses} ${sizeClass}`}
                >
                  {kw.isHashtag ? null : <Hash className="h-3 w-3 opacity-60" />}
                  <span>{kw.term}</span>
                  <span className="rounded-full bg-black/10 px-1.5 py-0.2 text-[10px] dark:bg-white/10">
                    {kw.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Top High-Impact Mentions Preview */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/90 dark:bg-[#0f172a]">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Percakapan Berdampak Tinggi (Top Reach)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cuplikan unggahan dengan estimasi jangkauan terbesar pada rentang filter aktif
            </p>
          </div>
          <Link
            href="/dashboard/mentions"
            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-500 dark:text-sky-400"
          >
            Lihat Semua Mentions <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
          {topReachMentions.map((m) => (
            <div key={m.id} className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase text-white"
                    style={{ backgroundColor: PLATFORM_META[m.platform].color }}
                  >
                    {PLATFORM_META[m.platform].shortLabel}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {m.author_name}
                  </span>
                  <span className="text-slate-400">@{m.author_username}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      m.sentiment === 'positive'
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : m.sentiment === 'negative'
                          ? 'bg-rose-500/15 text-rose-500'
                          : 'bg-slate-500/15 text-slate-400'
                    }`}
                  >
                    {m.sentiment} ({m.sentiment_score.toFixed(2)})
                  </span>
                  {m.is_bot_suspected && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-500">
                      <Bot className="h-3 w-3" /> Suspected Buzzer
                    </span>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                  {m.content}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <div className="text-right">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {formatCompactNumber(m.reach)}
                  </div>
                  <div className="text-[10px]">Reach</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {formatCompactNumber(m.engagement_count)}
                  </div>
                  <div className="text-[10px]">Engagement</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
