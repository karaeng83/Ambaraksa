import type {
  DateRangePreset,
  Interaction,
  Mention,
  PlatformType,
  SentimentType,
} from '@/types/database';

export interface OverviewMetrics {
  totalMentions: number;
  estimatedReach: number;
  totalEngagement: number;
  positiveCount: number;
  neutralCount: number;
  negativeCount: number;
  positivePct: number;
  neutralPct: number;
  negativePct: number;
  netSentimentScore: number; // -100 to +100
  presenceScore: number; // 0 to 100
  botSuspectedCount: number;
  negativeSpikeAlert: {
    triggered: boolean;
    last24hNegative: number;
    dailyAvgNegative: number;
    increasePct: number;
  };
}

export interface DailyTrendPoint {
  date: string; // YYYY-MM-DD
  label: string; // e.g. 11 Des
  positive: number;
  neutral: number;
  negative: number;
  total: number;
}

export interface PlatformSlice {
  platform: PlatformType;
  label: string;
  count: number;
  percentage: number;
  reach: number;
  color: string;
}

export interface TrendingKeyword {
  term: string;
  count: number;
  sentimentBias: SentimentType;
  isHashtag: boolean;
}

export interface SnaNode {
  id: string;
  label: string;
  authorName: string;
  role: 'influencer' | 'media' | 'buzzer' | 'netizen';
  cluster: 'pro' | 'contra' | 'media_neutral';
  degree: number;
  inDegree: number;
  outDegree: number;
  weightedDegree: number;
  mentionCount: number;
  followers: number;
  avgSentiment: number;
  isBotSuspected: boolean;
  topMentions: Mention[];
}

export interface SnaEdge {
  source: string;
  target: string;
  type: Interaction['interaction_type'];
  weight: number;
}

const STOPWORDS_ID_EN = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'untuk', 'dengan', 'pada',
  'adalah', 'juga', 'tidak', 'gak', 'ga', 'nggak', 'enggak', 'yg', 'dg', 'dgn',
  'akan', 'sudah', 'udah', 'belum', 'bisa', 'dapat', 'harus', 'karena', 'karna',
  'agar', 'supaya', 'oleh', 'atau', 'jika', 'kalau', 'kalo', 'bila', 'saat',
  'ketika', 'dalam', 'atas', 'bawah', 'para', 'semua', 'banyak', 'lebih', 'sangat',
  'banget', 'bgt', 'aja', 'saja', 'lagi', 'masih', 'hanya', 'cuma', 'pun', 'nya',
  'kita', 'kami', 'mereka', 'saya', 'aku', 'gw', 'gue', 'kamu', 'anda', 'dia',
  'ada', 'jadi', 'buat', 'sama', 'tapi', 'tetapi', 'namun', 'sedang', 'telah',
  'sebagai', 'tentang', 'bagi', 'seperti', 'apa', 'kenapa', 'mengapa', 'gimana',
  'bagaimana', 'kapan', 'dimana', 'siapa', 'ya', 'nih', 'sih', 'dong', 'deh',
  'kok', 'lah', 'kah', 'the', 'and', 'for', 'with', 'this', 'that', 'from',
  'are', 'was', 'were', 'have', 'has', 'had', 'not', 'but', 'you', 'your',
  'http', 'https', 'com', 'www', 'via', 'rt', 'amp', 'itu', 'ini', 'bukan',
  'mau', 'perlu', 'biar', 'bakal', 'terus', 'trs', 'emang', 'memang', 'padahal',
]);

export const PLATFORM_META: Record<
  PlatformType,
  { label: string; color: string; shortLabel: string }
> = {
  x: { label: 'X (Twitter)', shortLabel: 'X', color: '#38bdf8' },
  instagram: { label: 'Instagram', shortLabel: 'IG', color: '#ec4899' },
  tiktok: { label: 'TikTok', shortLabel: 'TikTok', color: '#2dd4bf' },
  youtube: { label: 'YouTube', shortLabel: 'YouTube', color: '#f43f5e' },
  facebook: { label: 'Facebook', shortLabel: 'FB', color: '#2563eb' },
  news: { label: 'Berita Daring', shortLabel: 'Berita', color: '#f59e0b' },
};

