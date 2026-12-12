import type { ConnectedAccount, TargetAccount } from '@/types/database';
import type { ExplicitInteractionHint, RawIngestItem } from './ingest-pipeline';

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugifyUsername(name: string, fallback = 'media_id'): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug || fallback;
}

export function normalizeSearchKeyword(raw: string): string {
  const trimmed = raw.trim();
  if (/^(from:|to:|site:|@)|(\sOR\s|\sAND\s)/i.test(trimmed)) {
    return trimmed;
  }
  const stripped = trimmed.replace(/^#/, '');
  // Convert CamelCase like TransportasiPublik -> Transportasi Publik for better live search recall
  return stripped.replace(/([a-z])([A-Z])/g, '$1 $2').trim();
}

function parseRelativeIndonesianOrEnglishDate(raw?: string): string {
  if (!raw) return new Date().toISOString();
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();

  const lower = raw.toLowerCase();
  const numMatch = lower.match(/(\d+)/);
  const amount = numMatch ? Number(numMatch[1]) : 1;
  const now = Date.now();
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;

  if (/(menit|minute)/.test(lower)) return new Date(now - amount * 60 * 1000).toISOString();
  if (/(jam|hour)/.test(lower)) return new Date(now - amount * HOUR).toISOString();
  if (/(hari|day)/.test(lower)) return new Date(now - amount * DAY).toISOString();
  if (/(minggu|week)/.test(lower)) return new Date(now - amount * 7 * DAY).toISOString();
  if (/(bulan|month)/.test(lower)) return new Date(now - amount * 30 * DAY).toISOString();
  return new Date(now - DAY).toISOString();
}

export async function crawlGoogleNewsRss(
  keyword: string,
  projectId: string,
  limit = 10
): Promise<RawIngestItem[]> {
  const query = normalizeSearchKeyword(keyword);
  const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
    query
  )}&hl=id&gl=ID&ceid=ID:id`;

  try {
    const res = await fetch(rssUrl, {
      headers: { 'User-Agent': 'AmbaraksaBot/1.0 (+https://ambaraksa.local)' },
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const xml = await res.text();

    const items: RawIngestItem[] = [];
    const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);

    for (const match of itemMatches) {
      if (items.length >= limit) break;
      const block = match[1];

      const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';
      const rawLink = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '';
      const rawPubDate = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '';
      const rawSource = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? '';

      let title = decodeXmlEntities(rawTitle);
      let sourceName = decodeXmlEntities(rawSource);

      // Google News titles typically end with " - Media Name"
      const dashIdx = title.lastIndexOf(' - ');
      if (dashIdx > 10) {
        if (!sourceName) sourceName = title.slice(dashIdx + 3).trim();
        title = title.slice(0, dashIdx).trim();
      }
      if (!sourceName) sourceName = 'Berita Daring ID';

      const url = decodeXmlEntities(rawLink);
      if (!title || !url) continue;

      const publishedAt = parseRelativeIndonesianOrEnglishDate(decodeXmlEntities(rawPubDate));
      const username = slugifyUsername(sourceName, 'berita_id');

      items.push({
        project_id: projectId,
        platform: 'news',
        author_username: username,
        author_name: sourceName,
        author_followers: 450000,
        content: `${title} (${sourceName})`,
        url,
        reach: 32000,
        engagement_count: 145,
        published_at: publishedAt,
      });
    }

    return items;
  } catch {
    return [];
  }
}

function detectPlatformAndUsernameFromSerper(
  url: string,
  displayedLink = '',
  title = '',
  fallbackIndex = 0
): { platform: 'x' | 'tiktok' | 'instagram'; username: string } {
  const lowerUrl = url.toLowerCase();
  const lowerDisp = displayedLink.toLowerCase();

  let platform: 'x' | 'tiktok' | 'instagram' = 'x';
  if (lowerUrl.includes('tiktok.com') || lowerDisp.includes('tiktok')) {
    platform = 'tiktok';
  } else if (
    lowerUrl.includes('instagram.com') ||
    lowerDisp.includes('instagram') ||
    lowerDisp.includes('suka')
  ) {
    platform = 'instagram';
  } else if (lowerUrl.includes('x.com') || lowerUrl.includes('twitter.com')) {
    platform = 'x';
  }

  let username = '';
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const reserved = new Set(['p', 'reel', 'reels', 'explore', 'hashtag', 'search', 'i', 'home', 'watch']);

    if (platform === 'tiktok') {
      const atSeg = segments.find((s) => s.startsWith('@'));
      if (atSeg) username = atSeg.slice(1);
    } else if (segments[0] && !reserved.has(segments[0].toLowerCase())) {
      username = segments[0].replace(/^@/, '');
    }
  } catch {
    // ignore URL parse error
  }

  if (!username) {
    const handleInTitle = title.match(/@([a-zA-Z0-9_.]+)/)?.[1];
    if (handleInTitle) {
      username = handleInTitle;
    } else {
      username = `${platform}_netizen_${fallbackIndex + 1}`;
    }
  }

  return { platform, username: username.toLowerCase() };
}

export async function crawlSocialViaSerper(
  keyword: string,
  projectId: string,
  limit = 10
): Promise<{ items: RawIngestItem[]; usedSerper: boolean; error?: string }> {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey || apiKey.includes('your-serper')) {
    return { items: [], usedSerper: false };
  }

  const queryTerm = normalizeSearchKeyword(keyword);
  const query = `"${queryTerm}" (site:x.com OR site:twitter.com OR site:tiktok.com OR site:instagram.com)`;

  try {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: query,
        gl: 'id',
        hl: 'id',
        num: limit,
      }),
      cache: 'no-store',
    });

    if (!res.ok) {
      return { items: [], usedSerper: true, error: `Serper HTTP ${res.status}` };
    }

    const data = await res.json();
    const organic: Array<{
      title?: string;
      link?: string;
      snippet?: string;
      displayedLink?: string;
      date?: string;
    }> = data.organic || [];

    const items: RawIngestItem[] = organic
      .filter((entry) => entry.link && (entry.snippet || entry.title))
      .map((entry, idx) => {
        const link = entry.link!;
        const title = entry.title || '';
        const snippet = entry.snippet || '';
        const displayedLink = entry.displayedLink || '';

        const { platform, username } = detectPlatformAndUsernameFromSerper(
          link,
          displayedLink,
          `${title} ${snippet}`,
          idx
        );

        const likesMatch = displayedLink.match(/(\d+)\+?\s*(suka|likes|komentar|tayangan)/i);
        const engagement = likesMatch ? Math.max(10, Number(likesMatch[1])) : 35 + idx * 12;
        const followers = 1500 + idx * 450;

        const combinedContent =
          snippet && title && !snippet.startsWith(title.slice(0, 20))
            ? `${title} — ${snippet}`
            : snippet || title;

        return {
          project_id: projectId,
          platform,
          author_username: username,
          author_name: username,
          author_followers: followers,
          content: combinedContent,
          url: link,
          reach: Math.max(followers, engagement * 18),
          engagement_count: engagement,
          published_at: parseRelativeIndonesianOrEnglishDate(entry.date),
        };
      });

    return { items, usedSerper: true };
  } catch (err) {
    return {
      items: [],
      usedSerper: true,
      error: err instanceof Error ? err.message : 'Gagal menghubungi Serper API',
    };
  }
}

interface ApifyAuthor {
  userName?: string;
  username?: string;
  name?: string;
  followers?: number;
  following?: number;
}

interface ApifyTweetItem {
  id?: string;
  url?: string;
  twitterUrl?: string;
  text?: string;
  fullText?: string;
  retweetCount?: number;
  replyCount?: number;
  likeCount?: number;
  quoteCount?: number;
  viewCount?: number;
  createdAt?: string;
  isReply?: boolean;
  isRetweet?: boolean;
  isQuote?: boolean;
  inReplyToUsername?: string;
  inReplyToUser?: ApifyAuthor;
  retweetedStatus?: { author?: ApifyAuthor };
  retweeted_tweet?: { author?: ApifyAuthor };
  quotedStatus?: { author?: ApifyAuthor };
  quoted_tweet?: { author?: ApifyAuthor };
  quote?: { author?: ApifyAuthor };
  author?: ApifyAuthor;
}

export async function crawlTwitterViaApify(
  keywords: string[],
  projectId: string,
  maxTweets = 500
): Promise<{ items: RawIngestItem[]; usedApify: boolean; error?: string }> {
  const token = process.env.APIFY_API_TOKEN;
  if (!token || token.includes('your-apify')) {
    return { items: [], usedApify: false };
  }

  const actorId = process.env.APIFY_TWITTER_ACTOR_ID || 'apidojo~tweet-scraper';
  const searchTerms = keywords.map(normalizeSearchKeyword).filter(Boolean);
  if (searchTerms.length === 0) {
    return { items: [], usedApify: false };
  }

  const clampedMax = Math.min(2000, Math.max(1, Math.round(maxTweets)));

  try {
    const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(
      actorId
    )}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&maxItems=${clampedMax}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        searchTerms,
        maxItems: clampedMax,
        sort: 'Latest',
        tweetLanguage: 'id',
      }),
      cache: 'no-store',
    });

    if (!res.ok) {
      return { items: [], usedApify: true, error: `Apify HTTP ${res.status}` };
    }

    const tweets = (await res.json()) as ApifyTweetItem[];
    if (!Array.isArray(tweets)) {
      return { items: [], usedApify: true, error: 'Respons Apify bukan array' };
    }

    const items: RawIngestItem[] = tweets
      .filter((t) => (t.fullText || t.text) && (t.url || t.twitterUrl))
      .map((t) => {
        const content = String(t.fullText || t.text || '').trim();
        const username = (t.author?.userName || t.author?.username || 'x_user').replace(/^@/, '');
        const followers = Math.max(0, Number(t.author?.followers) || 0);
        const following =
          t.author?.following !== undefined ? Math.max(0, Number(t.author.following)) : undefined;
        const engagement =
          (Number(t.likeCount) || 0) +
          (Number(t.retweetCount) || 0) +
          (Number(t.replyCount) || 0);
        const reach = Math.max(100, Number(t.viewCount) || followers);

        // Extract explicit SNA edges per tweet: Retweet, Reply, Quote Tweet
        const explicitInteractions: ExplicitInteractionHint[] = [];

        // 1. Retweet
        const rtAuthor =
          t.retweetedStatus?.author?.userName ||
          t.retweetedStatus?.author?.username ||
          t.retweeted_tweet?.author?.userName ||
          t.retweeted_tweet?.author?.username ||
          content.match(/^RT\s+@([a-zA-Z0-9_.]+):/i)?.[1];
        if (rtAuthor) {
          explicitInteractions.push({
            target_user: rtAuthor.replace(/^@/, '').toLowerCase(),
            interaction_type: 'repost',
          });
        }

        // 2. Reply
        const replyTarget =
          t.inReplyToUsername ||
          t.inReplyToUser?.userName ||
          t.inReplyToUser?.username;
        if (replyTarget) {
          explicitInteractions.push({
            target_user: replyTarget.replace(/^@/, '').toLowerCase(),
            interaction_type: 'reply',
          });
        }

        // 3. Quote Tweet
        const quoteAuthor =
          t.quotedStatus?.author?.userName ||
          t.quotedStatus?.author?.username ||
          t.quoted_tweet?.author?.userName ||
          t.quoted_tweet?.author?.username ||
          t.quote?.author?.userName ||
          t.quote?.author?.username;
        if (quoteAuthor) {
          explicitInteractions.push({
            target_user: quoteAuthor.replace(/^@/, '').toLowerCase(),
            interaction_type: 'repost',
          });
        }

        return {
          project_id: projectId,
          platform: 'x',
          author_username: username,
          author_name: t.author?.name || username,
          author_followers: followers,
          author_following: following,
          content,
          url: String(t.url || t.twitterUrl),
          reach,
          engagement_count: Math.max(1, engagement),
          published_at: parseRelativeIndonesianOrEnglishDate(t.createdAt),
          explicit_interactions: explicitInteractions,
        };
      });

    return { items, usedApify: true };
  } catch (err) {
    return {
      items: [],
      usedApify: true,
      error: err instanceof Error ? err.message : 'Gagal menghubungi Apify API',
    };
  }
}

export async function crawlTargetAccount(
  account: TargetAccount,
  projectId: string,
  perAccountLimit = 15
): Promise<{ items: RawIngestItem[]; source: 'apify' | 'serper' | 'none'; error?: string }> {
  const cleanUser = account.username.replace(/[@\s]+/g, '').toLowerCase();
  if (!cleanUser) return { items: [], source: 'none' };

  if (account.platform === 'x') {
    const query = `from:${cleanUser} OR @${cleanUser}`;
    const res = await crawlTwitterViaApify([query], projectId, perAccountLimit);
    if (res.usedApify && res.items.length > 0) {
      return { items: res.items, source: 'apify' };
    }
    // Fallback to Serper if Apify fails, is unconfigured, or returns noResults
    const serperKey = process.env.SERPER_API_KEY;
    if (serperKey && !serperKey.includes('your-serper')) {
      const serperRes = await crawlSocialAccountViaSerper(cleanUser, 'x', projectId, perAccountLimit);
      return { items: serperRes.items, source: 'serper', error: res.error || serperRes.error };
    }
    return { items: [], source: 'none', error: res.error };
  }

  // Instagram or TikTok: use optional dedicated Apify actor if configured, else Serper web search
  const apifyToken = process.env.APIFY_API_TOKEN;
  const igActor = process.env.APIFY_INSTAGRAM_ACTOR_ID;
  const ttActor = process.env.APIFY_TIKTOK_ACTOR_ID;
  const dedicatedActor = account.platform === 'instagram' ? igActor : ttActor;

  if (apifyToken && !apifyToken.includes('your-apify') && dedicatedActor) {
    try {
      const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(
        dedicatedActor
      )}/run-sync-get-dataset-items?token=${encodeURIComponent(apifyToken)}&maxItems=${perAccountLimit}`;
      const body =
        account.platform === 'instagram'
          ? { usernames: [cleanUser], resultsLimit: perAccountLimit }
          : { profiles: [cleanUser], resultsPerPage: perAccountLimit };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
      });
      if (res.ok) {
        const rows = (await res.json()) as Array<Record<string, unknown>>;
        const items: RawIngestItem[] = rows
          .filter((r) => r.caption || r.text || r.desc)
          .map((r, idx) => ({
            project_id: projectId,
            platform: account.platform,
            author_username: String(r.ownerUsername || r.authorMeta || cleanUser).replace(/^@/, ''),
            author_name: account.label || cleanUser,
            author_followers: Number(r.followersCount || 2500),
            content: String(r.caption || r.text || r.desc || ''),
            url: String(
              r.url ||
                r.webVideoUrl ||
                (account.platform === 'instagram'
                  ? `https://instagram.com/${cleanUser}/p/${idx}`
                  : `https://tiktok.com/@${cleanUser}/video/${idx}`)
            ),
            reach: Number(r.videoPlayCount || r.playCount || 1800),
            engagement_count: Number(r.likesCount || r.diggCount || 55),
            published_at: parseRelativeIndonesianOrEnglishDate(
              r.timestamp ? String(r.timestamp) : undefined
            ),
            explicit_interactions: [
              { target_user: cleanUser, interaction_type: 'mention' },
            ],
          }));
        return { items, source: 'apify' };
      }
    } catch {
      // Fall through to Serper search
    }
  }

  return crawlSocialAccountViaSerper(cleanUser, account.platform, projectId, perAccountLimit);
}

