import { NextResponse } from 'next/server';
import { runIngestPipeline, type RawIngestItem } from '@/lib/ingest-pipeline';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const payload = await req.json();
    const rawItems: RawIngestItem[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.items)
        ? payload.items
        : [];

    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: 'Payload harus berupa JSON array atau { items: [...] } yang tidak kosong' },
        { status: 400 }
      );
    }

    const explicitProjectId = !Array.isArray(payload) ? payload?.project_id : undefined;
    const result = await runIngestPipeline(rawItems, explicitProjectId);

    if (result.mentionsInserted === 0) {
      return NextResponse.json(
        { error: 'Tidak ada item dengan kolom content/text valid' },
        { status: 400 }
      );
    }

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memproses ingest payload' },
      { status: 500 }
    );
  }
}
