import type {
  BenchmarkCategory,
  ConnectedAccount,
  ConnectedAccountStatus,
  Interaction,
  Mention,
  NationalBenchmark,
  Project,
  TargetAccount,
  TargetAccountPlatform,
} from '@/types/database';
import { generateIndonesianSeedBundle } from './seed-data';
import { getSupabaseClient } from './supabase';

export interface StoreSnapshot {
  mode: 'supabase' | 'demo';
  projects: Project[];
  mentions: Mention[];
  interactions: Interaction[];
  targetAccounts: TargetAccount[];
  connectedAccounts: ConnectedAccount[];
  nationalBenchmarks: NationalBenchmark[];
  supabaseError?: string;
}

interface MemoryStore {
  projects: Project[];
  mentions: Mention[];
  interactions: Interaction[];
  targetAccounts: TargetAccount[];
  connectedAccounts: ConnectedAccount[];
  nationalBenchmarks: NationalBenchmark[];
}

declare global {
  var __ambaraksaMemoryStore: MemoryStore | undefined;
}

function getMemoryStore(): MemoryStore {
  if (!globalThis.__ambaraksaMemoryStore) {
    globalThis.__ambaraksaMemoryStore = {
      ...generateIndonesianSeedBundle(),
      connectedAccounts: [],
    };
  }
  return globalThis.__ambaraksaMemoryStore;
}

export function sanitizeConnectedAccount(acc: ConnectedAccount): ConnectedAccount {
  const { access_token, refresh_token: _rt, ...safe } = acc;
  void _rt;
  return {
    ...safe,
    has_token: Boolean(access_token || acc.has_token),
  };
}

