import type { Mention, NationalBenchmark, PlatformType, SentimentType } from '@/types/database';
import { PLATFORM_META } from './analytics';
import { extractIndonesianEnrichment } from './gemini-ingest';
import { buildCompleteNationalBenchmarks } from './indonesia-benchmarks-master';

export interface SentimentSummary {
  total: number;
  positive: number;
  neutral: number;
  negative: number;
  positivePct: number;
  neutralPct: number;
  negativePct: number;
}

export interface TopicIssueItem {
  topic: string;
  count: number;
  dominantSentiment: SentimentType;
  sampleUrl?: string;
}

export interface ActorCountItem {
  name: string;
  username?: string;
  count: number;
  reach: number;
  platform?: PlatformType;
}

export interface KabupatenIssueItem {
  kabupaten: string;
  count: number;
  topIssue: string;
  negativeCount: number;
}

export interface PlatformIssueGroup {
  platform: PlatformType;
  label: string;
  totalCount: number;
  topIssues: TopicIssueItem[];
}

export interface CrisisItem {
  id: string;
  topic: string;
  content: string;
  url: string;
  platform: PlatformType;
  authorName: string;
  crisisAnalysis: string;
  publishedAt: string;
}

export type RankedBenchmark = NationalBenchmark & { total: number; rank: number };

export interface ExecutiveReportData {
  projectName: string;
  periodLabel: string;
  totalMentions: number;
  onlineCount: number;
  socialCount: number;
  onlineReach: number;
  socialReach: number;
  mediaOnlineInsights: string[];
  mediaSosialInsights: string[];
  leaderBenchmarks: RankedBenchmark[];
  regionBenchmarks: RankedBenchmark[];
  highlightedLeaderItem: RankedBenchmark | null;
  highlightedRegionItem: RankedBenchmark | null;
  dailyChannelTrend: Array<{
    date: string;
    label: string;
    mediaOnline: number;
    mediaSosial: number;
  }>;
  topIssuesOnline: TopicIssueItem[];
  topIssuesSocial: TopicIssueItem[];
  sentimentOnline: SentimentSummary;
  sentimentSocial: SentimentSummary;
  top10MediaOnline: ActorCountItem[];
  top10SocialAccounts: ActorCountItem[];
  officialExposure: Array<{ name: string; count: number }>;
  opdExposure: Array<{ name: string; count: number }>;
  topIssuesByKabupaten: KabupatenIssueItem[];
  topIssuesByPlatform: PlatformIssueGroup[];
  crisisOnline: CrisisItem[];
  crisisSocial: CrisisItem[];
}

function summarizeSentiment(list: Mention[]): SentimentSummary {
  const total = list.length;
  let positive = 0;
  let neutral = 0;
  let negative = 0;
  for (const m of list) {
    if (m.sentiment === 'positive') positive++;
    else if (m.sentiment === 'negative') negative++;
    else neutral++;
  }
  const denom = total || 1;
  const positivePct = Math.round((positive / denom) * 100);
  const neutralPct = Math.round((neutral / denom) * 100);
  const negativePct = total === 0 ? 0 : Math.max(0, 100 - positivePct - neutralPct);
  return { total, positive, neutral, negative, positivePct, neutralPct, negativePct };
}

