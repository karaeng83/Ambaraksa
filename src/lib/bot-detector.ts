/**
 * Bot, Buzzer & Coordinated Account Anomaly Detector
 * Combines:
 * - Cosine Similarity (> 85%) in close time windows (coordinated copy-paste campaigns)
 * - Following/Follower ratio anomalies
 * - Username pattern heuristics (inspired by social-analyzer-main)
 * - SNA Degree Centrality integration
 */

import type { Interaction, Mention, SentimentType } from '@/types/database';

export interface AccountProfileSummary {
  username: string;
  authorName: string;
  followers: number;
  following?: number;
  followingFollowerRatio?: number;
  mentionCount: number;
  totalReach: number;
  totalEngagement: number;
  avgSentiment: number;
  dominantSentiment: SentimentType;
  degreeCentrality: number;
  inDegree: number;
  outDegree: number;
  maxCosineSimilarity: number; // 0 to 100 (%)
  platforms: string[];
  isBotSuspected: boolean;
  botRiskScore: number; // 0 - 100
  influenceScore: number; // 0 - 100
  signals: string[];
}

function normalizeForCosine(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = cleaned.split(' ').filter((w) => w.length >= 2);
  // Combine unigrams and bigrams for accurate copy-paste similarity
  const tokens = [...words];
  for (let i = 0; i < words.length - 1; i++) {
    tokens.push(`${words[i]}_${words[i + 1]}`);
  }
  return tokens;
}

export function computeCosineSimilarity(textA: string, textB: string): number {
  const tokensA = normalizeForCosine(textA);
  const tokensB = normalizeForCosine(textB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const freqA = new Map<string, number>();
  const freqB = new Map<string, number>();
  for (const t of tokensA) freqA.set(t, (freqA.get(t) || 0) + 1);
  for (const t of tokensB) freqB.set(t, (freqB.get(t) || 0) + 1);

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [k, vA] of freqA.entries()) {
    normA += vA * vA;
    const vB = freqB.get(k);
    if (vB) dot += vA * vB;
  }
  for (const vB of freqB.values()) {
    normB += vB * vB;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface CoordinatedDetectionResult {
  flaggedMentionIds: Set<string>;
  flaggedUsernames: Set<string>;
  userMaxSimilarity: Map<string, number>;
  userReasons: Map<string, string[]>;
}

/**
 * Scans mentions for coordinated behavior:
 * 1. Cosine similarity > 0.85 within a 2-hour (120 min) time window
 * 2. Abnormal following/follower ratio (> 5.0 with following >= 150 or followers < 100 & following > 300)
 */
export function detectCoordinatedBehavior(
  mentions: Mention[],
  followingByUser?: Map<string, number>
): CoordinatedDetectionResult {
  const flaggedMentionIds = new Set<string>();
  const flaggedUsernames = new Set<string>();
  const userMaxSimilarity = new Map<string, number>();
  const userReasons = new Map<string, string[]>();

  const addReason = (user: string, reason: string) => {
    const key = user.toLowerCase();
    const list = userReasons.get(key) || [];
    if (!list.includes(reason)) list.push(reason);
    userReasons.set(key, list);
  };

  const WINDOW_MS = 120 * 60 * 1000; // 2 hours
  const sorted = [...mentions].sort(
    (a, b) => new Date(a.published_at).getTime() - new Date(b.published_at).getTime()
  );

  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const tA = new Date(a.published_at).getTime();
    const userA = a.author_username.toLowerCase();

    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      const tB = new Date(b.published_at).getTime();
      if (tB - tA > WINDOW_MS) break;

      const sim = computeCosineSimilarity(a.content, b.content);
      if (sim > 0.85) {
        const pct = Math.round(sim * 100);
        const userB = b.author_username.toLowerCase();

        flaggedMentionIds.add(a.id);
        flaggedMentionIds.add(b.id);
        flaggedUsernames.add(userA);
        flaggedUsernames.add(userB);

        userMaxSimilarity.set(userA, Math.max(userMaxSimilarity.get(userA) || 0, pct));
        userMaxSimilarity.set(userB, Math.max(userMaxSimilarity.get(userB) || 0, pct));

        const label =
          userA === userB
            ? `Unggahan repetitif berdekatan (cosine similarity ${pct}%)`
            : `Narasi terkoordinasi identik dgn @${userB} (similarity ${pct}%)`;
        const labelB =
          userA === userB
            ? label
            : `Narasi terkoordinasi identik dgn @${userA} (similarity ${pct}%)`;

        addReason(userA, label);
        addReason(userB, labelB);
      }
    }

    // Abnormal following/follower ratio check when metadata is provided
    const following = followingByUser?.get(userA);
    if (following !== undefined) {
      const ratio = following / Math.max(1, a.author_followers);
      if ((ratio > 5 && following >= 150) || (a.author_followers < 100 && following > 300)) {
        flaggedMentionIds.add(a.id);
        flaggedUsernames.add(userA);
        addReason(
          userA,
          `Rasio following/follower tidak wajar (${following}/${a.author_followers} = ${ratio.toFixed(1)}x)`
        );
      }
    }
  }

  return {
    flaggedMentionIds,
    flaggedUsernames,
    userMaxSimilarity,
    userReasons,
  };
}