async function crawlSocialAccountViaSerper(
  username: string,
  platform: 'x' | 'instagram' | 'tiktok',
  projectId: string,
  limit = 10
): Promise<{ items: RawIngestItem[]; source: 'serper' | 'none'; error?: string }> {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey || apiKey.includes('your-serper')) {
    return { items: [], source: 'none' };
  }

  const query =
    platform === 'instagram'
      ? `site:instagram.com/${username} OR "@${username}" site:instagram.com`
      : platform === 'tiktok'
        ? `site:tiktok.com/@${username} OR "@${username}" site:tiktok.com`
        : `site:x.com/${username} OR "@${username}" (site:x.com OR site:twitter.com)`;

  try {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: query, gl: 'id', hl: 'id', num: limit }),
      cache: 'no-store',
    });
    if (!res.ok) {
      return { items: [], source: 'serper', error: `Serper HTTP ${res.status}` };
    }
    const data = await res.json();
    const organic: Array<{
      title?: string;
      link?: string;
      snippet?: string;
      displayedLink?: string;
      date?: string;
    }> = data.organic || [];

    const items: RawIngestItem[] = organic
      .filter((entry) => entry.link && (entry.snippet || entry.title))
      .map((entry, idx) => {
        const link = entry.link!;
        const title = entry.title || '';
        const snippet = entry.snippet || '';
        const detected = detectPlatformAndUsernameFromSerper(
          link,
          entry.displayedLink || '',
          `${title} ${snippet}`,
          idx
        );
        const author = detected.username.startsWith(`${platform}_netizen`)
          ? username
          : detected.username;
        const combinedContent =
          snippet && title && !snippet.startsWith(title.slice(0, 20))
            ? `${title} — ${snippet}`
            : snippet || title;

        return {
          project_id: projectId,
          platform,
          author_username: author,
          author_name: author === username ? username : detected.username,
          author_followers: 2400 + idx * 300,
          content: combinedContent,
          url: link,
          reach: 3200 + idx * 450,
          engagement_count: 65 + idx * 14,
          published_at: parseRelativeIndonesianOrEnglishDate(entry.date),
          explicit_interactions:
            author !== username
              ? [{ target_user: username, interaction_type: 'mention' }]
              : [],
        };
      });

    return { items, source: 'serper' };
  } catch (err) {
    return {
      items: [],
      source: 'serper',
      error: err instanceof Error ? err.message : 'Serper target account error',
    };
  }
}

