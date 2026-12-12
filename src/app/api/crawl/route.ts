import { NextResponse } from 'next/server';
import {
  crawlGoogleNewsRss,
  crawlSocialViaSerper,
  crawlTargetAccount,
  crawlTwitterViaApify,
  crawlXOfficialWithOAuth,
  crawlYoutubeWithOAuth,
} from '@/lib/crawler';
import {
  markTargetAccountsCrawled,
  readAllData,
  readConnectedAccountsWithTokens,
  updateConnectedAccountStatus,
} from '@/lib/data-store';
import { runIngestPipeline, type RawIngestItem } from '@/lib/ingest-pipeline';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const projectId = body?.project_id as string | undefined;
    const rawMaxTweets = Number(body?.maxTweets);
    const maxTweets = Number.isFinite(rawMaxTweets)
      ? Math.min(2000, Math.max(1, Math.round(rawMaxTweets)))
      : 500;

    const snapshot = await readAllData();
    const project =
      (projectId && projectId !== 'all'
        ? snapshot.projects.find((p) => p.id === projectId)
        : snapshot.projects[0]) || snapshot.projects[0];

    if (!project) {
      return NextResponse.json(
        { error: 'Proyek tidak ditemukan. Buat proyek atau muat sample data terlebih dahulu.' },
        { status: 404 }
      );
    }

    const keywords =
      project.keywords.length > 0 ? project.keywords.slice(0, 3) : [project.name];

    const activeTargetAccounts = snapshot.targetAccounts.filter(
      (a) => a.project_id === project.id && a.is_active
    );

    const connectedAccounts = (await readConnectedAccountsWithTokens(project.id)).filter(
      (a) => a.status === 'connected' && Boolean(a.access_token)
    );

    const existingUrls = new Set(
      snapshot.mentions
        .filter((m) => m.project_id === project.id)
        .map((m) => m.url.trim().toLowerCase())
    );

    const crawledNews: RawIngestItem[] = [];
    const crawledSocial: RawIngestItem[] = [];
    const crawledAccountsItems: RawIngestItem[] = [];
    const crawledOfficialYoutube: RawIngestItem[] = [];
    const crawledOfficialX: RawIngestItem[] = [];
    let usedSerper = false;
    let serperError: string | undefined;

    const perAccountLimit = Math.min(
      30,
      Math.max(10, Math.floor(maxTweets / Math.max(2, activeTargetAccounts.length + 1)))
    );

    const youtubeAccounts = connectedAccounts.filter((a) => a.platform === 'youtube');
    const xAccounts = connectedAccounts.filter((a) => a.platform === 'x');

    const [, apifyRes, accountResults, ytResults, xOfficialResults] = await Promise.all([
      Promise.all(
        keywords.map(async (kw) => {
          const [newsItems, socialRes] = await Promise.all([
            crawlGoogleNewsRss(kw, project.id, 8),
            crawlSocialViaSerper(kw, project.id, 8),
          ]);
          crawledNews.push(...newsItems);
          crawledSocial.push(...socialRes.items);
          if (socialRes.usedSerper) usedSerper = true;
          if (socialRes.error) serperError = socialRes.error;
        })
      ),
      crawlTwitterViaApify(keywords, project.id, maxTweets),
      Promise.all(
        activeTargetAccounts.map((acc) => crawlTargetAccount(acc, project.id, perAccountLimit))
      ),
      Promise.all(
        youtubeAccounts.map(async (acc) => ({
          acc,
          res: await crawlYoutubeWithOAuth(acc, keywords, project.id),
        }))
      ),
      Promise.all(
        xAccounts.map(async (acc) => ({
          acc,
          res: await crawlXOfficialWithOAuth(acc, project.id, Math.min(25, maxTweets)),
        }))
      ),
    ]);

    for (const ar of accountResults) {
      crawledAccountsItems.push(...ar.items);
    }

    for (const { acc, res } of ytResults) {
      crawledOfficialYoutube.push(...res.items);
      if (res.tokenExpired) {
        await updateConnectedAccountStatus(acc.id, 'expired');
      }
    }

    for (const { acc, res } of xOfficialResults) {
      crawledOfficialX.push(...res.items);
      if (res.tokenExpired) {
        await updateConnectedAccountStatus(acc.id, 'expired');
      }
    }

    const crawledApify = apifyRes.items;
    const allCrawled = [
      ...crawledNews,
      ...crawledSocial,
      ...crawledApify,
      ...crawledAccountsItems,
      ...crawledOfficialYoutube,
      ...crawledOfficialX,
    ];
    const seenBatchUrls = new Set<string>();
    const uniqueNewItems: RawIngestItem[] = [];
    let duplicatesSkipped = 0;

    for (const item of allCrawled) {
      const normalizedUrl = (item.url || '').trim().toLowerCase();
      if (!normalizedUrl || existingUrls.has(normalizedUrl) || seenBatchUrls.has(normalizedUrl)) {
        duplicatesSkipped++;
        continue;
      }
      seenBatchUrls.add(normalizedUrl);
      uniqueNewItems.push(item);
    }

    const ingestResult = await runIngestPipeline(uniqueNewItems, project.id);

    if (activeTargetAccounts.length > 0) {
      await markTargetAccountsCrawled(activeTargetAccounts.map((a) => a.id));
    }

    return NextResponse.json({
      ...ingestResult,
      projectId: project.id,
      projectName: project.name,
      maxTweetsRequested: maxTweets,
      keywordsQueried: keywords,
      targetAccountsCrawled: activeTargetAccounts.length,
      connectedAccountsSynced: connectedAccounts.length,
      crawledTotal: allCrawled.length,
      duplicatesSkipped,
      sourcesBreakdown: {
        googleNewsRss: crawledNews.length,
        serperSocial: crawledSocial.length,
        apifyTwitter: crawledApify.length,
        targetAccountsItems: crawledAccountsItems.length,
        officialYoutube: crawledOfficialYoutube.length,
        officialX: crawledOfficialX.length,
        usedSerper,
        usedApify: apifyRes.usedApify,
        serperError,
        apifyError: apifyRes.error,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menjalankan live crawler' },
      { status: 500 }
    );
  }
}