function aggregateTopIssues(list: Mention[], limit = 5): TopicIssueItem[] {
  const map = new Map<
    string,
    { count: number; pos: number; neu: number; neg: number; sampleUrl?: string }
  >();

  for (const m of list) {
    const topic = (m.topic_cluster || '').trim() || 'Diskusi umum layanan publik';
    const cur = map.get(topic) || { count: 0, pos: 0, neu: 0, neg: 0, sampleUrl: m.url };
    cur.count += 1;
    if (m.sentiment === 'positive') cur.pos += 1;
    else if (m.sentiment === 'negative') cur.neg += 1;
    else cur.neu += 1;
    map.set(topic, cur);
  }

  return Array.from(map.entries())
    .map(([topic, s]) => {
      let dominantSentiment: SentimentType = 'neutral';
      if (s.pos >= s.neg && s.pos >= s.neu) dominantSentiment = 'positive';
      else if (s.neg >= s.pos && s.neg >= s.neu) dominantSentiment = 'negative';
      return {
        topic,
        count: s.count,
        dominantSentiment,
        sampleUrl: s.sampleUrl,
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

function aggregateActors(list: Mention[], limit = 10): ActorCountItem[] {
  const map = new Map<string, ActorCountItem>();
  for (const m of list) {
    const key = m.author_username.toLowerCase();
    const cur = map.get(key) || {
      name: m.author_name || m.author_username,
      username: m.author_username,
      count: 0,
      reach: 0,
      platform: m.platform,
    };
    cur.count += 1;
    cur.reach += m.reach;
    map.set(key, cur);
  }
  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || b.reach - a.reach)
    .slice(0, limit);
}

export function buildExecutiveReportData(
  rawMentions: Mention[],
  benchmarks: NationalBenchmark[],
  projectName: string,
  selectedRegionName = 'Sulawesi Barat',
  selectedLeaderName = 'Suhardi Duka',
  projectId = 'default'
): ExecutiveReportData {
  // Backfill enrichment in-memory for legacy Supabase rows created before schema enrichment
  const mentions = rawMentions.map((m) => {
    if (m.topic_cluster) return m;
    const enriched = extractIndonesianEnrichment(m.content, m.sentiment, m.sentiment_score);
    return {
      ...m,
      channel_type: m.channel_type ?? (m.platform === 'news' ? 'media_online' : 'media_sosial'),
      ...enriched,
    };
  });

  const onlineMentions = mentions.filter(
    (m) => (m.channel_type ?? (m.platform === 'news' ? 'media_online' : 'media_sosial')) === 'media_online'
  );
  const socialMentions = mentions.filter(
    (m) => (m.channel_type ?? (m.platform === 'news' ? 'media_online' : 'media_sosial')) === 'media_sosial'
  );

  const onlineReach = onlineMentions.reduce((s, m) => s + m.reach, 0);
  const socialReach = socialMentions.reduce((s, m) => s + m.reach, 0);

  const sentimentOnline = summarizeSentiment(onlineMentions);
  const sentimentSocial = summarizeSentiment(socialMentions);

  const topIssuesOnline = aggregateTopIssues(onlineMentions, 5);
  const topIssuesSocial = aggregateTopIssues(socialMentions, 5);

  const top10MediaOnline = aggregateActors(onlineMentions, 10);
  const top10SocialAccounts = aggregateActors(socialMentions, 10);

  // Benchmarks (always ensure complete 38 Leaders & 38 Regions)
  const completeBenchmarks = buildCompleteNationalBenchmarks(projectId, benchmarks);

  const regionSorted: RankedBenchmark[] = completeBenchmarks
    .filter((b) => b.category === 'region')
    .map((b) => ({
      ...b,
      is_highlighted: b.entity_name.toLowerCase() === selectedRegionName.trim().toLowerCase(),
      total: b.online_count + b.social_count,
    }))
    .sort((a, b) => b.total - a.total)
    .map((b, idx) => ({ ...b, rank: idx + 1 }));

  const leaderSorted: RankedBenchmark[] = completeBenchmarks
    .filter((b) => b.category === 'leader')
    .map((b) => ({
      ...b,
      is_highlighted: b.entity_name.toLowerCase() === selectedLeaderName.trim().toLowerCase(),
      total: b.online_count + b.social_count,
    }))
    .sort((a, b) => b.total - a.total)
    .map((b, idx) => ({ ...b, rank: idx + 1 }));

  const highlightedRegion = regionSorted.find((r) => r.is_highlighted) || regionSorted[0] || null;
  const highlightedLeader = leaderSorted.find((l) => l.is_highlighted) || leaderSorted[0] || null;

  const periodLabel = highlightedRegion?.period_label || 'Periode Pemantauan Aktif';

  // 5 Executive Insight bullets for Media Online
  const mediaOnlineInsights: string[] = [
    `Total eksposur Media Online tercatat sebanyak ${onlineMentions.length.toLocaleString('id-ID')} pemberitaan dengan estimasi jangkauan ${onlineReach.toLocaleString('id-ID')} pembaca.`,
    highlightedRegion
      ? `Dalam pemetaan nasional 38 provinsi, ${highlightedRegion.entity_name} menempati peringkat #${highlightedRegion.rank} dari 38 provinsi (${highlightedRegion.online_count.toLocaleString('id-ID')} artikel berita & total eksposur ${highlightedRegion.total.toLocaleString('id-ID')}).`
      : 'Belum ada data benchmark provinsi nasional pada proyek ini.',
    topIssuesOnline[0]
      ? `Isu dominan di Media Online adalah "${topIssuesOnline[0].topic}" (${topIssuesOnline[0].count} pemberitaan).`
      : 'Belum ada klaster isu dominan di Media Online.',
    `Komposisi sentimen Media Online: ${sentimentOnline.positivePct}% Positif, ${sentimentOnline.neutralPct}% Netral, dan ${sentimentOnline.negativePct}% Negatif.`,
    top10MediaOnline[0]
      ? `Portal media paling aktif memberitakan isu proyek adalah ${top10MediaOnline[0].name} dengan ${top10MediaOnline[0].count} artikel terindeks.`
      : 'Belum ada media daring yang tercatat aktif.',
  ];

  // 5 Executive Insight bullets for Media Sosial
  const mediaSosialInsights: string[] = [
    `Total eksposur Media Sosial tercatat sebanyak ${socialMentions.length.toLocaleString('id-ID')} percakapan lintas platform dengan estimasi jangkauan ${socialReach.toLocaleString('id-ID')} impresi.`,
    highlightedLeader
      ? `Pada klaster perbandingan 38 Pemimpin Daerah, ${highlightedLeader.entity_name} berada di peringkat #${highlightedLeader.rank} dari 38 gubernur (${highlightedLeader.social_count.toLocaleString('id-ID')} interaksi sosial & total eksposur ${highlightedLeader.total.toLocaleString('id-ID')}).`
      : 'Belum ada data benchmark pemimpin daerah pada proyek ini.',
    topIssuesSocial[0]
      ? `Topik paling ramai di Media Sosial adalah "${topIssuesSocial[0].topic}" (${topIssuesSocial[0].count} percakapan).`
      : 'Belum ada topik dominan di Media Sosial.',
    `Komposisi sentimen Media Sosial: ${sentimentSocial.positivePct}% Positif, ${sentimentSocial.neutralPct}% Netral, dan ${sentimentSocial.negativePct}% Negatif.`,
    top10SocialAccounts[0]
      ? `Akun media sosial paling aktif berpartisipasi adalah @${top10SocialAccounts[0].username} (${top10SocialAccounts[0].count} unggahan).`
      : 'Belum ada akun media sosial yang tercatat aktif.',
  ];

  // Daily trend Media Online vs Media Sosial
  const dayMap = new Map<string, { mediaOnline: number; mediaSosial: number }>();
  for (const m of mentions) {
    const dateKey = new Date(m.published_at).toISOString().slice(0, 10);
    const cur = dayMap.get(dateKey) || { mediaOnline: 0, mediaSosial: 0 };
    const ch = m.channel_type ?? (m.platform === 'news' ? 'media_online' : 'media_sosial');
    if (ch === 'media_online') cur.mediaOnline += 1;
    else cur.mediaSosial += 1;
    dayMap.set(dateKey, cur);
  }
  const dailyChannelTrend = Array.from(dayMap.keys())
    .sort()
    .map((date) => {
      const val = dayMap.get(date)!;
      const d = new Date(`${date}T00:00:00Z`);
      const label = d.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        timeZone: 'UTC',
      });
      return {
        date,
        label,
        mediaOnline: val.mediaOnline,
        mediaSosial: val.mediaSosial,
      };
    });

  // Official & OPD Exposure
  const officialMap = new Map<string, number>();
  const opdMap = new Map<string, number>();
  for (const m of mentions) {
    if (m.entity_official) {
      officialMap.set(m.entity_official, (officialMap.get(m.entity_official) || 0) + 1);
    }
    if (m.entity_opd) {
      opdMap.set(m.entity_opd, (opdMap.get(m.entity_opd) || 0) + 1);
    }
  }
  const officialExposure = Array.from(officialMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  const opdExposure = Array.from(opdMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // Top Issues by Kabupaten
  const kabMap = new Map<string, Mention[]>();
  for (const m of mentions) {
    if (m.region_kabupaten) {
      const list = kabMap.get(m.region_kabupaten) || [];
      list.push(m);
      kabMap.set(m.region_kabupaten, list);
    }
  }
  const topIssuesByKabupaten: KabupatenIssueItem[] = Array.from(kabMap.entries())
    .map(([kabupaten, list]) => {
      const top = aggregateTopIssues(list, 1)[0];
      return {
        kabupaten,
        count: list.length,
        topIssue: top?.topic || 'Diskusi layanan publik',
        negativeCount: list.filter((x) => x.sentiment === 'negative').length,
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // Top Issues per Platform (Facebook, TikTok, Instagram, YouTube, X)
  const socialPlatforms: PlatformType[] = ['facebook', 'tiktok', 'instagram', 'youtube', 'x'];
  const topIssuesByPlatform: PlatformIssueGroup[] = socialPlatforms.map((p) => {
    const platMentions = mentions.filter((m) => m.platform === p);
    return {
      platform: p,
      label: PLATFORM_META[p].label,
      totalCount: platMentions.length,
      topIssues: aggregateTopIssues(platMentions, 3),
    };
  });

  // Crisis tables
  const toCrisisItem = (m: Mention): CrisisItem => ({
    id: m.id,
    topic: m.topic_cluster || m.content.slice(0, 72),
    content: m.content,
    url: m.url,
    platform: m.platform,
    authorName: m.author_name || m.author_username,
    crisisAnalysis:
      m.crisis_analysis ||
      'Perlu pemantauan intensif dan rilis klarifikasi resmi untuk mencegah eskalasi sentimen negatif publik.',
    publishedAt: m.published_at,
  });

  const crisisOnline = onlineMentions
    .filter((m) => Boolean(m.is_crisis_potential))
    .slice(0, 12)
    .map(toCrisisItem);

  const crisisSocial = socialMentions
    .filter((m) => Boolean(m.is_crisis_potential))
    .slice(0, 12)
    .map(toCrisisItem);

  return {
    projectName,
    periodLabel,
    totalMentions: mentions.length,
    onlineCount: onlineMentions.length,
    socialCount: socialMentions.length,
    onlineReach,
    socialReach,
    mediaOnlineInsights,
    mediaSosialInsights,
    leaderBenchmarks: leaderSorted,
    regionBenchmarks: regionSorted,
    highlightedLeaderItem: highlightedLeader,
    highlightedRegionItem: highlightedRegion,
    dailyChannelTrend,
    topIssuesOnline,
    topIssuesSocial,
    sentimentOnline,
    sentimentSocial,
    top10MediaOnline,
    top10SocialAccounts,
    officialExposure,
    opdExposure,
    topIssuesByKabupaten,
    topIssuesByPlatform,
    crisisOnline,
    crisisSocial,
  };
}
