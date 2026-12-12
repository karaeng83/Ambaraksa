'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Building2,
  ExternalLink,
  FileDown,
  Globe,
  MapPin,
  Newspaper,
  Share2,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useDashboard } from '@/context/DashboardContext';
import { PLATFORM_META, formatCompactNumber } from '@/lib/analytics';
import { buildExecutiveReportData } from '@/lib/report-analytics';

export function ExecutiveReportView() {
  const { filteredMentions, projectBenchmarks, projects, filters } = useDashboard();

  const [highlightedRegion, setHighlightedRegion] = useState<string>('Sulawesi Barat');
  const [highlightedLeader, setHighlightedLeader] = useState<string>('Suhardi Duka');

  const activeProject = useMemo(
    () => projects.find((p) => p.id === filters.projectId) || projects[0],
    [projects, filters.projectId]
  );

  const report = useMemo(
    () =>
      buildExecutiveReportData(
        filteredMentions,
        projectBenchmarks,
        activeProject?.name || 'Semua Proyek Monitoring',
        highlightedRegion,
        highlightedLeader,
        activeProject?.id || 'default'
      ),
    [filteredMentions, projectBenchmarks, activeProject, highlightedRegion, highlightedLeader]
  );

  const regionOptions = useMemo(
    () =>
      [...report.regionBenchmarks].sort((a, b) =>
        a.entity_name.localeCompare(b.entity_name, 'id')
      ),
    [report.regionBenchmarks]
  );

  const leaderOptions = useMemo(
    () =>
      [...report.leaderBenchmarks].sort((a, b) =>
        a.entity_name.localeCompare(b.entity_name, 'id')
      ),
    [report.leaderBenchmarks]
  );

  const maxLeaderTotal = Math.max(1, ...report.leaderBenchmarks.map((b) => b.total));
  const maxRegionTotal = Math.max(1, ...report.regionBenchmarks.map((b) => b.total));

  return (
    <div className="space-y-6">
      {/* Screen Toolbar (Hidden when printing to PDF) */}
      <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#0f172a] print:hidden">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Executive Media &amp; Socio Analytic Report
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pratinjau 5 halaman A4 siap cetak PDF ({report.totalMentions} mentions terfilter).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Sorot Provinsi Nasional"
            value={highlightedRegion}
            onChange={(e) => setHighlightedRegion(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {regionOptions.map((r) => (
              <option key={r.entity_name} value={r.entity_name}>
                Sorot Provinsi: {r.entity_name}
              </option>
            ))}
          </select>
          <select
            aria-label="Sorot Pemimpin Daerah"
            value={highlightedLeader}
            onChange={(e) => setHighlightedLeader(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {leaderOptions.map((l) => (
              <option key={l.entity_name} value={l.entity_name}>
                Sorot Pemimpin: {l.entity_name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:from-sky-400 hover:to-indigo-500 cursor-pointer"
          >
            <FileDown className="h-4 w-4" />
            Download PDF Report
          </button>
        </div>
      </div>

      {/* Vertical A4 5-Page Executive Report */}
      <div className="space-y-8 print:space-y-0">
        {/* =================================================================== */}
        {/* HALAMAN 1 - EXECUTIVE INSIGHT                                       */}
        {/* =================================================================== */}
        <section className="report-page mx-auto w-full max-w-[210mm] rounded-2xl border border-slate-200 bg-white p-7 text-slate-900 shadow-lg dark:border-slate-700">
          {/* Executive Masthead */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-sky-600">
                AMBARAKSA INTELLIGENCE • HALAMAN 1 / 5
              </div>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
                Executive Media &amp; Socio Analytic Report
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-600">
                Proyek: <span className="font-bold text-slate-900">{report.projectName}</span> •
                Periode: {report.periodLabel}
              </p>
            </div>
            <div className="rounded-xl bg-slate-900 px-3.5 py-2 text-right text-white">
              <div className="text-[10px] uppercase tracking-wider text-sky-300">
                Tanggal Cetak
              </div>
              <div className="text-xs font-bold">
                {new Date().toLocaleDateString('id-ID', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}
              </div>
            </div>
          </div>

          {/* Summary KPI Strip */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10px] font-semibold uppercase text-slate-500">
                Total Eksposur
              </div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {report.totalMentions.toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-slate-500">Mentions &amp; Artikel</div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <div className="text-[10px] font-semibold uppercase text-amber-700">
                Media Online
              </div>
              <div className="mt-1 text-2xl font-extrabold text-amber-700">
                {report.onlineCount.toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-amber-700/80">
                Reach {formatCompactNumber(report.onlineReach)}
              </div>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
              <div className="text-[10px] font-semibold uppercase text-sky-700">
                Media Sosial
              </div>
              <div className="mt-1 text-2xl font-extrabold text-sky-700">
                {report.socialCount.toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-sky-700/80">
                Reach {formatCompactNumber(report.socialReach)}
              </div>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
              <div className="text-[10px] font-semibold uppercase text-rose-700">
                Potensi Krisis
              </div>
              <div className="mt-1 text-2xl font-extrabold text-rose-600">
                {report.crisisOnline.length + report.crisisSocial.length}
              </div>
              <div className="text-[11px] text-rose-700/80">Isu Perlu Mitigasi</div>
            </div>
          </div>

          {/* 5 Poin Media Online & 5 Poin Media Sosial */}
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="flex items-center gap-2 border-b border-slate-200 pb-2 text-sm font-bold text-slate-900">
                <Newspaper className="h-4 w-4 text-amber-600" />
                5 Poin Executive Insight — Media Online
              </h3>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700">
                {report.mediaOnlineInsights.map((point, idx) => (
                  <li key={idx} className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 text-[11px] font-bold text-amber-700">
                      {idx + 1}
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="flex items-center gap-2 border-b border-slate-200 pb-2 text-sm font-bold text-slate-900">
                <Share2 className="h-4 w-4 text-sky-600" />
                5 Poin Executive Insight — Media Sosial
              </h3>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700">
                {report.mediaSosialInsights.map((point, idx) => (
                  <li key={idx} className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[11px] font-bold text-sky-700">
                      {idx + 1}
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[11px] text-slate-600">
            <strong>Metodologi Analisis:</strong> Klasifikasi kanal otomatis (
            <code>media_online</code> vs <code>media_sosial</code>), klasterisasi isu, ekstraksi
            entitas OPD/Pejabat/Wilayah, serta penilaian risiko krisis menggunakan Gemini 2.5 Flash
            &amp; mesin pemrosesan sentimen bahasa Indonesia.
          </div>
        </section>

        {/* =================================================================== */}
        {/* HALAMAN 2 - PERBANDINGAN EKSPOSUR NASIONAL (38 PEMIMPIN & 38 PROV)  */}
        {/* =================================================================== */}
        <section className="report-page mx-auto w-full max-w-[210mm] rounded-2xl border border-slate-200 bg-white p-7 text-slate-900 shadow-lg dark:border-slate-700">
          <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-sky-600">
                HALAMAN 2 / 5 • BENCHMARK NASIONAL
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">
                Perbandingan Eksposur Nasional (38 Pemimpin Daerah &amp; 38 Provinsi)
              </h2>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-semibold">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" /> Entitas Disorot
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-sky-600" /> Media Online
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-slate-300" /> Media Sosial
              </span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {report.highlightedLeaderItem && (
              <div className="flex items-center justify-between rounded-lg border border-yellow-400 bg-yellow-50 px-3 py-1.5 text-[11px] text-amber-950">
                <span>
                  Sorotan Pemimpin: <strong>{report.highlightedLeaderItem.entity_name}</strong>
                </span>
                <span className="rounded-full bg-[#eab308] px-2 py-0.5 text-[10px] font-bold text-slate-950">
                  Peringkat #{report.highlightedLeaderItem.rank} / 38
                </span>
              </div>
            )}
            {report.highlightedRegionItem && (
              <div className="flex items-center justify-between rounded-lg border border-yellow-400 bg-yellow-50 px-3 py-1.5 text-[11px] text-amber-950">
                <span>
                  Sorotan Provinsi: <strong>{report.highlightedRegionItem.entity_name}</strong>
                </span>
                <span className="rounded-full bg-[#eab308] px-2 py-0.5 text-[10px] font-bold text-slate-950">
                  Peringkat #{report.highlightedRegionItem.rank} / 38
                </span>
              </div>
            )}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* 38 Pemimpin Daerah */}
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                <Award className="h-3.5 w-3.5 text-[#eab308]" />
                38 Pemimpin Daerah ({report.leaderBenchmarks.length})
              </h3>
              <div className="space-y-1">
                {report.leaderBenchmarks.map((item) => {
                  const onlineW = (item.online_count / maxLeaderTotal) * 100;
                  const socialW = (item.social_count / maxLeaderTotal) * 100;
                  return (
                    <div
                      key={item.entity_name}
                      className={`flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[9.5px] ${
                        item.is_highlighted
                          ? 'bg-yellow-100 font-bold text-amber-950 ring-1 ring-[#eab308]'
                          : 'text-slate-700'
                      }`}
                    >
                      <span className="w-4 shrink-0 text-right text-slate-400">{item.rank}</span>
                      <span className="w-36 shrink-0 truncate" title={item.entity_name}>
                        {item.entity_name}
                      </span>
                      <div className="flex h-2.5 flex-1 overflow-hidden rounded-xs bg-slate-100">
                        <div
                          style={{ width: `${onlineW}%` }}
                          className={item.is_highlighted ? 'bg-[#eab308]' : 'bg-sky-600'}
                        />
                        <div
                          style={{ width: `${socialW}%` }}
                          className={item.is_highlighted ? 'bg-yellow-300' : 'bg-slate-300'}
                        />
                      </div>
                      <span className="w-10 shrink-0 text-right tabular-nums">
                        {item.total.toLocaleString('id-ID')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 38 Provinsi */}
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                <Globe className="h-3.5 w-3.5 text-sky-600" />
                38 Provinsi Indonesia ({report.regionBenchmarks.length})
              </h3>
              <div className="space-y-1">
                {report.regionBenchmarks.map((item) => {
                  const onlineW = (item.online_count / maxRegionTotal) * 100;
                  const socialW = (item.social_count / maxRegionTotal) * 100;
                  return (
                    <div
                      key={item.entity_name}
                      className={`flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[9.5px] ${
                        item.is_highlighted
                          ? 'bg-yellow-100 font-bold text-amber-950 ring-1 ring-[#eab308]'
                          : 'text-slate-700'
                      }`}
                    >
                      <span className="w-4 shrink-0 text-right text-slate-400">{item.rank}</span>
                      <span className="w-32 shrink-0 truncate" title={item.entity_name}>
                        {item.entity_name}
                      </span>
                      <div className="flex h-2.5 flex-1 overflow-hidden rounded-xs bg-slate-100">
                        <div
                          style={{ width: `${onlineW}%` }}
                          className={item.is_highlighted ? 'bg-[#eab308]' : 'bg-indigo-600'}
                        />
                        <div
                          style={{ width: `${socialW}%` }}
                          className={item.is_highlighted ? 'bg-yellow-300' : 'bg-slate-300'}
                        />
                      </div>
                      <span className="w-10 shrink-0 text-right tabular-nums">
                        {item.total.toLocaleString('id-ID')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* HALAMAN 3 - TREN HARIAN & TOP ISU                                   */}
        {/* =================================================================== */}
        <section className="report-page mx-auto w-full max-w-[210mm] rounded-2xl border border-slate-200 bg-white p-7 text-slate-900 shadow-lg dark:border-slate-700">
          <div className="border-b-2 border-slate-900 pb-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-sky-600">
              HALAMAN 3 / 5 • TREN HARIAN &amp; TOP ISU
            </div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Grafik Tren Harian Media Online vs Media Sosial &amp; 5 Isu Teratas
            </h2>
          </div>

          {/* Daily Trend Chart */}
          <div className="mt-4 rounded-xl border border-slate-200 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold text-slate-800">
                <TrendingUp className="h-4 w-4 text-sky-600" />
                Perbandingan Volume Harian: Media Online vs Media Sosial
              </span>
              <div className="flex items-center gap-3 text-[11px] font-semibold">
                <span className="flex items-center gap-1 text-amber-600">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Media Online
                </span>
                <span className="flex items-center gap-1 text-sky-600">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Media Sosial
                </span>
              </div>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={report.dailyChannelTrend}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#475569' }} allowDecimals={false} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="mediaOnline"
                    name="Media Online"
                    stroke="#d97706"
                    fill="#fbbf24"
                    fillOpacity={0.25}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="mediaSosial"
                    name="Media Sosial"
                    stroke="#0284c7"
                    fill="#38bdf8"
                    fillOpacity={0.28}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top 5 Issues per Channel */}
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-amber-700">
                Top 5 Isu — Media Online
              </h3>
              <div className="space-y-2 text-xs">
                {report.topIssuesOnline.map((issue, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-2 border-b border-slate-100 pb-1.5 last:border-0"
                  >
                    <span className="text-slate-700">
                      <strong className="text-slate-900">{idx + 1}.</strong> {issue.topic}
                    </span>
                    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      {issue.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-sky-700">
                Top 5 Isu — Media Sosial
              </h3>
              <div className="space-y-2 text-xs">
                {report.topIssuesSocial.map((issue, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-2 border-b border-slate-100 pb-1.5 last:border-0"
                  >
                    <span className="text-slate-700">
                      <strong className="text-slate-900">{idx + 1}.</strong> {issue.topic}
                    </span>
                    <span className="shrink-0 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                      {issue.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sentiment Bars */}
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              { title: 'Distribusi Sentimen — Media Online', data: report.sentimentOnline },
              { title: 'Distribusi Sentimen — Media Sosial', data: report.sentimentSocial },
            ].map((block) => (
              <div key={block.title} className="rounded-xl border border-slate-200 p-4 text-xs">
                <div className="mb-2 font-bold text-slate-800">{block.title}</div>
                <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${block.data.positivePct}%` }}
                    className="bg-emerald-500"
                    title={`Positif ${block.data.positivePct}%`}
                  />
                  <div
                    style={{ width: `${block.data.neutralPct}%` }}
                    className="bg-slate-400"
                    title={`Netral ${block.data.neutralPct}%`}
                  />
                  <div
                    style={{ width: `${block.data.negativePct}%` }}
                    className="bg-rose-500"
                    title={`Negatif ${block.data.negativePct}%`}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-emerald-600">
                    Positif: {block.data.positivePct}% ({block.data.positive})
                  </span>
                  <span className="text-slate-500">
                    Netral: {block.data.neutralPct}% ({block.data.neutral})
                  </span>
                  <span className="text-rose-600">
                    Negatif: {block.data.negativePct}% ({block.data.negative})
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* =================================================================== */}
        {/* HALAMAN 4 - SEBARAN MEDIA, PEJABAT, OPD & WILAYAH                   */}
        {/* =================================================================== */}
        <section className="report-page mx-auto w-full max-w-[210mm] rounded-2xl border border-slate-200 bg-white p-7 text-slate-900 shadow-lg dark:border-slate-700">
          <div className="border-b-2 border-slate-900 pb-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-sky-600">
              HALAMAN 4 / 5 • SEBARAN AKTOR, OPD &amp; WILAYAH
            </div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Top 10 Media/Akun, Eksposur Pejabat &amp; OPD, Rincian Kabupaten &amp; Platform
            </h2>
          </div>

          {/* Top 10 Media Online & Top 10 Akun Medsos */}
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3.5">
              <h3 className="mb-2 text-xs font-bold uppercase text-amber-700">
                Top 10 Media Online
              </h3>
              <div className="space-y-1 text-[11px]">
                {report.top10MediaOnline.map((m, idx) => (
                  <div key={idx} className="flex items-center justify-between">
                    <span className="truncate text-slate-700">
                      <strong>{idx + 1}.</strong> {m.name}
                    </span>
                    <span className="font-bold text-slate-900">{m.count} artikel</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5">
              <h3 className="mb-2 text-xs font-bold uppercase text-sky-700">
                Top 10 Akun Media Sosial Teraktif
              </h3>
              <div className="space-y-1 text-[11px]">
                {report.top10SocialAccounts.map((a, idx) => (
                  <div key={idx} className="flex items-center justify-between">
                    <span className="truncate text-slate-700">
                      <strong>{idx + 1}.</strong> @{a.username}
                    </span>
                    <span className="font-bold text-slate-900">{a.count} unggahan</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Eksposur Pejabat & OPD Charts */}
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3.5">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <UserCheck className="h-3.5 w-3.5 text-sky-600" />
                Eksposur Pejabat Publik
              </h3>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={report.officialExposure}
                    layout="vertical"
                    margin={{ top: 0, right: 16, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 9 }} allowDecimals={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={115}
                      tick={{ fontSize: 9, fill: '#334155' }}
                    />
                    <Bar dataKey="count" fill="#0284c7" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                Eksposur OPD / Instansi
              </h3>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={report.opdExposure}
                    layout="vertical"
                    margin={{ top: 0, right: 16, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 9 }} allowDecimals={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={115}
                      tick={{ fontSize: 9, fill: '#334155' }}
                    />
                    <Bar dataKey="count" fill="#4f46e5" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Top Isu per Kabupaten & per Platform */}
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3.5">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <MapPin className="h-3.5 w-3.5 text-rose-500" />
                Top Isu per Kabupaten / Kota
              </h3>
              <div className="space-y-1.5 text-[11px]">
                {report.topIssuesByKabupaten.map((k) => (
                  <div key={k.kabupaten} className="border-b border-slate-100 pb-1 last:border-0">
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>{k.kabupaten}</span>
                      <span>{k.count} mentions</span>
                    </div>
                    <div className="truncate text-[10px] text-slate-500">{k.topIssue}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <BarChart3 className="h-3.5 w-3.5 text-emerald-600" />
                Top Isu per Platform (FB, TikTok, IG, YouTube, X)
              </h3>
              <div className="space-y-1.5 text-[11px]">
                {report.topIssuesByPlatform
                  .filter((p) => ['facebook', 'tiktok', 'instagram', 'youtube'].includes(p.platform))
                  .map((p) => (
                    <div key={p.platform} className="border-b border-slate-100 pb-1 last:border-0">
                      <div className="flex justify-between font-bold text-slate-900">
                        <span>{p.label}</span>
                        <span>{p.totalCount} unggahan</span>
                      </div>
                      <div className="truncate text-[10px] text-slate-500">
                        {p.topIssues[0] ? p.topIssues[0].topic : 'Belum ada isu pada kanal ini'}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* HALAMAN 5 - POTENSI ISU KRISIS                                      */}
        {/* =================================================================== */}
        <section className="report-page mx-auto w-full max-w-[210mm] rounded-2xl border border-slate-200 bg-white p-7 text-slate-900 shadow-lg dark:border-slate-700">
          <div className="border-b-2 border-rose-700 pb-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-rose-600">
              HALAMAN 5 / 5 • DETEKSI RISIKO &amp; MITIGASI
            </div>
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
              <AlertTriangle className="h-5 w-5 text-rose-600" />
              Potensi Isu Krisis (Media Online &amp; Media Sosial)
            </h2>
          </div>

          {/* Table 1: Crisis in Media Online */}
          <div className="mt-4">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-700">
              1. Potensi Isu Krisis — Media Online ({report.crisisOnline.length})
            </h3>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-100 text-[10px] uppercase text-slate-600">
                  <tr>
                    <th className="px-2.5 py-2 w-8">No</th>
                    <th className="px-2.5 py-2 w-56">Judul Isu &amp; Tautan Sumber</th>
                    <th className="px-2.5 py-2 w-24">Platform</th>
                    <th className="px-2.5 py-2">Narasi Analisis &amp; Mitigasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.crisisOnline.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-slate-400">
                        Tidak ditemukan potensi isu krisis di Media Online pada filter aktif.
                      </td>
                    </tr>
                  ) : (
                    report.crisisOnline.map((item, idx) => (
                      <tr key={item.id} className="align-top">
                        <td className="px-2.5 py-2 font-bold text-slate-700">{idx + 1}</td>
                        <td className="px-2.5 py-2">
                          <div className="font-bold text-slate-900">{item.topic}</div>
                          <div className="mt-0.5 text-[10px] text-slate-500 line-clamp-2">
                            {item.content}
                          </div>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-sky-600 hover:underline"
                          >
                            {item.authorName} <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </td>
                        <td className="px-2.5 py-2 font-semibold text-amber-700">
                          {PLATFORM_META[item.platform].shortLabel}
                        </td>
                        <td className="px-2.5 py-2 leading-relaxed text-slate-700">
                          {item.crisisAnalysis}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 2: Crisis in Media Sosial */}
          <div className="mt-5">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-rose-700">
              2. Potensi Isu Krisis — Media Sosial ({report.crisisSocial.length})
            </h3>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-100 text-[10px] uppercase text-slate-600">
                  <tr>
                    <th className="px-2.5 py-2 w-8">No</th>
                    <th className="px-2.5 py-2 w-56">Judul Isu &amp; Tautan Sumber</th>
                    <th className="px-2.5 py-2 w-24">Platform</th>
                    <th className="px-2.5 py-2">Narasi Analisis &amp; Mitigasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.crisisSocial.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-slate-400">
                        Tidak ditemukan potensi isu krisis di Media Sosial pada filter aktif.
                      </td>
                    </tr>
                  ) : (
                    report.crisisSocial.map((item, idx) => (
                      <tr key={item.id} className="align-top">
                        <td className="px-2.5 py-2 font-bold text-slate-700">{idx + 1}</td>
                        <td className="px-2.5 py-2">
                          <div className="font-bold text-slate-900">{item.topic}</div>
                          <div className="mt-0.5 text-[10px] text-slate-500 line-clamp-2">
                            {item.content}
                          </div>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-sky-600 hover:underline"
                          >
                            @{item.authorName} <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </td>
                        <td className="px-2.5 py-2 font-semibold text-rose-700">
                          {PLATFORM_META[item.platform].shortLabel}
                        </td>
                        <td className="px-2.5 py-2 leading-relaxed text-slate-700">
                          {item.crisisAnalysis}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