export function filterMentions(
  mentions: Mention[],
  filters: {
    projectId?: string;
    dateRange?: DateRangePreset;
    platform?: PlatformType | 'all';
    sentiment?: SentimentType | 'all';
    targetAccount?: string;
    searchQuery?: string;
  },
  referenceNow = Date.now()
): Mention[] {
  const rangeMsMap: Record<Exclude<DateRangePreset, 'all'>, number> = {
    '24h': 24 * 60 * 60 * 1000,
    '7d': 7 * 24 * 60 * 60 * 1000,
    '14d': 14 * 24 * 60 * 60 * 1000,
    '30d': 30 * 24 * 60 * 60 * 1000,
  };

  const query = filters.searchQuery?.trim().toLowerCase() ?? '';
  const targetUser =
    filters.targetAccount && filters.targetAccount !== 'all'
      ? filters.targetAccount.replace(/^@/, '').toLowerCase()
      : '';

  return mentions.filter((m) => {
    if (filters.projectId && filters.projectId !== 'all' && m.project_id !== filters.projectId) {
      return false;
    }
    if (filters.platform && filters.platform !== 'all' && m.platform !== filters.platform) {
      return false;
    }
    if (filters.sentiment && filters.sentiment !== 'all' && m.sentiment !== filters.sentiment) {
      return false;
    }
    if (targetUser) {
      const authorClean = m.author_username.replace(/^@/, '').toLowerCase();
      const inContent =
        m.content.toLowerCase().includes(`@${targetUser}`) ||
        m.content.toLowerCase().includes(targetUser);
      const inUrl = m.url.toLowerCase().includes(targetUser);
      if (authorClean !== targetUser && !inContent && !inUrl) {
        return false;
      }
    }
    if (filters.dateRange && filters.dateRange !== 'all') {
      const pubTime = new Date(m.published_at).getTime();
      if (referenceNow - pubTime > rangeMsMap[filters.dateRange]) {
        return false;
      }
    }
    if (query) {
      const hay = `${m.content} ${m.author_username} ${m.author_name} ${m.emotion}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export function computeOverviewMetrics(
  filteredMentions: Mention[],
  allProjectMentions: Mention[],
  referenceNow = Date.now()
): OverviewMetrics {
  const totalMentions = filteredMentions.length;
  const estimatedReach = filteredMentions.reduce((sum, m) => sum + m.reach, 0);
  const totalEngagement = filteredMentions.reduce((sum, m) => sum + m.engagement_count, 0);

  let positiveCount = 0;
  let neutralCount = 0;
  let negativeCount = 0;
  let botSuspectedCount = 0;

  for (const m of filteredMentions) {
    if (m.sentiment === 'positive') positiveCount++;
    else if (m.sentiment === 'negative') negativeCount++;
    else neutralCount++;
    if (m.is_bot_suspected) botSuspectedCount++;
  }

  const denom = totalMentions || 1;
  const positivePct = Math.round((positiveCount / denom) * 100);
  const neutralPct = Math.round((neutralCount / denom) * 100);
  const negativePct = Math.max(0, 100 - positivePct - neutralPct);

  const netSentimentScore = totalMentions
    ? Number((((positiveCount - negativeCount) / totalMentions) * 100).toFixed(1))
    : 0;

  // Presence Score (0-100) inspired by Brand24: combines log(volume), log(reach), engagement, and sentiment balance
  let presenceScore = 0;
  if (totalMentions > 0) {
    const volComponent = Math.min(35, Math.log10(totalMentions + 1) * 15);
    const reachComponent = Math.min(35, Math.log10(estimatedReach + 10) * 5.2);
    const engComponent = Math.min(18, Math.log10(totalEngagement + 10) * 3.8);
    const sentimentComponent = Math.max(0, Math.min(12, ((netSentimentScore + 100) / 200) * 12));
    presenceScore = Math.min(
      100,
      Math.round(volComponent + reachComponent + engComponent + sentimentComponent)
    );
  }

  // 24h Negative Spike Calculation on project baseline (respecting platform filter if applied via allProjectMentions)
  const oneDayMs = 24 * 60 * 60 * 1000;
  const negativeMentions = allProjectMentions.filter((m) => m.sentiment === 'negative');
  let last24hNegative = 0;
  const priorDailyCounts = new Map<string, number>();

  for (const m of negativeMentions) {
    const t = new Date(m.published_at).getTime();
    const diff = referenceNow - t;
    if (diff >= 0 && diff <= oneDayMs) {
      last24hNegative++;
    } else if (diff > oneDayMs) {
      const dayKey = new Date(t).toISOString().slice(0, 10);
      priorDailyCounts.set(dayKey, (priorDailyCounts.get(dayKey) || 0) + 1);
    }
  }

  const priorDays = Math.max(1, priorDailyCounts.size);
  const priorSum = Array.from(priorDailyCounts.values()).reduce((a, b) => a + b, 0);
  const dailyAvgNegative = Number((priorSum / priorDays).toFixed(1));
  const increasePct =
    dailyAvgNegative > 0
      ? Number((((last24hNegative - dailyAvgNegative) / dailyAvgNegative) * 100).toFixed(1))
      : last24hNegative > 0
        ? 100
        : 0;

  return {
    totalMentions,
    estimatedReach,
    totalEngagement,
    positiveCount,
    neutralCount,
    negativeCount,
    positivePct,
    neutralPct,
    negativePct,
    netSentimentScore,
    presenceScore,
    botSuspectedCount,
    negativeSpikeAlert: {
      triggered: last24hNegative > 0 && increasePct > 30,
      last24hNegative,
      dailyAvgNegative,
      increasePct,
    },
  };
}

export function computeDailyTrend(mentions: Mention[]): DailyTrendPoint[] {
  const byDay = new Map<string, { positive: number; neutral: number; negative: number }>();

  for (const m of mentions) {
    const dateKey = new Date(m.published_at).toISOString().slice(0, 10);
    const entry = byDay.get(dateKey) || { positive: 0, neutral: 0, negative: 0 };
    entry[m.sentiment]++;
    byDay.set(dateKey, entry);
  }

  const sortedKeys = Array.from(byDay.keys()).sort();
  return sortedKeys.map((date) => {
    const entry = byDay.get(date)!;
    const d = new Date(`${date}T00:00:00Z`);
    const label = d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      timeZone: 'UTC',
    });
    return {
      date,
      label,
      positive: entry.positive,
      neutral: entry.neutral,
      negative: entry.negative,
      total: entry.positive + entry.neutral + entry.negative,
    };
  });
}

export function computePlatformBreakdown(mentions: Mention[]): PlatformSlice[] {
  const counts = new Map<PlatformType, { count: number; reach: number }>();
  const platforms: PlatformType[] = ['x', 'instagram', 'tiktok', 'youtube', 'facebook', 'news'];
  for (const p of platforms) counts.set(p, { count: 0, reach: 0 });

  for (const m of mentions) {
    const cur = counts.get(m.platform) || { count: 0, reach: 0 };
    cur.count += 1;
    cur.reach += m.reach;
    counts.set(m.platform, cur);
  }

  const total = mentions.length || 1;
  return platforms
    .map((p) => {
      const data = counts.get(p)!;
      return {
        platform: p,
        label: PLATFORM_META[p].label,
        count: data.count,
        percentage: Math.round((data.count / total) * 100),
        reach: data.reach,
        color: PLATFORM_META[p].color,
      };
    })
    .sort((a, b) => b.count - a.count);
}

export function computeTrendingKeywords(mentions: Mention[], limit = 24): TrendingKeyword[] {
  const stats = new Map<
    string,
    { count: number; pos: number; neg: number; neu: number; isHashtag: boolean }
  >();

  for (const m of mentions) {
    const tokens = m.content.match(/(?:#[a-zA-Z0-9_]+|[a-zA-Z]{3,})/g) || [];
    const seenInPost = new Set<string>();

    for (const raw of tokens) {
      const isHashtag = raw.startsWith('#');
      const term = isHashtag ? raw.toLowerCase() : raw.toLowerCase();
      if (!isHashtag && STOPWORDS_ID_EN.has(term)) continue;
      if (seenInPost.has(term)) continue;
      seenInPost.add(term);

      const cur = stats.get(term) || { count: 0, pos: 0, neg: 0, neu: 0, isHashtag };
      cur.count += 1;
      if (m.sentiment === 'positive') cur.pos += 1;
      else if (m.sentiment === 'negative') cur.neg += 1;
      else cur.neu += 1;
      if (isHashtag) cur.isHashtag = true;
      stats.set(term, cur);
    }
  }

  return Array.from(stats.entries())
    .map(([term, s]) => {
      let sentimentBias: SentimentType = 'neutral';
      if (s.pos > s.neg && s.pos >= s.neu) sentimentBias = 'positive';
      else if (s.neg > s.pos && s.neg >= s.neu) sentimentBias = 'negative';

      return {
        term,
        count: s.count,
        sentimentBias,
        isHashtag: s.isHashtag,
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function buildSnaGraph(
  mentions: Mention[],
  interactions: Interaction[]
): { nodes: SnaNode[]; edges: SnaEdge[] } {
  const userMentionMeta = new Map<
    string,
    {
      authorName: string;
      followers: number;
      sentimentSum: number;
      count: number;
      isBot: boolean;
      platform: PlatformType;
      posts: Mention[];
    }
  >();

  for (const m of mentions) {
    const user = m.author_username.replace(/^@/, '');
    const cur = userMentionMeta.get(user) || {
      authorName: m.author_name,
      followers: m.author_followers,
      sentimentSum: 0,
      count: 0,
      isBot: m.is_bot_suspected,
      platform: m.platform,
      posts: [],
    };
    cur.followers = Math.max(cur.followers, m.author_followers);
    cur.sentimentSum += m.sentiment_score;
    cur.count += 1;
    cur.isBot = cur.isBot || m.is_bot_suspected;
    cur.posts.push(m);
    userMentionMeta.set(user, cur);
  }

  const nodeMap = new Map<string, SnaNode>();
  const ensureNode = (username: string): SnaNode => {
    const clean = username.replace(/^@/, '');
    const existing = nodeMap.get(clean);
    if (existing) return existing;

    const meta = userMentionMeta.get(clean);
    const isBot = meta?.isBot ?? /(bot|buzzer|suara\d{3,}|rakyat\d{3,}|fakta\d{3,})/i.test(clean);
    const followers = meta?.followers ?? 1200;
    const avgSentiment = meta ? Number((meta.sentimentSum / meta.count).toFixed(2)) : 0;

    let role: SnaNode['role'] = 'netizen';
    if (isBot) role = 'buzzer';
    else if (
      meta?.platform === 'news' ||
      /(kompas|tempo|detik|cnbc|narasi|cnn|liputan|media)/i.test(clean)
    ) {
      role = 'media';
    } else if (followers >= 35000) {
      role = 'influencer';
    }

    // Drone Emprit Cluster Coloring:
    // Biru (pro): Klaster Pro / Informatif (positive dominant sentiment)
    // Merah (contra): Klaster Kontra / Kritis (negative dominant sentiment or buzzer negative)
    // Kuning (media_neutral): Media Daring atau Netral
    let cluster: SnaNode['cluster'] = 'media_neutral';
    if (role === 'media') {
      cluster = 'media_neutral';
    } else if (avgSentiment >= 0.05) {
      cluster = 'pro';
    } else if (avgSentiment <= -0.05 || isBot) {
      cluster = 'contra';
    }

    const topMentions = [...(meta?.posts || [])]
      .sort((a, b) => b.reach + b.engagement_count - (a.reach + a.engagement_count))
      .slice(0, 5);

    const node: SnaNode = {
      id: clean,
      label: `@${clean}`,
      authorName: meta?.authorName ?? clean,
      role,
      cluster,
      degree: 0,
      inDegree: 0,
      outDegree: 0,
      weightedDegree: 0,
      mentionCount: meta?.count ?? 0,
      followers,
      avgSentiment,
      isBotSuspected: isBot,
      topMentions,
    };
    nodeMap.set(clean, node);
    return node;
  };

  // Ensure authors with mentions also appear even if they have 0 edges, or prioritize connected actors
  for (const user of userMentionMeta.keys()) {
    ensureNode(user);
  }

  const edges: SnaEdge[] = [];

  for (const edge of interactions) {
    const src = ensureNode(edge.source_user);
    const tgt = ensureNode(edge.target_user);

    src.degree += 1;
    src.outDegree += 1;
    src.weightedDegree += edge.weight;

    tgt.degree += 1;
    tgt.inDegree += 1;
    tgt.weightedDegree += edge.weight;

    edges.push({
      source: src.id,
      target: tgt.id,
      type: edge.interaction_type,
      weight: edge.weight,
    });
  }

  const nodes = Array.from(nodeMap.values()).sort(
    (a, b) => b.inDegree * 3 + b.mentionCount - (a.inDegree * 3 + a.mentionCount)
  );
  return { nodes, edges };
}

export function limitSnaGraph(
  nodes: SnaNode[],
  edges: SnaEdge[],
  maxNodes: number
): { nodes: SnaNode[]; edges: SnaEdge[] } {
  const sliced = nodes.slice(0, maxNodes);
  const allowed = new Set(sliced.map((n) => n.id));
  const filteredEdges = edges.filter((e) => allowed.has(e.source) && allowed.has(e.target));
  return { nodes: sliced, edges: filteredEdges };
}

export function formatCompactNumber(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}