// PostgREST caps responses at 1000 rows by default, so page through larger tables.
async function fetchAllRows<T>(
  supabase: NonNullable<ReturnType<typeof getSupabaseClient>>,
  table: string,
  orderColumn: string,
  maxRows = 5000
): Promise<T[]> {
  const PAGE = 1000;
  const rows: T[] = [];
  for (let from = 0; from < maxRows; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order(orderColumn, { ascending: false })
      .range(from, Math.min(from + PAGE, maxRows) - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

export async function readAllData(): Promise<StoreSnapshot> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const mem = getMemoryStore();
    return {
      mode: 'demo',
      projects: mem.projects,
      mentions: mem.mentions,
      interactions: mem.interactions,
      targetAccounts: mem.targetAccounts,
      connectedAccounts: mem.connectedAccounts,
      nationalBenchmarks: mem.nationalBenchmarks,
    };
  }

  try {
    const [projRes, mentions, interactions, accRes, connRes, benchRes] = await Promise.all([
      supabase.from('projects').select('*').order('created_at', { ascending: true }),
      fetchAllRows<Mention>(supabase, 'mentions', 'published_at'),
      fetchAllRows<Interaction>(supabase, 'interactions', 'created_at'),
      supabase.from('target_accounts').select('*').order('created_at', { ascending: false }),
      supabase.from('connected_accounts').select('*').order('created_at', { ascending: false }),
      supabase.from('national_benchmarks').select('*').order('online_count', { ascending: false }),
    ]);

    if (projRes.error) throw projRes.error;

    const mem = getMemoryStore();
    const benchmarks =
      !benchRes.error && benchRes.data && benchRes.data.length > 0
        ? (benchRes.data as NationalBenchmark[])
        : mem.nationalBenchmarks;

    return {
      mode: 'supabase',
      projects: (projRes.data ?? []) as Project[],
      mentions,
      interactions,
      targetAccounts: (accRes.error ? [] : accRes.data ?? []) as TargetAccount[],
      connectedAccounts: (connRes.error ? [] : connRes.data ?? []) as ConnectedAccount[],
      nationalBenchmarks: benchmarks,
    };
  } catch (err) {
    const mem = getMemoryStore();
    return {
      mode: 'demo',
      projects: mem.projects,
      mentions: mem.mentions,
      interactions: mem.interactions,
      targetAccounts: mem.targetAccounts,
      connectedAccounts: mem.connectedAccounts,
      nationalBenchmarks: mem.nationalBenchmarks,
      supabaseError: err instanceof Error ? err.message : 'Gagal terhubung ke Supabase',
    };
  }
}

export async function seedSampleData(): Promise<StoreSnapshot> {
  const bundle = generateIndonesianSeedBundle();
  const supabase = getSupabaseClient();

  if (!supabase) {
    const prevConnected = globalThis.__ambaraksaMemoryStore?.connectedAccounts ?? [];
    globalThis.__ambaraksaMemoryStore = {
      ...bundle,
      connectedAccounts: prevConnected,
    };
    return {
      mode: 'demo',
      ...bundle,
      connectedAccounts: prevConnected,
    };
  }

  try {
    const { error: projErr } = await supabase
      .from('projects')
      .upsert(bundle.projects, { onConflict: 'id' });
    if (projErr) throw projErr;

    const projectIds = bundle.projects.map((p) => p.id);
    await supabase.from('mentions').delete().in('project_id', projectIds);
    await supabase.from('interactions').delete().in('project_id', projectIds);
    await supabase.from('target_accounts').delete().in('project_id', projectIds);
    await supabase.from('national_benchmarks').delete().in('project_id', projectIds);

    for (let i = 0; i < bundle.mentions.length; i += 50) {
      const chunk = bundle.mentions.slice(i, i + 50);
      const { error } = await supabase.from('mentions').insert(chunk);
      if (error) throw error;
    }

    for (let i = 0; i < bundle.interactions.length; i += 50) {
      const chunk = bundle.interactions.slice(i, i + 50);
      const { error } = await supabase.from('interactions').insert(chunk);
      if (error) throw error;
    }

    if (bundle.targetAccounts.length > 0) {
      await supabase.from('target_accounts').insert(bundle.targetAccounts);
    }

    if (bundle.nationalBenchmarks.length > 0) {
      await supabase.from('national_benchmarks').insert(bundle.nationalBenchmarks);
    }

    return await readAllData();
  } catch (err) {
    const prevConnected = globalThis.__ambaraksaMemoryStore?.connectedAccounts ?? [];
    globalThis.__ambaraksaMemoryStore = {
      ...bundle,
      connectedAccounts: prevConnected,
    };
    return {
      mode: 'demo',
      ...bundle,
      connectedAccounts: prevConnected,
      supabaseError: err instanceof Error ? err.message : 'Fallback ke Demo Store',
    };
  }
}

export async function createProject(input: {
  name: string;
  keywords: string[];
  negative_keywords: string[];
}): Promise<{ project: Project; mode: 'supabase' | 'demo' }> {
  const newProject: Project = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    keywords: input.keywords,
    negative_keywords: input.negative_keywords,
    created_at: new Date().toISOString(),
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('projects')
      .insert(newProject)
      .select()
      .single();
    if (!error && data) {
      return { project: data as Project, mode: 'supabase' };
    }
  }

  const mem = getMemoryStore();
  mem.projects.push(newProject);
  return { project: newProject, mode: 'demo' };
}

export async function updateProject(
  id: string,
  input: { name: string; keywords: string[]; negative_keywords: string[] }
): Promise<{ project: Project | null; mode: 'supabase' | 'demo' }> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('projects')
      .update({
        name: input.name.trim(),
        keywords: input.keywords,
        negative_keywords: input.negative_keywords,
      })
      .eq('id', id)
      .select()
      .single();
    if (!error && data) {
      return { project: data as Project, mode: 'supabase' };
    }
  }

  const mem = getMemoryStore();
  const idx = mem.projects.findIndex((p) => p.id === id);
  if (idx === -1) return { project: null, mode: 'demo' };
  mem.projects[idx] = {
    ...mem.projects[idx],
    name: input.name.trim(),
    keywords: input.keywords,
    negative_keywords: input.negative_keywords,
  };
  return { project: mem.projects[idx], mode: 'demo' };
}

