'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Globe,
  Hash,
  Plus,
  Radar,
  RefreshCw,
  ShieldBan,
  X,
} from 'lucide-react';
import { useDashboard } from '@/context/DashboardContext';
import { PLATFORM_META } from '@/lib/analytics';
import type { PlatformType } from '@/types/database';

interface AddProjectModalProps {
  open: boolean;
  onClose: () => void;
}

const ALL_PLATFORMS: PlatformType[] = ['x', 'instagram', 'tiktok', 'youtube', 'facebook', 'news'];

const QUICK_KEYWORD_PRESETS = [
  'TransportasiPublik',
  'SubsidiEV',
  'PajakDigital',
  'EkonomiDigital',
  'LayananPublik',
];

export function AddProjectModal({ open, onClose }: AddProjectModalProps) {
  const router = useRouter();
  const { refreshData, setProjectId, showToast } = useDashboard();

  const [step, setStep] = useState<1 | 2>(1);
  const [projectName, setProjectName] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [keywords, setKeywords] = useState<string[]>([]);
  const [negInput, setNegInput] = useState('');
  const [negativeKeywords, setNegativeKeywords] = useState<string[]>(['spam', 'judi']);
  const [showNegativeSection, setShowNegativeSection] = useState(false);
  const [language, setLanguage] = useState<'id' | 'en' | 'all'>('id');
  const [sources, setSources] = useState<PlatformType[]>([...ALL_PLATFORMS]);
  const [crawlLiveOnCreate, setCrawlLiveOnCreate] = useState(true);
  const [selectedLimit, setSelectedLimit] = useState<100 | 500 | 1000>(500);
  const [progressMessage, setProgressMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const booleanPreview = useMemo(() => {
    const posPart =
      keywords.length > 0
        ? `(${keywords.map((k) => `"${k}"`).join(' OR ')})`
        : '("Masukkan kata kunci")';
    const negPart =
      negativeKeywords.length > 0
        ? ` NOT (${negativeKeywords.map((k) => `"${k}"`).join(' OR ')})`
        : '';
    return `${posPart}${negPart}`;
  }, [keywords, negativeKeywords]);

  if (!open) return null;

  const resetForm = () => {
    setStep(1);
    setProjectName('');
    setKeywordInput('');
    setKeywords([]);
    setNegInput('');
    setNegativeKeywords(['spam', 'judi']);
    setShowNegativeSection(false);
    setLanguage('id');
    setSources([...ALL_PLATFORMS]);
    setCrawlLiveOnCreate(true);
    setSelectedLimit(500);
    setProgressMessage(null);
  };

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

  const addKeyword = (raw: string) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setKeywords((prev) => {
      const next = [...prev];
      for (const p of parts) {
        if (!next.some((existing) => existing.toLowerCase() === p.toLowerCase())) {
          next.push(p);
        }
      }
      if (!projectName.trim() && next[0]) {
        setProjectName(`Monitor ${next[0]}`);
      }
      return next;
    });
    setKeywordInput('');
  };

  const addNegKeyword = (raw: string) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setNegativeKeywords((prev) => {
      const next = [...prev];
      for (const p of parts) {
        if (!next.some((existing) => existing.toLowerCase() === p.toLowerCase())) {
          next.push(p);
        }
      }
      return next;
    });
    setNegInput('');
  };

  const toggleSource = (p: PlatformType) => {
    setSources((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((item) => item !== p) : prev) : [...prev, p]
    );
  };

  const handleCreate = async () => {
    const finalKeywords =
      keywords.length > 0
        ? keywords
        : keywordInput.trim()
          ? [keywordInput.trim()]
          : [];

    if (finalKeywords.length === 0) {
      showToast('Tambahkan minimal 1 kata kunci untuk dipantau.');
      return;
    }

    const finalName = projectName.trim() || `Monitor ${finalKeywords[0]}`;
    setSubmitting(true);
    setProgressMessage('Menyimpan proyek baru...');
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: finalName,
          keywords: finalKeywords,
          negative_keywords: negativeKeywords,
          language,
          sources,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Gagal membuat proyek baru.');
        return;
      }

      const createdProjectId: string | undefined = data.project?.id;
      let crawledMentions = 0;
      let crawledEdges = 0;
      let crawlEngine = '';

      if (crawlLiveOnCreate && createdProjectId) {
        setProgressMessage(
          'Sedang menarik data dari internet & menganalisis sentimen via Gemini...'
        );
        const crawlRes = await fetch('/api/crawl', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            project_id: createdProjectId,
            maxTweets: selectedLimit,
          }),
        });
        const crawlData = await crawlRes.json().catch(() => ({}));
        if (crawlRes.ok) {
          crawledMentions = Number(crawlData.mentionsInserted) || 0;
          crawledEdges = Number(crawlData.interactionsInserted) || 0;
          crawlEngine = crawlData.engine || '';
        } else {
          showToast(
            `Proyek dibuat, namun live crawl gagal: ${crawlData.error || 'Coba Fetch Live Data lagi.'}`
          );
        }
      }

      await refreshData();
      if (createdProjectId) {
        setProjectId(createdProjectId);
      }

      if (crawlLiveOnCreate) {
        showToast(
          `Proyek "${finalName}" dibuat! +${crawledMentions} data live & +${crawledEdges} relasi SNA tersimpan${crawlEngine ? ` (${crawlEngine})` : ''}.`
        );
      } else {
        showToast(`Proyek "${finalName}" berhasil dibuat.`);
      }

      resetForm();
      onClose();
      router.push('/dashboard');
    } finally {
      setSubmitting(false);
      setProgressMessage(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0c1324]">
        {/* Modal Header (Brand24 Style) */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-[#0f172a]">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                Langkah {step} dari 2
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Add New Monitoring Project
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {step === 1
                ? 'Masukkan kata kunci, tagar, atau nama brand yang ingin Anda pantau di media sosial & berita.'
                : 'Konfirmasi cakupan sumber data dan metode pengumpulan percakapan awal.'}
            </p>
          </div>
          <button
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="h-1 w-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-all duration-300"
            style={{ width: step === 1 ? '50%' : '100%' }}
          />
        </div>

        {/* Body */}
        <div className="max-h-[75vh] overflow-y-auto p-6 space-y-5 text-xs">
          {step === 1 ? (
            <>
              {/* Keywords Tag Input */}
              <div>
                <label className="mb-1.5 flex items-center justify-between font-semibold text-slate-700 dark:text-slate-200">
                  <span>Kata Kunci, Tagar, atau @Akun Target *</span>
                  <span className="text-[11px] font-normal text-slate-400">
                    Tekan Enter atau koma (,) untuk menambah
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 focus-within:border-sky-500 dark:border-slate-700 dark:bg-slate-900">
                  {keywords.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-600 dark:text-sky-300"
                    >
                      <Hash className="h-3 w-3 opacity-70" />
                      {kw}
                      <button
                        type="button"
                        onClick={() => setKeywords((prev) => prev.filter((item) => item !== kw))}
                        className="ml-0.5 rounded hover:text-rose-500 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addKeyword(keywordInput);
                      } else if (e.key === 'Backspace' && !keywordInput && keywords.length > 0) {
                        setKeywords((prev) => prev.slice(0, -1));
                      }
                    }}
                    placeholder={
                      keywords.length === 0
                        ? 'Contoh: SubsidiEV, TransportasiPublik, @kemenhub151...'
                        : 'Tambah kata kunci lain...'
                    }
                    className="min-w-[180px] flex-1 bg-transparent py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
                  />
                  {keywordInput.trim() && (
                    <button
                      type="button"
                      onClick={() => addKeyword(keywordInput)}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-400 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Tambah
                    </button>
                  )}
                </div>

                {/* Preset Suggestions */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Saran cepat:</span>
                  {QUICK_KEYWORD_PRESETS.filter((p) => !keywords.includes(p)).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => addKeyword(preset)}
                      className="rounded-full border border-slate-200 px-2.5 py-0.5 text-[11px] text-slate-600 hover:border-sky-500/40 hover:text-sky-500 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Project Name & Language */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block font-semibold text-slate-700 dark:text-slate-200">
                    Nama Proyek Monitoring
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="Otomatis terisi dari kata kunci pertama..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                    <Globe className="h-3.5 w-3.5 text-sky-500" />
                    Bahasa Utama
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as typeof language)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="id">Bahasa Indonesia</option>
                    <option value="en">English</option>
                    <option value="all">Semua Bahasa</option>
                  </select>
                </div>
              </div>

              {/* Sources Selection (Brand24 style pills) */}
              <div>
                <label className="mb-2 block font-semibold text-slate-700 dark:text-slate-200">
                  Sumber Kanal yang Dipantau
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_PLATFORMS.map((p) => {
                    const active = sources.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => toggleSource(p)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? 'border-sky-500/40 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                            : 'border-slate-200 text-slate-400 hover:border-slate-300 dark:border-slate-800'
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: PLATFORM_META[p].color }}
                        />
                        {PLATFORM_META[p].label}
                        {active && <Check className="h-3 w-3" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Excluded / Negative Keywords Toggle */}
              <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNegativeSection((v) => !v)}
                  className="flex w-full items-center justify-between font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <ShieldBan className="h-3.5 w-3.5 text-rose-500" />
                    Filter Kata Pengecualian / Negative Keywords ({negativeKeywords.length})
                  </span>
                  <span className="text-[11px] text-sky-500">
                    {showNegativeSection ? 'Sembunyikan' : 'Atur Pengecualian'}
                  </span>
                </button>

                {showNegativeSection && (
                  <div className="mt-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-900">
                      {negativeKeywords.map((nkw) => (
                        <span
                          key={nkw}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-500"
                        >
                          !{nkw}
                          <button
                            type="button"
                            onClick={() =>
                              setNegativeKeywords((prev) => prev.filter((item) => item !== nkw))
                            }
                            className="cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        value={negInput}
                        onChange={(e) => setNegInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            addNegKeyword(negInput);
                          }
                        }}
                        placeholder="Tambah kata negatif (cth: slot, hoax)..."
                        className="min-w-[160px] flex-1 bg-transparent text-xs focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Live Boolean Query Preview */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Pratinjau Query Pemantauan (Boolean)
                </div>
                <code className="mt-1 block break-words text-[11px] text-sky-600 dark:text-sky-400">
                  {booleanPreview}
                </code>
              </div>
            </>
          ) : (
            <>
              {/* Step 2: Summary & Collection Mode */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Nama Proyek</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {projectName.trim() || `Monitor ${keywords[0] || keywordInput || 'Baru'}`}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span className="text-slate-400 shrink-0">Kata Kunci</span>
                  <div className="flex flex-wrap justify-end gap-1">
                    {(keywords.length > 0 ? keywords : [keywordInput.trim()]).filter(Boolean).map((k) => (
                      <span
                        key={k}
                        className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-500"
                      >
                        #{k}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Sumber Aktif</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {sources.map((s) => PLATFORM_META[s].shortLabel).join(', ')}
                  </span>
                </div>
              </div>

              {/* Initial Collection Option */}
              <div className="space-y-2.5">
                <label className="block font-semibold text-slate-700 dark:text-slate-200">
                  Pengumpulan Data Awal (Initial Collection)
                </label>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => !submitting && setCrawlLiveOnCreate(true)}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !submitting) {
                      e.preventDefault();
                      setCrawlLiveOnCreate(true);
                    }
                  }}
                  className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                    crawlLiveOnCreate
                      ? 'border-emerald-500/50 bg-emerald-500/10'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-500">
                    <Radar className="h-4 w-4" />
                  </div>
                  <div className="flex-1">
                    <div className="font-bold text-slate-900 dark:text-white">
                      Tarik Data Live dari Internet Sekarang (Apify &amp; Berita Daring)
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Langsung mengeksekusi <code>POST /api/crawl</code> dari Google News RSS, Apify
                      Actor, dan Serper API sesuai kata kunci lalu menganalisis sentimen serta
                      relasi SNA via Gemini 2.5 Flash.
                    </p>

                    {crawlLiveOnCreate && (
                      <div className="mt-3 pt-2.5 border-t border-emerald-500/20">
                        <div className="mb-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          Target Jumlah Data yang Ditarik:
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { value: 100 as const, label: '100 Data (Cepat)' },
                            { value: 500 as const, label: '500 Data (Standar SNA)' },
                            { value: 1000 as const, label: '1.000 Data (Deep Network)' },
                          ].map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              disabled={submitting}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedLimit(opt.value);
                              }}
                              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-all cursor-pointer ${
                                selectedLimit === opt.value
                                  ? 'border-emerald-500 bg-emerald-500 text-white shadow-xs'
                                  : 'border-slate-200 bg-white/70 text-slate-700 hover:border-emerald-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setCrawlLiveOnCreate(false)}
                  className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                    !crawlLiveOnCreate
                      ? 'border-sky-500/50 bg-sky-500/10'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-500/20 text-slate-400">
                    <Plus className="h-4 w-4" />
                  </div>
                  <div className="flex-1">
                    <div className="font-bold text-slate-900 dark:text-white">
                      Buat Proyek Kosong (Ingest via API / Upload CSV Nanti)
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Proyek dibuat kosong siap menerima data dari webhook{' '}
                      <code>POST /api/ingest</code> atau unggahan CSV/Excel di menu Settings.
                    </p>
                  </div>
                </button>

                {submitting && progressMessage && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2.5 text-xs font-medium text-sky-600 dark:text-sky-300">
                    <RefreshCw className="h-4 w-4 shrink-0 animate-spin" />
                    <span>{progressMessage}</span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5 dark:border-slate-800 dark:bg-[#0f172a]">
          {step === 1 ? (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (keywordInput.trim()) addKeyword(keywordInput);
                  if (keywords.length === 0 && !keywordInput.trim()) {
                    showToast('Masukkan minimal 1 kata kunci terlebih dahulu.');
                    return;
                  }
                  setStep(2);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors cursor-pointer"
              >
                Lanjut ke Ringkasan
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Kembali
              </button>
              <button
                type="button"
                onClick={handleCreate}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 px-5 py-2 text-xs font-semibold text-white shadow-md hover:from-emerald-400 hover:to-sky-400 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                {submitting ? 'Membuat Proyek...' : 'Create Project'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
