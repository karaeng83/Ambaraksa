import { detectCoordinatedBehavior, evaluateUsernameBotRisk } from './bot-detector';
import { insertIngestBatch, readAllData } from './data-store';
import { analyzeBatchWithGemini } from './gemini-ingest';
import type { Interaction, InteractionType, Mention, PlatformType } from '@/types/database';

export interface ExplicitInteractionHint {
  target_user: string;
  interaction_type: InteractionType;
}

export interface RawIngestItem {
  project_id?: string;
  platform?: string;
  author_username?: string;
  username?: string;
  author_name?: string;
  author_followers?: number | string;
  followers?: number | string;
  author_following?: number | string;
  following?: number | string;
  content?: string;
  text?: string;
  url?: string;
  reach?: number | string;
  engagement_count?: number | string;
  engagement?: number | string;
  published_at?: string;
  target_user?: string;
  interaction_type?: string;
  explicit_interactions?: ExplicitInteractionHint[];
}

function normalizePlatform(raw?: string): PlatformType {
  const val = (raw || '').toLowerCase().trim();
  if (val === 'twitter' || val === 'x') return 'x';
  if (val === 'ig' || val === 'instagram') return 'instagram';
  if (val === 'tiktok') return 'tiktok';
  if (val === 'youtube' || val === 'yt') return 'youtube';
  if (val === 'facebook' || val === 'fb') return 'facebook';
  if (val === 'news' || val === 'berita') return 'news';
  return 'x';
}

function normalizeInteractionType(raw?: string, content?: string): InteractionType {
  const val = (raw || '').toLowerCase().trim();
  if (val === 'reply' || val === 'repost' || val === 'mention') return val;
  if (content && /^(rt\s|repost)/i.test(content.trim())) return 'repost';
  if (content && content.trim().startsWith('@')) return 'reply';
  return 'mention';
}

