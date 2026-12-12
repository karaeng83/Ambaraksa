import { NextResponse } from 'next/server';
import { evaluateUsernameBotRisk } from '@/lib/bot-detector';
import { insertMention } from '@/lib/data-store';
import { extractIndonesianEnrichment } from '@/lib/gemini-ingest';
import { analyzeVaderId } from '@/lib/vader-id';
import type { PlatformType } from '@/types/database';

export async function POST(req: Request) {
  const body = await req.json();
  if (!body?.project_id || !body?.content || !body?.author_username) {
    return NextResponse.json(
      { error: 'project_id, author_username, dan content wajib diisi' },
      { status: 400 }
    );
  }

  const platform: PlatformType = [
    'x',
    'instagram',
    'tiktok',
    'youtube',
    'facebook',
    'news',
  ].includes(body.platform)
    ? body.platform
    : 'x';

  const content = String(body.content);
  const vader = analyzeVaderId(content);
  const enriched = extractIndonesianEnrichment(content, vader.sentiment, vader.compound);
  const username = String(body.author_username).replace(/^@/, '');
  const botRisk = evaluateUsernameBotRisk(username);
  const followers = Number(body.author_followers) || 1200;

  const created = await insertMention({
    project_id: body.project_id,
    platform,
    author_username: username,
    author_name: body.author_name ? String(body.author_name) : username,
    author_followers: followers,
    content,
    url: body.url ? String(body.url) : `https://x.com/${username}/status/${Date.now()}`,
    sentiment: vader.sentiment,
    sentiment_score: vader.compound,
    emotion: vader.emotion,
    reach: Number(body.reach) || Math.max(250, Math.round(followers * 0.8)),
    engagement_count: Number(body.engagement_count) || 24,
    is_bot_suspected: Boolean(body.is_bot_suspected) || botRisk.score >= 50,
    published_at: body.published_at || new Date().toISOString(),
    channel_type: platform === 'news' ? 'media_online' : 'media_sosial',
    ...enriched,
  });

  return NextResponse.json({ mention: created, analysis: vader }, { status: 201 });
}