export async function deleteProject(id: string): Promise<{ ok: boolean }> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { error } = await supabase.from('projects').delete().eq('id', id);
    if (!error) return { ok: true };
  }

  const mem = getMemoryStore();
  mem.projects = mem.projects.filter((p) => p.id !== id);
  mem.mentions = mem.mentions.filter((m) => m.project_id !== id);
  mem.interactions = mem.interactions.filter((it) => it.project_id !== id);
  mem.targetAccounts = mem.targetAccounts.filter((ta) => ta.project_id !== id);
  mem.nationalBenchmarks = mem.nationalBenchmarks.filter((nb) => nb.project_id !== id);
  return { ok: true };
}

function toBaseMentionRow(m: Mention) {
  return {
    id: m.id,
    project_id: m.project_id,
    platform: m.platform === 'facebook' ? 'x' : m.platform,
    author_username: m.author_username,
    author_name: m.author_name,
    author_followers: m.author_followers,
    content: m.content,
    url: m.url,
    sentiment: m.sentiment,
    sentiment_score: m.sentiment_score,
    emotion: m.emotion,
    reach: m.reach,
    engagement_count: m.engagement_count,
    is_bot_suspected: m.is_bot_suspected,
    published_at: m.published_at,
  };
}

export async function insertMention(mention: Omit<Mention, 'id'>): Promise<Mention> {
  const record: Mention = {
    ...mention,
    id: crypto.randomUUID(),
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('mentions')
      .insert(record)
      .select()
      .single();
    if (!error && data) return data as Mention;
    const { data: baseData, error: baseErr } = await supabase
      .from('mentions')
      .insert(toBaseMentionRow(record))
      .select()
      .single();
    if (!baseErr && baseData) return { ...(baseData as Mention), ...record };
  }

  const mem = getMemoryStore();
  mem.mentions.unshift(record);
  return record;
}

export async function insertIngestBatch(
  newMentions: Omit<Mention, 'id'>[],
  newInteractions: Omit<Interaction, 'id'>[],
  botFlagMentionIds: string[] = []
): Promise<{ mentionsInserted: number; interactionsInserted: number; mode: 'supabase' | 'demo' }> {
  const mentionRecords: Mention[] = newMentions.map((m) => ({
    ...m,
    id: crypto.randomUUID(),
  }));
  const interactionRecords: Interaction[] = newInteractions.map((it) => ({
    ...it,
    id: crypto.randomUUID(),
  }));

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      for (let i = 0; i < mentionRecords.length; i += 100) {
        const slice = mentionRecords.slice(i, i + 100);
        const { error } = await supabase.from('mentions').insert(slice);
        if (error) {
          // If new enrichment columns are not yet migrated in Supabase, retry with core columns
          const baseSlice = slice.map(toBaseMentionRow);
          const { error: baseErr } = await supabase.from('mentions').insert(baseSlice);
          if (baseErr) throw baseErr;
        }
      }
      if (interactionRecords.length > 0) {
        for (let i = 0; i < interactionRecords.length; i += 100) {
          const { error } = await supabase
            .from('interactions')
            .insert(interactionRecords.slice(i, i + 100));
          if (error) throw error;
        }
      }
      if (botFlagMentionIds.length > 0) {
        await supabase
          .from('mentions')
          .update({ is_bot_suspected: true })
          .in('id', botFlagMentionIds);
      }
      return {
        mentionsInserted: mentionRecords.length,
        interactionsInserted: interactionRecords.length,
        mode: 'supabase',
      };
    } catch {
      // Fall through to demo store on Supabase write failure
    }
  }

  const mem = getMemoryStore();
  const flagSet = new Set(botFlagMentionIds);
  if (flagSet.size > 0) {
    mem.mentions = mem.mentions.map((m) =>
      flagSet.has(m.id) ? { ...m, is_bot_suspected: true } : m
    );
  }
  mem.mentions = [...mentionRecords, ...mem.mentions];
  mem.interactions = [...interactionRecords, ...mem.interactions];
  return {
    mentionsInserted: mentionRecords.length,
    interactionsInserted: interactionRecords.length,
    mode: 'demo',
  };
}