export function evaluateUsernameBotRisk(username: string): { score: number; signals: string[] } {
  const clean = username.replace(/^@/, '');
  const signals: string[] = [];
  let score = 0;

  const digitMatch = clean.match(/\d/g);
  const digitCount = digitMatch ? digitMatch.length : 0;
  const digitRatio = clean.length > 0 ? digitCount / clean.length : 0;

  if (/\d{4,}$/.test(clean)) {
    score += 35;
    signals.push('Akhiran 4+ digit numerik acak');
  } else if (digitRatio > 0.28) {
    score += 22;
    signals.push('Rasio angka pada username tinggi');
  }

  if (/(buzzer|promo|indo\d+|suara\d+|rakyat\d+|fakta\d+|netizen\d+|bot)/i.test(clean)) {
    score += 25;
    signals.push('Pola penamaan akun klaster/anonim');
  }

  if ((clean.match(/_/g) || []).length >= 2) {
    score += 12;
    signals.push('Penggunaan underscore berulang');
  }

  return { score: Math.min(100, score), signals };
}

export function buildInfluencersAndBots(
  mentions: Mention[],
  interactions: Interaction[] = [],
  followingByUser?: Map<string, number>
): AccountProfileSummary[] {
  const coordinated = detectCoordinatedBehavior(mentions, followingByUser);

  const degreeMap = new Map<string, { inDeg: number; outDeg: number; total: number }>();
  for (const edge of interactions) {
    const src = edge.source_user.replace(/^@/, '').toLowerCase();
    const tgt = edge.target_user.replace(/^@/, '').toLowerCase();
    const sRec = degreeMap.get(src) || { inDeg: 0, outDeg: 0, total: 0 };
    const tRec = degreeMap.get(tgt) || { inDeg: 0, outDeg: 0, total: 0 };
    sRec.outDeg += 1;
    sRec.total += 1;
    tRec.inDeg += 1;
    tRec.total += 1;
    degreeMap.set(src, sRec);
    degreeMap.set(tgt, tRec);
  }

  const byUser = new Map<string, Mention[]>();
  for (const m of mentions) {
    const key = m.author_username.replace(/^@/, '').toLowerCase();
    const list = byUser.get(key) || [];
    list.push(m);
    byUser.set(key, list);
  }

  const summaries: AccountProfileSummary[] = [];

  for (const [userKey, userMentions] of byUser.entries()) {
    const latest = userMentions[0];
    const followers = Math.max(...userMentions.map((m) => m.author_followers));
    const following = followingByUser?.get(userKey);
    const followingFollowerRatio =
      following !== undefined ? Number((following / Math.max(1, followers)).toFixed(2)) : undefined;

    const totalReach = userMentions.reduce((sum, m) => sum + m.reach, 0);
    const totalEngagement = userMentions.reduce((sum, m) => sum + m.engagement_count, 0);
    const avgSentiment =
      userMentions.reduce((sum, m) => sum + m.sentiment_score, 0) / userMentions.length;

    let dominantSentiment: SentimentType = 'neutral';
    if (avgSentiment >= 0.05) dominantSentiment = 'positive';
    else if (avgSentiment <= -0.05) dominantSentiment = 'negative';

    const platforms = Array.from(new Set(userMentions.map((m) => m.platform)));
    const deg = degreeMap.get(userKey) || { inDeg: 0, outDeg: 0, total: 0 };
    const maxSim = coordinated.userMaxSimilarity.get(userKey) || 0;
    const coordSignals = coordinated.userReasons.get(userKey) || [];
    const flaggedInDb = userMentions.some((m) => m.is_bot_suspected);
    const flaggedCoord = coordinated.flaggedUsernames.has(userKey);

    const usernameRisk = evaluateUsernameBotRisk(latest.author_username);
    let botScore = usernameRisk.score;
    const signals = [...usernameRisk.signals, ...coordSignals];

    if (maxSim > 85) {
      botScore += 45;
    }

    if (flaggedInDb) {
      botScore += 30;
      if (signals.length === 0) {
        signals.push('Ditandai sebagai akun buzzer/terkoordinasi');
      }
    }

    if (followers < 350 && userMentions.length >= 2) {
      botScore += 20;
      signals.push('Akun pengikut rendah dengan frekuensi unggah tinggi');
    }

    if (followers < 250 && totalEngagement > followers * 2.5) {
      botScore += 15;
      signals.push('Rasio engagement terhadap followers tidak wajar');
    }

    const rawInfluence =
      Math.log10(Math.max(10, followers)) * 10 +
      Math.log10(Math.max(10, totalReach)) * 7 +
      Math.min(20, deg.total * 2.2) +
      Math.log10(Math.max(1, totalEngagement)) * 5;
    const isBot = flaggedInDb || flaggedCoord || botScore >= 55;
    const penalty = isBot ? 0.4 : 1;

    summaries.push({
      username: latest.author_username.replace(/^@/, ''),
      authorName: latest.author_name,
      followers,
      following,
      followingFollowerRatio,
      mentionCount: userMentions.length,
      totalReach,
      totalEngagement,
      avgSentiment: Number(avgSentiment.toFixed(2)),
      dominantSentiment,
      degreeCentrality: deg.total,
      inDegree: deg.inDeg,
      outDegree: deg.outDeg,
      maxCosineSimilarity: maxSim,
      platforms,
      isBotSuspected: isBot,
      botRiskScore: Math.min(100, botScore),
      influenceScore: Math.min(100, Math.round(rawInfluence * penalty)),
      signals: Array.from(new Set(signals)),
    });
  }

  return summaries;
}