export async function crawlYoutubeWithOAuth(
  account: ConnectedAccount,
  keywords: string[],
  projectId: string
): Promise<{ items: RawIngestItem[]; tokenExpired: boolean; error?: string }> {
  const token = account.access_token;
  if (!token) return { items: [], tokenExpired: true, error: 'Missing YouTube OAuth token' };

  const items: RawIngestItem[] = [];
  const headers = { Authorization: `Bearer ${token}` };

  try {
    // 1. Fetch user's channel ID & recent channel commentThreads
    const chRes = await fetch(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
      { headers, cache: 'no-store' }
    );
    if (chRes.status === 401) {
      return { items: [], tokenExpired: true, error: 'YouTube OAuth token expired (401)' };
    }

    if (chRes.ok) {
      const chJson = (await chRes.json()) as {
        items?: Array<{ id?: string; snippet?: { title?: string } }>;
      };
      const channelId = chJson.items?.[0]?.id;
      if (channelId) {
        const ctRes = await fetch(
          `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&allThreadsRelatedToChannelId=${encodeURIComponent(
            channelId
          )}&maxResults=25&order=time`,
          { headers, cache: 'no-store' }
        );
        if (ctRes.ok) {
          const ctJson = (await ctRes.json()) as {
            items?: Array<{
              id?: string;
              snippet?: {
                videoId?: string;
                topLevelComment?: {
                  id?: string;
                  snippet?: {
                    authorDisplayName?: string;
                    authorChannelUrl?: string;
                    textDisplay?: string;
                    textOriginal?: string;
                    likeCount?: number;
                    publishedAt?: string;
                  };
                };
              };
            }>;
          };

          for (const thread of ctJson.items || []) {
            const c = thread.snippet?.topLevelComment?.snippet;
            const text = (c?.textOriginal || c?.textDisplay || '').trim();
            if (!text) continue;
            const authorName = c?.authorDisplayName || 'youtube_user';
            const authorHandle = slugifyUsername(authorName, 'yt_commenter');
            const videoId = thread.snippet?.videoId || '';
            const commentId = thread.snippet?.topLevelComment?.id || thread.id || '';

            items.push({
              project_id: projectId,
              platform: 'youtube',
              author_username: authorHandle,
              author_name: authorName,
              author_followers: 500,
              content: text,
              url: videoId
                ? `https://www.youtube.com/watch?v=${videoId}&lc=${commentId}`
                : `https://www.youtube.com/channel/${channelId}#${commentId}`,
              reach: 1200,
              engagement_count: Math.max(1, Number(c?.likeCount) || 1),
              published_at: parseRelativeIndonesianOrEnglishDate(c?.publishedAt),
              explicit_interactions: [
                { target_user: account.username, interaction_type: 'reply' },
              ],
            });
          }
        }
      }
    }

    // 2. Search YouTube videos matching project keyword using official OAuth token
    if (keywords[0]) {
      const q = normalizeSearchKeyword(keywords[0]);
      const searchRes = await fetch(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(
          q
        )}&type=video&regionCode=ID&maxResults=10`,
        { headers, cache: 'no-store' }
      );
      if (searchRes.status === 401) {
        return { items, tokenExpired: true, error: 'YouTube OAuth token expired (401)' };
      }
      if (searchRes.ok) {
        const sJson = (await searchRes.json()) as {
          items?: Array<{
            id?: { videoId?: string };
            snippet?: {
              title?: string;
              description?: string;
              channelTitle?: string;
              publishedAt?: string;
            };
          }>;
        };
        for (const vid of sJson.items || []) {
          const videoId = vid.id?.videoId;
          const title = vid.snippet?.title;
          if (!videoId || !title) continue;
          const channelTitle = vid.snippet?.channelTitle || 'youtube_creator';
          items.push({
            project_id: projectId,
            platform: 'youtube',
            author_username: slugifyUsername(channelTitle, 'yt_creator'),
            author_name: channelTitle,
            author_followers: 15000,
            content: `${title}${vid.snippet?.description ? ` — ${vid.snippet.description}` : ''}`,
            url: `https://www.youtube.com/watch?v=${videoId}`,
            reach: 8500,
            engagement_count: 120,
            published_at: parseRelativeIndonesianOrEnglishDate(vid.snippet?.publishedAt),
          });
        }
      }
    }

    return { items, tokenExpired: false };
  } catch (err) {
    return {
      items,
      tokenExpired: false,
      error: err instanceof Error ? err.message : 'YouTube OAuth sync gagal',
    };
  }
}

