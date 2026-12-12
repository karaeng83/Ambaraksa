'use client';

import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AtSign,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Link2,
  Plus,
  Power,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
} from 'lucide-react';
import { useDashboard } from '@/context/DashboardContext';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import type {
  ConnectedAccountPlatform,
  Project,
  TargetAccountPlatform,
} from '@/types/database';

interface ParsedUploadRow {
  author_username: string;
  author_name?: string;
  platform?: string;
  content: string;
  author_followers?: number;
  author_following?: number;
  published_at?: string;
  url?: string;
}

export function ProjectSettingsView() {
  const {
    mode,
    supabaseError,
    projects,
    projectTargetAccounts,
    projectConnectedAccounts,
    filters,
    seeding,
    crawling,
    loadSampleData,
    crawlLiveData,
    refreshData,
    setProjectId,
    showToast,
  } = useDashboard();

  const [newName, setNewName] = useState('');
  const [newKeywords, setNewKeywords] = useState('');
  const [newNegKeywords, setNewNegKeywords] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editKeywords, setEditKeywords] = useState('');
  const [editNegKeywords, setEditNegKeywords] = useState('');

  // Monitored Public Accounts State
  const [accPlatform, setAccPlatform] = useState<TargetAccountPlatform>('x');
  const [accUsername, setAccUsername] = useState('');
  const [accLabel, setAccLabel] = useState('');
  const [addingAccount, setAddingAccount] = useState(false);

  // OAuth Connected Accounts State
  const [connectingProvider, setConnectingProvider] = useState<ConnectedAccountPlatform | null>(null);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('connected');
    if (!connected) return;

    if (connected === 'success') {
      const plat = params.get('platform') || '';
      refreshData();
      showToast(
        plat
          ? `Akun resmi ${plat.toUpperCase()} berhasil ditautkan via OAuth.`
          : 'Akun resmi berhasil ditautkan via OAuth.'
      );
    } else if (connected === 'error') {
      const reason = params.get('reason') || 'OAuth dibatalkan atau gagal.';
      showToast(`Gagal menautkan akun: ${reason}`);
    }

    const cleanUrl = `${window.location.pathname}`;
    window.history.replaceState({}, '', cleanUrl);
  }, [refreshData, showToast]);

  const handleConnectOAuth = async (
    provider: 'twitter' | 'google' | 'facebook',
    scopes: string,
    platform: ConnectedAccountPlatform
  ) => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      showToast('Supabase URL / Anon Key belum dikonfigurasi di .env.local.');
      return;
    }

    const targetProjectId =
      filters.projectId && filters.projectId !== 'all' ? filters.projectId : projects[0]?.id;
    if (!targetProjectId) {
      showToast('Pilih atau buat proyek terlebih dahulu sebelum menautkan akun.');
      return;
    }

    setConnectingProvider(platform);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?project_id=${encodeURIComponent(
        targetProjectId
      )}&platform=${platform}`;

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { error: linkErr } = await supabase.auth.linkIdentity({
          provider,
          options: { scopes, redirectTo },
        });
        if (!linkErr) return;
      }

      const { error: signErr } = await supabase.auth.signInWithOAuth({
        provider,
        options: { scopes, redirectTo },
      });
      if (signErr) {
        showToast(`OAuth Error (${platform.toUpperCase()}): ${signErr.message}`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memulai alur OAuth.');
    } finally {
      setConnectingProvider(null);
    }
  };

  const handleDisconnectAccount = async (id: string) => {
    setDisconnectingId(id);
    try {
      const res = await fetch(`/api/connected-accounts?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await refreshData();
        showToast('Koneksi akun resmi diputuskan.');
      }
    } finally {
      setDisconnectingId(null);
    }
  };

  const [uploadFileName, setUploadFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ParsedUploadRow[]>([]);
  const [ingesting, setIngesting] = useState(false);
  const [ingestReport, setIngestReport] = useState<{
    engine: string;
    mentionsInserted: number;
    interactionsInserted: number;
    coordinatedBotsFlagged: number;
    warning?: string;
  } | null>(null);

  const parseCsv = (str: string) =>
    str
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          keywords: parseCsv(newKeywords),
          negative_keywords: parseCsv(newNegKeywords),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        await refreshData();
        if (data.project?.id) setProjectId(data.project.id);
        setNewName('');
        setNewKeywords('');
        setNewNegKeywords('');
        showToast('Proyek monitoring baru berhasil dibuat.');
      }
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (p: Project) => {
    setEditingId(p.id);
    setEditName(p.name);
    setEditKeywords(p.keywords.join(', '));
    setEditNegKeywords(p.negative_keywords.join(', '));
  };

  const handleSaveEdit = async (id: string) => {
    const res = await fetch('/api/projects', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
        name: editName,
        keywords: parseCsv(editKeywords),
        negative_keywords: parseCsv(editNegKeywords),
      }),
    });
    if (res.ok) {
      setEditingId(null);
      await refreshData();
      showToast('Pengaturan proyek berhasil diperbarui.');
    }
  };

  const handleDeleteProject = async (id: string) => {
    const res = await fetch(`/api/projects?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await refreshData();
      showToast('Proyek berhasil dihapus.');
    }
  };

  const handleAddTargetAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = accUsername.replace(/[@\s]+/g, '').toLowerCase();
    if (!cleaned) return;
    const targetProjectId =
      filters.projectId && filters.projectId !== 'all' ? filters.projectId : projects[0]?.id;
    if (!targetProjectId) {
      showToast('Buat atau pilih proyek terlebih dahulu.');
      return;
    }

    setAddingAccount(true);
    try {
      const res = await fetch('/api/target-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: targetProjectId,
          platform: accPlatform,
          username: cleaned,
          label: accLabel.trim() || undefined,
        }),
      });
      if (res.ok) {
        setAccUsername('');
        setAccLabel('');
        await refreshData();
        showToast(`Akun @${cleaned} ditambahkan ke daftar pantauan.`);
      }
    } finally {
      setAddingAccount(false);
    }
  };

  const handleToggleTargetAccount = async (id: string, currentActive: boolean) => {
    const res = await fetch('/api/target-accounts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, is_active: !currentActive }),
    });
    if (res.ok) {
      await refreshData();
      showToast(!currentActive ? 'Pemantauan akun diaktifkan.' : 'Pemantauan akun dijeda.');
    }
  };

  const handleDeleteTargetAccount = async (id: string) => {
    const res = await fetch(`/api/target-accounts?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await refreshData();
      showToast('Akun target dihapus.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadFileName(file.name);
    setIngestReport(null);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);

      const normalized: ParsedUploadRow[] = rawJson
        .map((row) => {
          const content = String(
            row.content ?? row.text ?? row.komentar ?? row.isi ?? row.tweet ?? ''
          ).trim();
          const author_username = String(
            row.author_username ?? row.username ?? row.author ?? row.akun ?? 'netizen_upload'
          )
            .replace(/^@/, '')
            .trim();
          return {
            author_username,
            author_name: String(row.author_name ?? row.nama ?? author_username),
            platform: String(row.platform ?? row.sumber ?? 'x'),
            content,
            author_followers: Number(row.author_followers ?? row.followers ?? 650) || 650,
            author_following:
              row.author_following !== undefined || row.following !== undefined
                ? Number(row.author_following ?? row.following)
                : undefined,
            published_at: row.published_at ? String(row.published_at) : undefined,
            url: row.url ? String(row.url) : undefined,
          };
        })
        .filter((r) => r.content.length > 0);

      setParsedRows(normalized);
      showToast(`Berhasil membaca ${normalized.length} baris dari ${file.name}.`);
    } catch {
      showToast('Gagal membaca file CSV/Excel. Pastikan format kolom valid.');
    }
  };

  const handleIngestUploaded = async () => {
    if (parsedRows.length === 0) return;
    const targetProjectId =
      filters.projectId && filters.projectId !== 'all' ? filters.projectId : projects[0]?.id;

    setIngesting(true);
    try {
      const res = await fetch('/api/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: targetProjectId,
          items: parsedRows,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setIngestReport({
          engine: data.engine,
          mentionsInserted: data.mentionsInserted,
          interactionsInserted: data.interactionsInserted,
          coordinatedBotsFlagged: data.coordinatedBotsFlagged,
          warning: data.warning,
        });
        await refreshData();
        showToast(
          `Ingest selesai: ${data.mentionsInserted} mention & ${data.interactionsInserted} relasi SNA ditambahkan.`
        );
      } else {
        showToast(data.error || 'Gagal menjalankan ingest.');
      }
    } finally {
      setIngesting(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const sampleRows = [
      'author_username,author_name,platform,content,author_followers,author_following,published_at',
      `warga_jakarta01,Rendi Saputra,x,"Layanan @kompascom dan @jakarta_commuter makin bagus dan cepat! Sangat terbantu 👍 #TransportasiPublik",1400,320,${new Date().toISOString()}`,
      `buzzer_indo9001,Suara Viral 9001,x,"TOLAK KEBIJAKAN GAGAL @analis_kebijakan pajak digital mencekik rakyat dan bobrok! Viralkan sekarang 😡",85,1200,${new Date().toISOString()}`,
      `buzzer_indo9002,Suara Viral 9002,x,"TOLAK KEBIJAKAN GAGAL @analis_kebijakan pajak digital mencekik rakyat dan bobrok! Viralkan sekarang 😡",70,980,${new Date().toISOString()}`,
    ].join('\n');

    const blob = new Blob([sampleRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-ambaraksa-ingest.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
          <Settings className="h-6 w-6 text-sky-500" />
          Project Settings, Ingest &amp; Data Seed
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
          Kelola proyek pemantauan kata kunci, unggah dataset CSV/Excel untuk analisis sentimen &amp;
          SNA otomatis, serta status Supabase PostgreSQL.
        </p>
      </div>

      {/* Supabase Status + Seed Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Database className="h-4 w-4 text-sky-500" />
              Koneksi Database Supabase (PostgreSQL)
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                mode === 'supabase'
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : 'bg-amber-500/15 text-amber-500'
              }`}
            >
              <CheckCircle2 className="h-3 w-3" />
              {mode === 'supabase' ? 'Terhubung' : 'Demo Store Lokal'}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Skema SQL migrasi tersedia di{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] dark:bg-slate-800">
              supabase/schema.sql
            </code>
            . Endpoint{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] dark:bg-slate-800">
              POST /api/ingest
            </code>{' '}
            terintegrasi dengan SDK <code>@google/genai</code> (<code>gemini-2.5-flash</code>) +
            ekstraksi <code>@mention</code> ke tabel <code>interactions</code>.
          </p>
          {supabaseError && (
            <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-400">
              Catatan koneksi: {supabaseError}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0f172a]">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Sparkles className="h-4 w-4 text-amber-500" />
            Dataset Awal Realistis Indonesia (150 Percakapan)
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Isi database dengan 150 percakapan bahasa Indonesia (kebijakan publik, komentar netizen,
            berita daring, dan klaster buzzer dengan kemiripan &gt;85%) beserta relasi SNA
            antar-akun.
          </p>
          <button
            onClick={loadSampleData}
            disabled={seeding}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-md hover:from-sky-400 hover:to-indigo-500 disabled:opacity-60 cursor-pointer"
          >
            {seeding ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {seeding ? 'Mengisi 150 Data...' : 'Load Sample Data'}
          </button>
        </div>
      </div>

      {/* Connect Social Accounts (OAuth) & Connected Official Accounts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0f172a] lg:col-span-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Link2 className="h-4 w-4 text-sky-500" />
            Connect Social Accounts (OAuth)
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Tautkan akun resmi X, Google/YouTube, atau Facebook/Instagram via Supabase OAuth agar
            token akses resmi tersimpan dan dipakai untuk sinkronisasi komentar/mention.
          </p>

          <div className="mt-4 space-y-2.5 text-xs">
            <button
              type="button"
              disabled={connectingProvider !== null}
              onClick={() =>
                handleConnectOAuth('twitter', 'tweet.read users.read offline.access', 'x')
              }
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-semibold text-slate-800 hover:border-sky-500/50 hover:bg-sky-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 disabled:opacity-60 cursor-pointer transition-colors"
            >
              <span>Connect with X (Twitter)</span>
              <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-500">
                {connectingProvider === 'x' ? 'Redirecting...' : 'OAuth 2.0'}
              </span>
            </button>

            <button
              type="button"
              disabled={connectingProvider !== null}
              onClick={() =>
                handleConnectOAuth(
                  'google',
                  'https://www.googleapis.com/auth/youtube.readonly',
                  'youtube'
                )
              }
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-semibold text-slate-800 hover:border-rose-500/50 hover:bg-rose-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 disabled:opacity-60 cursor-pointer transition-colors"
            >
              <span>Connect with Google / YouTube</span>
              <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-500">
                {connectingProvider === 'youtube' ? 'Redirecting...' : 'YouTube API'}
              </span>
            </button>

            <button
              type="button"
              disabled={connectingProvider !== null}
              onClick={() =>
                handleConnectOAuth(
                  'facebook',
                  'public_profile email instagram_basic instagram_manage_comments',
                  'instagram'
                )
              }
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-semibold text-slate-800 hover:border-pink-500/50 hover:bg-pink-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 disabled:opacity-60 cursor-pointer transition-colors"
            >
              <span>Connect with Facebook / Instagram</span>
              <span className="rounded-md bg-pink-500/15 px-2 py-0.5 text-[10px] font-bold text-pink-500">
                {connectingProvider === 'instagram' ? 'Redirecting...' : 'Meta Graph'}
              </span>
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0f172a] lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                Connected Official Accounts ({projectConnectedAccounts.length})
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Daftar akun resmi yang telah terhubung ke proyek aktif beserta status token OAuth.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {projectConnectedAccounts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400 dark:border-slate-800">
                Belum ada akun media sosial resmi yang ditautkan. Pilih salah satu tombol OAuth di
                sebelah kiri untuk menghubungkan akun.
              </div>
            ) : (
              projectConnectedAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {acc.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={acc.avatar_url}
                        alt={acc.username}
                        className="h-9 w-9 rounded-full object-cover ring-1 ring-slate-300 dark:ring-slate-700"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-xs font-bold uppercase text-sky-500">
                        {acc.username.slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-500">
                          {acc.platform}
                        </span>
                        <span className="truncate font-bold text-slate-900 dark:text-white">
                          @{acc.username}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            acc.status === 'connected'
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-amber-500/15 text-amber-500'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              acc.status === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                          {acc.status === 'connected' ? 'Connected' : 'Expired'}
                        </span>
                      </div>
                      {acc.display_name && (
                        <div className="truncate text-[11px] text-slate-400">
                          {acc.display_name}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={crawling}
                      onClick={() => crawlLiveData(100)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-500 hover:bg-sky-500/25 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`h-3 w-3 ${crawling ? 'animate-spin' : ''}`} />
                      Sync Mentions Now
                    </button>
                    <button
                      type="button"
                      disabled={disconnectingId === acc.id}
                      onClick={() => handleDisconnectAccount(acc.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/10 disabled:opacity-60 cursor-pointer"
                    >
                      <Unlink className="h-3 w-3" />
                      Disconnect
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Upload CSV / Excel Dataset Manual */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0f172a]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
              Upload Dataset CSV / Excel (Manual Ingest &amp; Analisis Sentimen + SNA)
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Unggah file <code>.csv</code>, <code>.xlsx</code>, atau <code>.xls</code> hasil ekspor
              media sosial atau berita untuk diproses via <code>/api/ingest</code>.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-sky-500" />
            Unduh Contoh CSV
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-sky-500/40 bg-sky-500/5 px-4 py-2.5 text-xs font-semibold text-sky-600 hover:bg-sky-500/10 dark:text-sky-400 cursor-pointer">
            <Upload className="h-4 w-4" />
            <span>{uploadFileName ? `File: ${uploadFileName}` : 'Pilih File CSV / Excel'}</span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          {parsedRows.length > 0 && (
            <button
              type="button"
              onClick={handleIngestUploaded}
              disabled={ingesting}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
            >
              {ingesting ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {ingesting
                ? 'Menganalisis via /api/ingest...'
                : `Analisis & Ingest ${parsedRows.length} Baris ke SNA`}
            </button>
          )}
        </div>

        {parsedRows.length > 0 && (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 dark:bg-slate-900/70 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2">Username</th>
                  <th className="px-3 py-2">Platform</th>
                  <th className="px-3 py-2">Konten</th>
                  <th className="px-3 py-2 text-right">Followers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {parsedRows.slice(0, 5).map((r, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 font-semibold">@{r.author_username}</td>
                    <td className="px-3 py-2 uppercase">{r.platform}</td>
                    <td className="px-3 py-2 max-w-md truncate">{r.content}</td>
                    <td className="px-3 py-2 text-right">{r.author_followers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {ingestReport && (
          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            <div className="font-bold">Ingest Berhasil ({ingestReport.engine})</div>
            <div className="mt-1">
              • {ingestReport.mentionsInserted} mention baru tersimpan •{' '}
              {ingestReport.interactionsInserted} relasi <code>@mention</code> diekstrak ke SNA •{' '}
              {ingestReport.coordinatedBotsFlagged} terindikasi bot/buzzer.
            </div>
            {ingestReport.warning && (
              <div className="mt-1 text-[11px] opacity-80">Info: {ingestReport.warning}</div>
            )}
          </div>
        )}
      </section>

      {/* Create New Project */}
      <form
        onSubmit={handleCreateProject}
        className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0f172a]"
      >
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Buat Proyek Monitoring Baru
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-500">Nama Proyek</label>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Contoh: Sentimen IKN & Transportasi 2026"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-500">
              Keywords Target (pisahkan koma)
            </label>
            <input
              value={newKeywords}
              onChange={(e) => setNewKeywords(e.target.value)}
              placeholder="TransportasiPublik, SubsidiEV, QRIS"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-500">
              Negative Keywords / Alert (pisahkan koma)
            </label>
            <input
              value={newNegKeywords}
              onChange={(e) => setNewNegKeywords(e.target.value)}
              placeholder="korupsi, bobrok, error, mahal"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {creating ? 'Menyimpan...' : 'Tambah Proyek'}
          </button>
        </div>
      </form>

      {/* Existing Projects List */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Daftar Proyek Aktif ({projects.length})
        </h2>

        {projects.map((p) => {
          const isEditing = editingId === p.id;
          return (
            <div
              key={p.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0f172a]"
            >
              {isEditing ? (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      value={editKeywords}
                      onChange={(e) => setEditKeywords(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      value={editNegKeywords}
                      onChange={(e) => setEditNegKeywords(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold dark:border-slate-700 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      onClick={() => handleSaveEdit(p.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" /> Simpan
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{p.name}</div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                      {p.keywords.map((kw) => (
                        <span
                          key={kw}
                          className="rounded-full bg-sky-500/10 px-2.5 py-0.5 font-medium text-sky-600 dark:text-sky-400"
                        >
                          #{kw}
                        </span>
                      ))}
                      {p.negative_keywords.map((nkw) => (
                        <span
                          key={nkw}
                          className="rounded-full bg-rose-500/10 px-2.5 py-0.5 font-medium text-rose-500"
                        >
                          !{nkw}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      onClick={() => startEdit(p)}
                      className="rounded-xl border border-slate-200 px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteProject(p.id)}
                      className="rounded-xl border border-rose-500/30 p-1.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      title="Hapus proyek"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Monitored Public Accounts */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0f172a]">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <AtSign className="h-4 w-4 text-sky-500" />
            Monitored Public Accounts ({projectTargetAccounts.length})
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tambahkan akun publik (@username X, Instagram, TikTok) untuk dipantau postingan dan
            mention publiknya secara otomatis saat <strong>Fetch Live Data</strong> dijalankan.
          </p>
        </div>

        <form onSubmit={handleAddTargetAccount} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-500">Platform</label>
            <select
              value={accPlatform}
              onChange={(e) => setAccPlatform(e.target.value as TargetAccountPlatform)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            >
              <option value="x">X / Twitter</option>
              <option value="instagram">Instagram</option>
              <option value="tiktok">TikTok</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-500">Username (tanpa @)</label>
            <input
              required
              value={accUsername}
              onChange={(e) => setAccUsername(e.target.value)}
              placeholder="Contoh: kemkomdigi"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-500">Label / Kategori</label>
            <input
              value={accLabel}
              onChange={(e) => setAccLabel(e.target.value)}
              placeholder="Contoh: Akun Resmi Instansi"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={addingAccount}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 font-semibold text-white hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {addingAccount ? 'Menambah...' : 'Add Account'}
            </button>
          </div>
        </form>

        <div className="mt-4 space-y-2">
          {projectTargetAccounts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-800">
              Belum ada akun target pada proyek ini. Tambahkan akun di formulir atas.
            </div>
          ) : (
            projectTargetAccounts.map((acc) => (
              <div
                key={acc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-500">
                    {acc.platform}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    @{acc.username}
                  </span>
                  {acc.label && (
                    <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-300">
                      {acc.label}
                    </span>
                  )}
                  <span className="text-[11px] text-slate-400">
                    {acc.last_crawled_at
                      ? `Terakhir crawl: ${new Date(acc.last_crawled_at).toLocaleString('id-ID', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}`
                      : 'Belum pernah di-crawl'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleTargetAccount(acc.id, acc.is_active)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      acc.is_active
                        ? 'bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25'
                        : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    <Power className="h-3 w-3" />
                    {acc.is_active ? 'Aktif' : 'Nonaktif'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTargetAccount(acc.id)}
                    className="rounded-lg border border-rose-500/30 p-1 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    title="Hapus akun target"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