export async function updateBotFlags(mentionIds: string[]): Promise<{ updated: number }> {
  if (mentionIds.length === 0) return { updated: 0 };
  const supabase = getSupabaseClient();
  if (supabase) {
    const { error } = await supabase
      .from('mentions')
      .update({ is_bot_suspected: true })
      .in('id', mentionIds);
    if (!error) return { updated: mentionIds.length };
  }
  const mem = getMemoryStore();
  const idSet = new Set(mentionIds);
  let updated = 0;
  mem.mentions = mem.mentions.map((m) => {
    if (idSet.has(m.id) && !m.is_bot_suspected) {
      updated += 1;
      return { ...m, is_bot_suspected: true };
    }
    return m;
  });
  return { updated };
}

export async function createTargetAccount(input: {
  project_id: string;
  platform: TargetAccountPlatform;
  username: string;
  label?: string;
}): Promise<{ account: TargetAccount; mode: 'supabase' | 'demo' }> {
  const cleanUsername = input.username.replace(/[@\s]+/g, '').toLowerCase();
  const record: TargetAccount = {
    id: crypto.randomUUID(),
    project_id: input.project_id,
    platform: input.platform,
    username: cleanUsername,
    label: input.label?.trim() || null,
    is_active: true,
    last_crawled_at: null,
    created_at: new Date().toISOString(),
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('target_accounts')
      .insert(record)
      .select()
      .single();
    if (!error && data) {
      return { account: data as TargetAccount, mode: 'supabase' };
    }
  }

  const mem = getMemoryStore();
  mem.targetAccounts.unshift(record);
  return { account: record, mode: 'demo' };
}

export async function updateTargetAccount(
  id: string,
  patch: { is_active?: boolean; label?: string | null }
): Promise<{ account: TargetAccount | null }> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('target_accounts')
      .update(patch)
      .eq('id', id)
      .select()
      .single();
    if (!error && data) return { account: data as TargetAccount };
  }

  const mem = getMemoryStore();
  const idx = mem.targetAccounts.findIndex((a) => a.id === id);
  if (idx === -1) return { account: null };
  mem.targetAccounts[idx] = { ...mem.targetAccounts[idx], ...patch };
  return { account: mem.targetAccounts[idx] };
}

export async function deleteTargetAccount(id: string): Promise<{ ok: boolean }> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { error } = await supabase.from('target_accounts').delete().eq('id', id);
    if (!error) return { ok: true };
  }

  const mem = getMemoryStore();
  mem.targetAccounts = mem.targetAccounts.filter((a) => a.id !== id);
  return { ok: true };
}

export async function markTargetAccountsCrawled(ids: string[], timestamp = new Date().toISOString()) {
  if (ids.length === 0) return;
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase
      .from('target_accounts')
      .update({ last_crawled_at: timestamp })
      .in('id', ids);
  }
  const mem = getMemoryStore();
  const idSet = new Set(ids);
  mem.targetAccounts = mem.targetAccounts.map((a) =>
    idSet.has(a.id) ? { ...a, last_crawled_at: timestamp } : a
  );
}

export async function readConnectedAccountsWithTokens(
  projectId?: string
): Promise<ConnectedAccount[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      let query = supabase
        .from('connected_accounts')
        .select('*')
        .order('created_at', { ascending: false });
      if (projectId && projectId !== 'all') {
        query = query.eq('project_id', projectId);
      }
      const { data, error } = await query;
      if (!error && data) return data as ConnectedAccount[];
    } catch {
      // Fall back to memory store
    }
  }

  const mem = getMemoryStore();
  if (projectId && projectId !== 'all') {
    return mem.connectedAccounts.filter((a) => a.project_id === projectId);
  }
  return mem.connectedAccounts;
}