export async function crawlXOfficialWithOAuth(
  account: ConnectedAccount,
  projectId: string,
  fallbackMaxTweets = 20
): Promise<{
  items: RawIngestItem[];
  tokenExpired: boolean;
  usedFallbackApify: boolean;
  error?: string;
}> {
  const token = account.access_token;
  if (!token) {
    return { items: [], tokenExpired: true, usedFallbackApify: false, error: 'Missing X OAuth token' };
  }

  try {
    const endpoint = `https://api.twitter.com/2/users/${encodeURIComponent(
      account.provider_account_id
    )}/mentions?max_results=25&tweet.fields=created_at,public_metrics,referenced_tweets,author_id&expansions=author_id&user.fields=username,name,public_metrics`;

    const res = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });

    if (res.status === 401) {
      return {
        items: [],
        tokenExpired: true,
        usedFallbackApify: false,
        error: 'X OAuth token expired (401)',
      };
    }

    if (res.ok) {
      const json = (await res.json()) as {
        data?: Array<{
          id: string;
          text: string;
          author_id?: string;
          created_at?: string;
          public_metrics?: {
            like_count?: number;
            retweet_count?: number;
            reply_count?: number;
            impression_count?: number;
          };
          referenced_tweets?: Array<{ type: string; id: string }>;
        }>;
        includes?: {
          users?: Array<{
            id: string;
            username: string;
            name?: string;
            public_metrics?: { followers_count?: number; following_count?: number };
          }>;
        };
      };

      const userById = new Map((json.includes?.users || []).map((u) => [u.id, u]));
      const items: RawIngestItem[] = (json.data || []).map((t) => {
        const author = t.author_id ? userById.get(t.author_id) : undefined;
        const username = author?.username || 'x_user';
        const followers = Number(author?.public_metrics?.followers_count) || 250;
        const following =
          author?.public_metrics?.following_count !== undefined
            ? Number(author.public_metrics.following_count)
            : undefined;
        const metrics = t.public_metrics || {};
        const engagement =
          (metrics.like_count || 0) + (metrics.retweet_count || 0) + (metrics.reply_count || 0);
        const reach = Math.max(100, Number(metrics.impression_count) || followers);

        const isReply = t.referenced_tweets?.some((r) => r.type === 'replied_to');
        const isRetweet = t.referenced_tweets?.some((r) => r.type === 'retweeted' || r.type === 'quoted');

        return {
          project_id: projectId,
          platform: 'x',
          author_username: username,
          author_name: author?.name || username,
          author_followers: followers,
          author_following: following,
          content: t.text,
          url: `https://x.com/${username}/status/${t.id}`,
          reach,
          engagement_count: Math.max(1, engagement),
          published_at: parseRelativeIndonesianOrEnglishDate(t.created_at),
          explicit_interactions: [
            {
              target_user: account.username,
              interaction_type: isRetweet ? 'repost' : isReply ? 'reply' : 'mention',
            },
          ],
        };
      });

      return { items, tokenExpired: false, usedFallbackApify: false };
    }

    // Fallback automatically to Apify Actor if X API v2 returns 402/403/429 rate/tier limit
    const apifyRes = await crawlTwitterViaApify(
      [`from:${account.username} OR @${account.username}`],
      projectId,
      fallbackMaxTweets
    );
    return {
      items: apifyRes.items,
      tokenExpired: false,
      usedFallbackApify: true,
      error: `X API v2 HTTP ${res.status}; fallback ke Apify`,
    };
  } catch (err) {
    const apifyRes = await crawlTwitterViaApify(
      [`from:${account.username} OR @${account.username}`],
      projectId,
      fallbackMaxTweets
    );
    return {
      items: apifyRes.items,
      tokenExpired: false,
      usedFallbackApify: true,
      error: err instanceof Error ? err.message : 'X API v2 error; fallback ke Apify',
    };
  }
}
