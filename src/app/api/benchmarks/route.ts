import { NextResponse } from 'next/server';
import {
  deleteNationalBenchmark,
  readAllData,
  setHighlightedBenchmark,
  upsertNationalBenchmark,
} from '@/lib/data-store';
import { buildCompleteNationalBenchmarks } from '@/lib/indonesia-benchmarks-master';
import type { BenchmarkCategory } from '@/types/database';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get('project_id');
  const snapshot = await readAllData();
  const rawList =
    projectId && projectId !== 'all'
      ? snapshot.nationalBenchmarks.filter((b) => b.project_id === projectId)
      : snapshot.nationalBenchmarks;
  const list = buildCompleteNationalBenchmarks(
    projectId || snapshot.projects[0]?.id || 'default',
    rawList
  );
  return NextResponse.json({ benchmarks: list, mode: snapshot.mode });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body?.project_id || !body?.entity_name) {
    return NextResponse.json(
      { error: 'project_id dan entity_name wajib diisi' },
      { status: 400 }
    );
  }
  const category: BenchmarkCategory = body.category === 'leader' ? 'leader' : 'region';
  const res = await upsertNationalBenchmark({
    project_id: String(body.project_id),
    category,
    entity_name: String(body.entity_name),
    online_count: Number(body.online_count) || 0,
    social_count: Number(body.social_count) || 0,
    is_highlighted: Boolean(body.is_highlighted),
    period_label: body.period_label ? String(body.period_label) : undefined,
  });
  return NextResponse.json(res, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body?.project_id || !body?.category || !body?.id) {
    return NextResponse.json(
      { error: 'project_id, category, dan id wajib diisi' },
      { status: 400 }
    );
  }
  const category: BenchmarkCategory = body.category === 'leader' ? 'leader' : 'region';
  await setHighlightedBenchmark(String(body.project_id), category, String(body.id));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Parameter id wajib diisi' }, { status: 400 });
  }
  await deleteNationalBenchmark(id);
  return NextResponse.json({ ok: true });
}