export async function upsertConnectedAccount(
  input: Omit<ConnectedAccount, 'id' | 'created_at' | 'has_token'>
): Promise<{ account: ConnectedAccount; mode: 'supabase' | 'demo' }> {
  const payload = {
    user_id: input.user_id,
    project_id: input.project_id,
    platform: input.platform,
    provider_account_id: input.provider_account_id,
    username: input.username.replace(/[@\s]+/g, ''),
    display_name: input.display_name ?? null,
    avatar_url: input.avatar_url ?? null,
    access_token: input.access_token || '',
    refresh_token: input.refresh_token ?? null,
    token_expires_at: input.token_expires_at ?? null,
    status: input.status,
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('connected_accounts')
        .upsert(payload, { onConflict: 'project_id,platform,provider_account_id' })
        .select()
        .single();
      if (!error && data) {
        return { account: data as ConnectedAccount, mode: 'supabase' };
      }
    } catch {
      // Fall back to memory store
    }
  }

  const mem = getMemoryStore();
  const existingIdx = mem.connectedAccounts.findIndex(
    (a) =>
      a.project_id === payload.project_id &&
      a.platform === payload.platform &&
      a.provider_account_id === payload.provider_account_id
  );

  if (existingIdx !== -1) {
    mem.connectedAccounts[existingIdx] = {
      ...mem.connectedAccounts[existingIdx],
      ...payload,
    };
    return { account: mem.connectedAccounts[existingIdx], mode: 'demo' };
  }

  const record: ConnectedAccount = {
    id: crypto.randomUUID(),
    ...payload,
    created_at: new Date().toISOString(),
  };
  mem.connectedAccounts.unshift(record);
  return { account: record, mode: 'demo' };
}

export async function updateConnectedAccountStatus(
  id: string,
  status: ConnectedAccountStatus
): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      await supabase.from('connected_accounts').update({ status }).eq('id', id);
    } catch {
      // Ignore if table not present
    }
  }
  const mem = getMemoryStore();
  mem.connectedAccounts = mem.connectedAccounts.map((a) =>
    a.id === id ? { ...a, status } : a
  );
}

export async function deleteConnectedAccount(id: string): Promise<{ ok: boolean }> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { error } = await supabase.from('connected_accounts').delete().eq('id', id);
      if (!error) return { ok: true };
    } catch {
      // Fall back to memory store
    }
  }
  const mem = getMemoryStore();
  mem.connectedAccounts = mem.connectedAccounts.filter((a) => a.id !== id);
  return { ok: true };
}

export async function upsertNationalBenchmark(input: {
  project_id: string;
  category: BenchmarkCategory;
  entity_name: string;
  online_count: number;
  social_count: number;
  is_highlighted?: boolean;
  period_label?: string;
}): Promise<{ benchmark: NationalBenchmark; mode: 'supabase' | 'demo' }> {
  const record: NationalBenchmark = {
    id: crypto.randomUUID(),
    project_id: input.project_id,
    category: input.category,
    entity_name: input.entity_name.trim(),
    online_count: Math.max(0, Math.round(input.online_count)),
    social_count: Math.max(0, Math.round(input.social_count)),
    is_highlighted: Boolean(input.is_highlighted),
    period_label: input.period_label?.trim() || 'Desember 2026',
    created_at: new Date().toISOString(),
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('national_benchmarks')
        .insert(record)
        .select()
        .single();
      if (!error && data) return { benchmark: data as NationalBenchmark, mode: 'supabase' };
    } catch {
      // Fall back to memory store
    }
  }

  const mem = getMemoryStore();
  mem.nationalBenchmarks.push(record);
  return { benchmark: record, mode: 'demo' };
}

export async function setHighlightedBenchmark(
  projectId: string,
  category: BenchmarkCategory,
  benchmarkId: string
): Promise<{ ok: boolean }> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      await supabase
        .from('national_benchmarks')
        .update({ is_highlighted: false })
        .eq('project_id', projectId)
        .eq('category', category);
      await supabase
        .from('national_benchmarks')
        .update({ is_highlighted: true })
        .eq('id', benchmarkId);
    } catch {
      // Fall back to memory store
    }
  }

  const mem = getMemoryStore();
  mem.nationalBenchmarks = mem.nationalBenchmarks.map((b) =>
    b.project_id === projectId && b.category === category
      ? { ...b, is_highlighted: b.id === benchmarkId }
      : b
  );
  return { ok: true };
}

export async function deleteNationalBenchmark(id: string): Promise<{ ok: boolean }> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { error } = await supabase.from('national_benchmarks').delete().eq('id', id);
      if (!error) return { ok: true };
    } catch {
      // Fall back
    }
  }
  const mem = getMemoryStore();
  mem.nationalBenchmarks = mem.nationalBenchmarks.filter((b) => b.id !== id);
  return { ok: true };
}
