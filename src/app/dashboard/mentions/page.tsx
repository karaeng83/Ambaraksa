'use client';

import React, { useMemo, useState } from 'react';
import {
  AtSign,
  Bot,
  ExternalLink,
  FlaskConical,
  MessageSquareText,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { useDashboard } from '@/context/DashboardContext';
import { PLATFORM_META, formatCompactNumber } from '@/lib/analytics';
import { analyzeMentionContent } from '@/lib/content-analysis';
import type { Mention, PlatformType } from '@/types/database';

export default function MentionsFeedPage() {
  const {
    filteredMentions,
    filters,
    projects,
    projectTargetAccounts,
    setTargetAccount,
    refreshData,
    showToast,
  } = useDashboard();
  const [sortBy, setSortBy] = useState<'recent' | 'reach' | 'engagement' | 'negative'>('recent');
  const [visibleCount, setVisibleCount] = useState(25);
  const [selectedMention, setSelectedMention] = useState<Mention | null>(null);

  // Interactive VADER-ID Analyzer & Ingestion Modal
  const [showAnalyzeModal, setShowAnalyzeModal] = useState(false);
  const [draftUsername, setDraftUsername] = useState('warga_digital_id');
  const [draftPlatform, setDraftPlatform] = useState<PlatformType>('x');
  const [draftText, setDraftText] = useState(
    'Integrasi tarif transportasi publik sekarang jauh lebih nyaman dan transparan! Mantap 👏 #TransportasiPublik'
  );
  const [analyzeOutput, setAnalyzeOutput] = useState<{
    compound: number;
    sentiment: string;
    emotion: string;
    matchedTerms: Array<{ term: string; valence: number }>;
    botScore: number;
    botSignals: string[];
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const sortedMentions = useMemo(() => {
    const arr = [...filteredMentions];
    if (sortBy === 'reach') arr.sort((a, b) => b.reach - a.reach);
    else if (sortBy === 'engagement') arr.sort((a, b) => b.engagement_count - a.engagement_count);
    else if (sortBy === 'negative') arr.sort((a, b) => a.sentiment_score - b.sentiment_score);
    else {
      arr.sort(
        (a, b) => new Date(b.published_at).getTime() - new Date(a.published_at).getTime()
      );
    }
    return arr;
  }, [filteredMentions, sortBy]);

  const displayed = sortedMentions.slice(0, visibleCount);

  const selectedAnalysis = useMemo(
    () => (selectedMention ? analyzeMentionContent(selectedMention) : null),
    [selectedMention]
  );

  const handleRunVaderPreview = async () => {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: draftText, username: draftUsername }),
    });
    const data = await res.json();
    if (data.vader) {
      setAnalyzeOutput({
        compound: data.vader.compound,
        sentiment: data.vader.sentiment,
        emotion: data.vader.emotion,
        matchedTerms: data.vader.matchedTerms || [],
        botScore: data.botRisk?.score || 0,
        botSignals: data.botRisk?.signals || [],
      });
    }
  };

  const handleSaveNewMention = async () => {
    const targetProjectId =
      filters.projectId && filters.projectId !== 'all' ? filters.projectId : projects[0]?.id;
    if (!targetProjectId) {
      showToast('Buat atau pilih proyek terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/mentions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: targetProjectId,
          platform: draftPlatform,
          author_username: draftUsername,
          author_name: draftUsername,
          content: draftText,
        }),
      });
      if (res.ok) {
        await refreshData();
        setShowAnalyzeModal(false);
        showToast('Mention baru dianalisis via VADER-ID dan disimpan.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
            <MessageSquareText className="h-6 w-6 text-sky-500" />
            Mentions Feed
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            Menampilkan {sortedMentions.length} percakapan terfilter lengkap dengan skor sentimen
            VADER-ID &amp; kerangka analisis konten.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-[#0f172a] dark:text-slate-200"
          >
            <option value="recent">Urutkan: Terbaru</option>
            <option value="reach">Urutkan: Reach Tertinggi</option>
            <option value="engagement">Urutkan: Engagement Tertinggi</option>
            <option value="negative">Urutkan: Paling Negatif</option>
          </select>

          <button
            onClick={() => {
              setShowAnalyzeModal(true);
              setAnalyzeOutput(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-400 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Analisis &amp; Tambah Mention
          </button>
        </div>
      </div>

      {/* Quick Filter: Monitored Target Accounts */}
      {projectTargetAccounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-[#0f172a]">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
            <AtSign className="h-3.5 w-3.5 text-sky-500" />
            Filter Akun Target:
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
                {ta.label && <span className="opacity-70">({ta.label})</span>}
              </button>
            );
          })}
        </div>
      )}

      {/* Feed List */}
      <div className="space-y-3">
        {displayed.map((m) => (
          <article
            key={m.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-sky-500/40 dark:border-slate-800/90 dark:bg-[#0f172a]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase text-white"
                  style={{ backgroundColor: PLATFORM_META[m.platform].color }}
                >
                  {PLATFORM_META[m.platform].label}
                </span>
                <span className="font-bold text-slate-900 dark:text-white">{m.author_name}</span>
                <span className="text-slate-400">@{m.author_username}</span>
                <span className="text-slate-400">
                  • {formatCompactNumber(m.author_followers)} followers
                </span>
                {m.is_bot_suspected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-500">
                    <Bot className="h-3 w-3" /> Suspected Bot/Buzzer
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    m.sentiment === 'positive'
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : m.sentiment === 'negative'
                        ? 'bg-rose-500/15 text-rose-500'
                        : 'bg-slate-500/15 text-slate-400'
                  }`}
                >
                  {m.sentiment.toUpperCase()} ({m.sentiment_score.toFixed(2)})
                </span>
                <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] capitalize text-slate-500 dark:border-slate-700 dark:text-slate-300">
                  {m.emotion}
                </span>
              </div>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {m.content}
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-4">
                <span>
                  Reach: <strong className="text-slate-800 dark:text-slate-200">{formatCompactNumber(m.reach)}</strong>
                </span>
                <span>
                  Engagement:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {formatCompactNumber(m.engagement_count)}
                  </strong>
                </span>
                <span>
                  {new Date(m.published_at).toLocaleString('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedMention(m)}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/12 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-500/20 dark:text-indigo-400 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  Decode Konten
                </button>
                <a
                  href={m.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Sumber <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </article>
        ))}

        {visibleCount < sortedMentions.length && (
          <div className="flex justify-center pt-2">
            <button
              onClick={() => setVisibleCount((c) => c + 25)}
              className="rounded-xl border border-slate-200 bg-white px-5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0f172a] dark:text-slate-200 cursor-pointer"
            >
              Muat Lebih Banyak ({sortedMentions.length - visibleCount} tersisa)
            </button>
          </div>
        )}
      </div>

      {/* Content Analysis Drawer (social-content-analysis-skill-main) */}
      {selectedMention && selectedAnalysis && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="h-full w-full max-w-lg overflow-y-auto border-l border-slate-800 bg-white p-6 dark:bg-[#0c1324]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Social Content Intelligence Decode
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  @{selectedMention.author_username} • {PLATFORM_META[selectedMention.platform].label}
                </p>
              </div>
              <button
                onClick={() => setSelectedMention(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-900">
                <div className="font-semibold uppercase tracking-wider text-slate-400">
                  1. Pesan Inti (Core Message)
                </div>
                <p className="mt-1 text-sm text-slate-800 dark:text-slate-100">
                  {selectedAnalysis.coreMessage}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="font-semibold text-slate-400">2. Format &amp; Hook</div>
                  <div className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                    {selectedAnalysis.formatEstimate}
                  </div>
                  <div className="mt-1 text-slate-500 dark:text-slate-400">
                    {selectedAnalysis.hookSignal}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="font-semibold text-slate-400">3. Audiens &amp; Niat</div>
                  <div className="mt-1 text-slate-800 dark:text-slate-200">
                    {selectedAnalysis.audienceIntent}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="font-semibold text-slate-400">4. Pemicu Emosi &amp; Sinyal Tema</div>
                <div className="mt-1 font-medium text-sky-500">
                  {selectedAnalysis.emotionalTrigger}
                </div>
                <div className="mt-1 text-slate-600 dark:text-slate-300">
                  {selectedAnalysis.commentThemeSignal}
                </div>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                <div className="font-semibold text-amber-500">5. Risiko &amp; Catatan Bukti</div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-300">
                  {selectedAnalysis.riskAndCaveats.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
                <div className="font-semibold text-emerald-500">
                  6. Ide Aksi &amp; Konten Respons
                </div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-300">
                  {selectedAnalysis.reusableIdeas.map((idea, i) => (
                    <li key={i}>{idea}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive VADER-ID Test & Add Modal */}
      {showAnalyzeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0c1324]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <FlaskConical className="h-4 w-4 text-sky-500" />
                Uji VADER-ID &amp; Tambah Percakapan
              </h3>
              <button
                onClick={() => setShowAnalyzeModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-500">Username</label>
                  <input
                    value={draftUsername}
                    onChange={(e) => setDraftUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-500">Platform</label>
                  <select
                    value={draftPlatform}
                    onChange={(e) => setDraftPlatform(e.target.value as PlatformType)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="x">X (Twitter)</option>
                    <option value="instagram">Instagram</option>
                    <option value="tiktok">TikTok</option>
                    <option value="youtube">YouTube</option>
                    <option value="facebook">Facebook</option>
                    <option value="news">Berita Daring</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-500">
                  Konten Percakapan (Bahasa Indonesia / Inggris)
                </label>
                <textarea
                  rows={4}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                />
              </div>

              {analyzeOutput && (
                <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      Hasil Skor VADER-ID: {analyzeOutput.compound.toFixed(3)} (
                      {analyzeOutput.sentiment.toUpperCase()})
                    </span>
                    <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 font-semibold text-indigo-400">
                      Emosi: {analyzeOutput.emotion}
                    </span>
                  </div>
                  {analyzeOutput.matchedTerms.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {analyzeOutput.matchedTerms.map((t, idx) => (
                        <span
                          key={idx}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            t.valence > 0
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-rose-500/15 text-rose-500'
                          }`}
                        >
                          {t.term}: {t.valence > 0 ? `+${t.valence}` : t.valence}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Skor Risiko Bot Username: <strong>{analyzeOutput.botScore}/100</strong>
                    {analyzeOutput.botSignals.length > 0
                      ? ` (${analyzeOutput.botSignals.join(', ')})`
                      : ' (Organik)'}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={handleRunVaderPreview}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Uji Skor VADER-ID
                </button>
                <button
                  onClick={handleSaveNewMention}
                  disabled={submitting}
                  className="rounded-xl bg-sky-500 px-4 py-2 font-semibold text-white hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan ke Feed'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
