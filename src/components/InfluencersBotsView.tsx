'use client';

import React, { useMemo, useState } from 'react';
import { Award, Bot, RefreshCw, ScanSearch, ShieldAlert, Users } from 'lucide-react';
import { useDashboard } from '@/context/DashboardContext';
import { formatCompactNumber } from '@/lib/analytics';
import { buildInfluencersAndBots } from '@/lib/bot-detector';

export function InfluencersBotsView() {
  const { filteredMentions, projectInteractions, filters, refreshData, showToast } = useDashboard();
  const [tab, setTab] = useState<'influencers' | 'bots'>('influencers');
  const [sortKolBy, setSortKolBy] = useState<'reach_degree' | 'reach' | 'degree'>('reach_degree');
  const [scanning, setScanning] = useState(false);

  const accounts = useMemo(
    () => buildInfluencersAndBots(filteredMentions, projectInteractions),
    [filteredMentions, projectInteractions]
  );

  const topKols = useMemo(() => {
    const list = accounts.filter((a) => !a.isBotSuspected);
    if (sortKolBy === 'reach') {
      return list.sort((a, b) => b.totalReach - a.totalReach || b.degreeCentrality - a.degreeCentrality);
    }
    if (sortKolBy === 'degree') {
      return list.sort((a, b) => b.degreeCentrality - a.degreeCentrality || b.totalReach - a.totalReach);
    }
    return list.sort(
      (a, b) =>
        b.totalReach + b.degreeCentrality * 25000 - (a.totalReach + a.degreeCentrality * 25000)
    );
  }, [accounts, sortKolBy]);

  const suspectedBots = useMemo(
    () =>
      accounts
        .filter((a) => a.isBotSuspected)
        .sort(
          (a, b) =>
            b.maxCosineSimilarity - a.maxCosineSimilarity ||
            b.botRiskScore - a.botRiskScore ||
            b.mentionCount - a.mentionCount
        ),
    [accounts]
  );

  const handleRunBotScan = async () => {
    setScanning(true);
    try {
      const res = await fetch('/api/bots/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project_id: filters.projectId }),
      });
      const data = await res.json();
      if (res.ok) {
        await refreshData();
        showToast(
          `Pemindaian selesai: ${data.flaggedMentions} unggahan (${data.flaggedAccounts?.length || 0} akun) terdeteksi terkoordinasi.`
        );
      }
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
            <Users className="h-6 w-6 text-sky-500" />
            Influencers &amp; Deteksi Anomali
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            Pemeringkatan Key Opinion Leaders (Reach &amp; Degree Centrality) serta deteksi akun
            terkoordinasi (Cosine Similarity &gt; 85% &amp; anomali rasio).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleRunBotScan}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/20 disabled:opacity-60 cursor-pointer"
          >
            {scanning ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ScanSearch className="h-3.5 w-3.5" />
            )}
            {scanning ? 'Memindai...' : 'Scan Koordinasi (Cosine >85%)'}
          </button>

          <div className="flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#0f172a]">
            <button
              onClick={() => setTab('influencers')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'influencers'
                  ? 'bg-sky-500 text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Award className="h-3.5 w-3.5" />
              Top Key Opinion Leaders (KOL) ({topKols.length})
            </button>
            <button
              onClick={() => setTab('bots')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'bots'
                  ? 'bg-rose-500 text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              Suspected Coordinated Accounts ({suspectedBots.length})
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Aktor Unik</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {accounts.length}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Top KOL &amp; Media</div>
          <div className="mt-1 text-2xl font-bold text-sky-500">{topKols.length}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Suspected Bot / Buzzer
          </div>
          <div className="mt-1 flex items-center gap-2 text-2xl font-bold text-rose-500">
            <ShieldAlert className="h-5 w-5" />
            {suspectedBots.length}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Akun Kemiripan &gt; 85%
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-500">
            {accounts.filter((a) => a.maxCosineSimilarity > 85).length}
          </div>
        </div>
      </div>

      {/* Sort Selector for KOL tab */}
      {tab === 'influencers' && (
        <div className="flex items-center justify-end gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">Urutkan KOL berdasarkan:</span>
          <select
            value={sortKolBy}
            onChange={(e) => setSortKolBy(e.target.value as typeof sortKolBy)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 dark:border-slate-800 dark:bg-[#0f172a] dark:text-slate-200"
          >
            <option value="reach_degree">Gabungan Reach &amp; Degree Centrality</option>
            <option value="reach">Total Reach Tertinggi</option>
            <option value="degree">Degree Centrality Tertinggi</option>
          </select>
        </div>
      )}

      {/* Main Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0f172a]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Akun</th>
                <th className="px-4 py-3">Platform</th>
                <th className="px-4 py-3 text-right">Followers</th>
                <th className="px-4 py-3 text-right">Total Reach</th>
                <th className="px-4 py-3 text-right">Degree Centrality</th>
                <th className="px-4 py-3 text-right">Avg Sentimen</th>
                {tab === 'influencers' ? (
                  <th className="px-4 py-3 text-right">Influence Score</th>
                ) : (
                  <>
                    <th className="px-4 py-3 text-right">Cosine Sim.</th>
                    <th className="px-4 py-3 text-right">Bot Risk</th>
                    <th className="px-4 py-3">Sinyal Anomali</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {(tab === 'influencers' ? topKols : suspectedBots).map((acc) => (
                <tr
                  key={acc.username}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {acc.authorName}
                    </div>
                    <div className="text-slate-400">@{acc.username}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {acc.platforms.map((p) => (
                        <span
                          key={p}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatCompactNumber(acc.followers)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-white">
                    {formatCompactNumber(acc.totalReach)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="font-bold text-sky-500">{acc.degreeCentrality}</span>
                    <span className="ml-1 text-[10px] text-slate-400">
                      (in:{acc.inDegree})
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={`font-bold ${
                        acc.avgSentiment >= 0.05
                          ? 'text-emerald-500'
                          : acc.avgSentiment <= -0.05
                            ? 'text-rose-500'
                            : 'text-slate-400'
                      }`}
                    >
                      {acc.avgSentiment > 0 ? '+' : ''}
                      {acc.avgSentiment.toFixed(2)}
                    </span>
                  </td>
                  {tab === 'influencers' ? (
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center rounded-full bg-sky-500/15 px-2.5 py-0.5 font-bold text-sky-500">
                        {acc.influenceScore}/100
                      </span>
                    </td>
                  ) : (
                    <>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`font-bold ${
                            acc.maxCosineSimilarity > 85 ? 'text-rose-500' : 'text-slate-400'
                          }`}
                        >
                          {acc.maxCosineSimilarity > 0 ? `${acc.maxCosineSimilarity}%` : '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-flex items-center rounded-full bg-rose-500/15 px-2.5 py-0.5 font-bold text-rose-500">
                          {acc.botRiskScore}/100
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {acc.signals.map((sig, i) => (
                            <span
                              key={i}
                              className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-600 dark:text-amber-300"
                            >
                              {sig}
                            </span>
                          ))}
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
