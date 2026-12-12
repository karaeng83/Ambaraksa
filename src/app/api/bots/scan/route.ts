import { NextResponse } from 'next/server';
import { detectCoordinatedBehavior } from '@/lib/bot-detector';
import { readAllData, updateBotFlags } from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const projectId = body?.project_id as string | undefined;

  const snapshot = await readAllData();
  const targetMentions =
    projectId && projectId !== 'all'
      ? snapshot.mentions.filter((m) => m.project_id === projectId)
      : snapshot.mentions;

  const coord = detectCoordinatedBehavior(targetMentions);
  const ids = Array.from(coord.flaggedMentionIds);
  const { updated } = await updateBotFlags(ids);

  return NextResponse.json({
    ok: true,
    scannedMentions: targetMentions.length,
    flaggedMentions: ids.length,
    newlyFlagged: updated,
    flaggedAccounts: Array.from(coord.flaggedUsernames),
  });
}
