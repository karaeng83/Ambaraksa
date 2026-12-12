import { NextResponse } from 'next/server';
import { seedSampleData } from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function POST() {
  const snapshot = await seedSampleData();
  return NextResponse.json({
    ok: true,
    seededMentions: snapshot.mentions.length,
    seededInteractions: snapshot.interactions.length,
    ...snapshot,
  });
}
