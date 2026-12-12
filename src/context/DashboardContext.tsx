'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { filterMentions } from '@/lib/analytics';
import type {
  ConnectedAccount,
  DateRangePreset,
  GlobalFilters,
  Interaction,
  Mention,
  NationalBenchmark,
  PlatformType,
  Project,
  SentimentType,
  TargetAccount,
} from '@/types/database';

interface DashboardContextValue {
  mode: 'supabase' | 'demo';
  supabaseError?: string;
  loading: boolean;
  seeding: boolean;
  crawling: boolean;
  projects: Project[];
  mentions: Mention[];
  interactions: Interaction[];
  targetAccounts: TargetAccount[];
  connectedAccounts: ConnectedAccount[];
  nationalBenchmarks: NationalBenchmark[];
  filteredMentions: Mention[];
  projectMentions: Mention[];
  projectInteractions: Interaction[];
  projectTargetAccounts: TargetAccount[];
  projectConnectedAccounts: ConnectedAccount[];
  projectBenchmarks: NationalBenchmark[];
  filters: GlobalFilters;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  setProjectId: (id: string) => void;
  setDateRange: (range: DateRangePreset) => void;
  setPlatform: (platform: PlatformType | 'all') => void;
  setSentiment: (sentiment: SentimentType | 'all') => void;
  setTargetAccount: (username: string) => void;
  setSearchQuery: (q: string) => void;
  refreshData: () => Promise<void>;
  loadSampleData: () => Promise<{ ok: boolean; count: number }>;
  crawlLiveData: (maxTweets?: number) => Promise<{
    ok: boolean;
    mentionsInserted: number;
    interactionsInserted: number;
  }>;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<'supabase' | 'demo'>('demo');
  const [supabaseError, setSupabaseError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [crawling, setCrawling] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [mentions, setMentions] = useState<Mention[]>([]);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [targetAccounts, setTargetAccounts] = useState<TargetAccount[]>([]);
  const [connectedAccounts, setConnectedAccounts] = useState<ConnectedAccount[]>([]);
  const [nationalBenchmarks, setNationalBenchmarks] = useState<NationalBenchmark[]>([]);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [filters, setFilters] = useState<GlobalFilters>({
    projectId: '',
    dateRange: '14d',
    platform: 'all',
    sentiment: 'all',
    targetAccount: 'all',
    searchQuery: '',
  });

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('ambaraksa-theme') : null;
    const initial = saved === 'light' ? 'light' : 'dark';
    setTheme(initial);
    document.documentElement.classList.toggle('dark', initial === 'dark');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      localStorage.setItem('ambaraksa-theme', next);
      return next;
    });
  }, []);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/data', { cache: 'no-store' });
      const data = await res.json();
      setMode(data.mode || 'demo');
      setSupabaseError(data.supabaseError);
      const loadedProjects: Project[] = data.projects || [];
      setProjects(loadedProjects);
      setMentions(data.mentions || []);
      setInteractions(data.interactions || []);
      setTargetAccounts(data.targetAccounts || []);
      setConnectedAccounts(data.connectedAccounts || []);
      setNationalBenchmarks(data.nationalBenchmarks || []);

      setFilters((prev) => {
        const exists = loadedProjects.some((p) => p.id === prev.projectId);
        return {
          ...prev,
          projectId: exists ? prev.projectId : loadedProjects[0]?.id || 'all',
        };
      });
    } catch {
      showToast('Gagal memuat data dashboard.');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const loadSampleData = useCallback(async () => {
    setSeeding(true);
    try {
      const res = await fetch('/api/seed', { method: 'POST' });
      const data = await res.json();
      setMode(data.mode || 'demo');
      setSupabaseError(data.supabaseError);
      const loadedProjects: Project[] = data.projects || [];
      setProjects(loadedProjects);
      setMentions(data.mentions || []);
      setInteractions(data.interactions || []);
      setTargetAccounts(data.targetAccounts || []);
      setConnectedAccounts(data.connectedAccounts || []);
      setNationalBenchmarks(data.nationalBenchmarks || []);
      setFilters((prev) => ({
        ...prev,
        projectId: loadedProjects[0]?.id || 'all',
        dateRange: '14d',
        platform: 'all',
        sentiment: 'all',
        targetAccount: 'all',
        searchQuery: '',
      }));
      const count = (data.mentions || []).length;
      showToast(`Berhasil memuat ${count} percakapan & relasi SNA Indonesia.`);
      return { ok: true, count };
    } catch {
      showToast('Gagal memuat sample data.');
      return { ok: false, count: 0 };
    } finally {
      setSeeding(false);
    }
  }, [showToast]);

  const crawlLiveData = useCallback(
    async (maxTweets = 500) => {
      const targetProjectId =
        filters.projectId && filters.projectId !== 'all'
          ? filters.projectId
          : projects[0]?.id;
      if (!targetProjectId) {
        showToast('Pilih atau buat proyek terlebih dahulu sebelum menarik data live.');
        return { ok: false, mentionsInserted: 0, interactionsInserted: 0 };
      }

      setCrawling(true);
      try {
        const res = await fetch('/api/crawl', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project_id: targetProjectId, maxTweets }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || 'Gagal menarik data live dari internet.');
          return { ok: false, mentionsInserted: 0, interactionsInserted: 0 };
        }

        await refreshData();
        const inserted = Number(data.mentionsInserted) || 0;
        const edgesInserted = Number(data.interactionsInserted) || 0;
        const skipped = Number(data.duplicatesSkipped) || 0;
        const apifyCnt = Number(data.sourcesBreakdown?.apifyTwitter) || 0;
        const newsCnt = Number(data.sourcesBreakdown?.googleNewsRss) || 0;
        const socialCnt = Number(data.sourcesBreakdown?.serperSocial) || 0;
        const accCrawled = Number(data.targetAccountsCrawled) || 0;
        const connSynced = Number(data.connectedAccountsSynced) || 0;

        showToast(
          inserted > 0
            ? `Selesai! +${inserted} unggahan baru (${apifyCnt} X/Apify, ${newsCnt} Berita, ${socialCnt} Serper, ${accCrawled} target, ${connSynced} OAuth resmi) & +${edgesInserted} relasi SNA terbentuk (${skipped} duplikat dilewati).`
            : `Tidak ada data baru (semua ${skipped} hasil dari ${accCrawled} akun target, ${connSynced} akun OAuth & keyword sudah ada).`
        );
        return { ok: true, mentionsInserted: inserted, interactionsInserted: edgesInserted };
      } catch {
        showToast('Gagal menghubungi endpoint /api/crawl.');
        return { ok: false, mentionsInserted: 0, interactionsInserted: 0 };
      } finally {
        setCrawling(false);
      }
    },
    [filters.projectId, projects, refreshData, showToast]
  );

  const projectMentions = useMemo(() => {
    if (!filters.projectId || filters.projectId === 'all') return mentions;
    return mentions.filter((m) => m.project_id === filters.projectId);
  }, [mentions, filters.projectId]);

  const projectInteractions = useMemo(() => {
    if (!filters.projectId || filters.projectId === 'all') return interactions;
    return interactions.filter((it) => it.project_id === filters.projectId);
  }, [interactions, filters.projectId]);

  const projectTargetAccounts = useMemo(() => {
    if (!filters.projectId || filters.projectId === 'all') return targetAccounts;
    return targetAccounts.filter((ta) => ta.project_id === filters.projectId);
  }, [targetAccounts, filters.projectId]);

  const projectConnectedAccounts = useMemo(() => {
    if (!filters.projectId || filters.projectId === 'all') return connectedAccounts;
    return connectedAccounts.filter((ca) => ca.project_id === filters.projectId);
  }, [connectedAccounts, filters.projectId]);

  const projectBenchmarks = useMemo(() => {
    if (!filters.projectId || filters.projectId === 'all') return nationalBenchmarks;
    const match = nationalBenchmarks.filter((b) => b.project_id === filters.projectId);
    return match.length > 0 ? match : nationalBenchmarks;
  }, [nationalBenchmarks, filters.projectId]);

  const filteredMentions = useMemo(
    () => filterMentions(mentions, filters),
    [mentions, filters]
  );

  const value: DashboardContextValue = {
    mode,
    supabaseError,
    loading,
    seeding,
    crawling,
    projects,
    mentions,
    interactions,
    targetAccounts,
    connectedAccounts,
    nationalBenchmarks,
    filteredMentions,
    projectMentions,
    projectInteractions,
    projectTargetAccounts,
    projectConnectedAccounts,
    projectBenchmarks,
    filters,
    theme,
    toggleTheme,
    setProjectId: (projectId) => setFilters((f) => ({ ...f, projectId, targetAccount: 'all' })),
    setDateRange: (dateRange) => setFilters((f) => ({ ...f, dateRange })),
    setPlatform: (platform) => setFilters((f) => ({ ...f, platform })),
    setSentiment: (sentiment) => setFilters((f) => ({ ...f, sentiment })),
    setTargetAccount: (targetAccount) => setFilters((f) => ({ ...f, targetAccount })),
    setSearchQuery: (searchQuery) => setFilters((f) => ({ ...f, searchQuery })),
    refreshData,
    loadSampleData,
    crawlLiveData,
    toastMessage,
    showToast,
  };

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used within DashboardProvider');
  return ctx;
}