export async function runIngestPipeline(
  rawItems: RawIngestItem[],
  explicitProjectId?: string
) {
  const snapshot = await readAllData();
  const defaultProjectId =
    explicitProjectId || snapshot.projects[0]?.id || crypto.randomUUID();

  const validItems = rawItems
    .map((item) => {
      const content = String(item.content ?? item.text ?? '').trim();
      const username = String(item.author_username ?? item.username ?? 'anonim_netizen')
        .replace(/^@/, '')
        .trim();
      return { item, content, username };
    })
    .filter((entry) => entry.content.length > 0);

  if (validItems.length === 0) {
    return {
      ok: true,
      engine: 'vader-id-fallback' as const,
      storageMode: snapshot.mode,
      mentionsInserted: 0,
      interactionsInserted: 0,
      coordinatedBotsFlagged: 0,
      sampleAnalyzed: [],
    };
  }

  const { results: analyzed, engine, warning } = await analyzeBatchWithGemini(
    validItems.map((v) => v.content)
  );

  const followingMap = new Map<string, number>();
  const tempMentions: Mention[] = [];
  const preparedInteractions: Omit<Interaction, 'id'>[] = [];

  validItems.forEach(({ item, content, username }, idx) => {
    const analysis = analyzed[idx];
    const platform = normalizePlatform(item.platform);
    const projectId = item.project_id || defaultProjectId;
    const followers = Math.max(0, Number(item.author_followers ?? item.followers) || 850);
    const followingRaw = item.author_following ?? item.following;
    if (followingRaw !== undefined && followingRaw !== '') {
      followingMap.set(username.toLowerCase(), Math.max(0, Number(followingRaw) || 0));
    }

    const reach = Math.max(100, Number(item.reach) || Math.round(followers * 1.35));
    const engagementCount = Math.max(
      1,
      Number(item.engagement_count ?? item.engagement) || Math.round(reach * 0.04)
    );
    const publishedAt = item.published_at
      ? new Date(item.published_at).toISOString()
      : new Date().toISOString();

    const usernameBot = evaluateUsernameBotRisk(username);

    const channelType = platform === 'news' ? 'media_online' : 'media_sosial';

    const mentionObj: Mention = {
      id: `ingest-tmp-${idx}`,
      project_id: projectId,
      platform,
      author_username: username,
      author_name: String(item.author_name || username),
      author_followers: followers,
      content,
      url: item.url ? String(item.url) : `https://x.com/${username}/status/${Date.now() + idx}`,
      sentiment: analysis.sentiment,
      sentiment_score: analysis.sentiment_score,
      emotion: analysis.emotion,
      reach,
      engagement_count: engagementCount,
      is_bot_suspected: usernameBot.score >= 55,
      published_at: publishedAt,
      channel_type: channelType,
      topic_cluster: analysis.topic_cluster,
      entity_opd: analysis.entity_opd,
      entity_official: analysis.entity_official,
      region_kabupaten: analysis.region_kabupaten,
      is_crisis_potential: analysis.is_crisis_potential,
      crisis_analysis: analysis.crisis_analysis,
    };
    tempMentions.push(mentionObj);

    const explicitPairs = new Map<string, InteractionType>();

    // 1. Apply explicit SNA edges (retweet, reply, quote) first so their exact types are preserved
    if (Array.isArray(item.explicit_interactions)) {
      for (const hint of item.explicit_interactions) {
        const tgt = String(hint.target_user || '').replace(/^@/, '').toLowerCase();
        if (!tgt || tgt === username.toLowerCase()) continue;
        const key = `${tgt}::${hint.interaction_type}`;
        explicitPairs.set(key, hint.interaction_type);
      }
    }

    if (item.target_user) {
      const tgt = String(item.target_user).replace(/^@/, '').toLowerCase();
      if (tgt && tgt !== username.toLowerCase()) {
        const itType = normalizeInteractionType(item.interaction_type, content);
        explicitPairs.set(`${tgt}::${itType}`, itType);
      }
    }

    // 2. Add remaining @username mentions from text as interaction_type = 'mention'
    const alreadyLinkedTargets = new Set(
      Array.from(explicitPairs.keys()).map((k) => k.split('::')[0])
    );
    for (const tgt of analysis.target_users) {
      const cleanTgt = tgt.replace(/^@/, '').toLowerCase();
      if (!cleanTgt || cleanTgt === username.toLowerCase()) continue;
      if (!alreadyLinkedTargets.has(cleanTgt)) {
        explicitPairs.set(`${cleanTgt}::mention`, 'mention');
      }
    }

    for (const [compoundKey, interactionType] of explicitPairs.entries()) {
      const tgt = compoundKey.split('::')[0];
      preparedInteractions.push({
        project_id: projectId,
        source_user: username,
        target_user: tgt,
        interaction_type: interactionType,
        weight: 1,
        created_at: publishedAt,
      });
    }
  });

  const combinedForScan = [...tempMentions, ...snapshot.mentions];
  const coord = detectCoordinatedBehavior(combinedForScan, followingMap);

  const existingBotFlagsToPersist: string[] = [];
  const finalMentions: Omit<Mention, 'id'>[] = tempMentions.map((m) => {
    const flagged = m.is_bot_suspected || coord.flaggedMentionIds.has(m.id);
    const { id: _discard, ...rest } = m;
    void _discard;
    return { ...rest, is_bot_suspected: flagged };
  });

  for (const existing of snapshot.mentions) {
    if (!existing.is_bot_suspected && coord.flaggedMentionIds.has(existing.id)) {
      existingBotFlagsToPersist.push(existing.id);
    }
  }

  const dbRes = await insertIngestBatch(
    finalMentions,
    preparedInteractions,
    existingBotFlagsToPersist
  );

  return {
    ok: true,
    engine,
    warning,
    storageMode: dbRes.mode,
    mentionsInserted: dbRes.mentionsInserted,
    interactionsInserted: dbRes.interactionsInserted,
    coordinatedBotsFlagged: finalMentions.filter((m) => m.is_bot_suspected).length,
    sampleAnalyzed: finalMentions.slice(0, 3).map((m) => ({
      author_username: m.author_username,
      channel_type: m.channel_type,
      sentiment: m.sentiment,
      sentiment_score: m.sentiment_score,
      emotion: m.emotion,
      topic_cluster: m.topic_cluster,
      entity_opd: m.entity_opd,
      entity_official: m.entity_official,
      region_kabupaten: m.region_kabupaten,
      is_crisis_potential: m.is_crisis_potential,
      crisis_analysis: m.crisis_analysis,
      is_bot_suspected: m.is_bot_suspected,
    })),
  };
}
