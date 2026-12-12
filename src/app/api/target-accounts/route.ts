import { NextResponse } from 'next/server';
import {
  createTargetAccount,
  deleteTargetAccount,
  readAllData,
  updateTargetAccount,
} from '@/lib/data-store';
import type { TargetAccountPlatform } from '@/types/database';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get('project_id');
  const snapshot = await readAllData();
  const list =
    projectId && projectId !== 'all'
      ? snapshot.targetAccounts.filter((a) => a.project_id === projectId)
      : snapshot.targetAccounts;
  return NextResponse.json({ targetAccounts: list, mode: snapshot.mode });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const rawUsername = String(body?.username || '')
    .replace(/[@\s]+/g, '')
    .toLowerCase();

  if (!body?.project_id || !rawUsername) {
    return NextResponse.json(
      { error: 'project_id dan username akun target wajib diisi' },
      { status: 400 }
    );
  }

  const platform: TargetAccountPlatform = ['x', 'instagram', 'tiktok'].includes(body.platform)
    ? body.platform
    : 'x';

  const res = await createTargetAccount({
    project_id: String(body.project_id),
    platform,
    username: rawUsername,
    label: body.label ? String(body.label) : undefined,
  });

  return NextResponse.json(res, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body?.id) {
    return NextResponse.json({ error: 'id akun target wajib diisi' }, { status: 400 });
  }
  const patch: { is_active?: boolean; label?: string | null } = {};
  if (typeof body.is_active === 'boolean') patch.is_active = body.is_active;
  if (body.label !== undefined) patch.label = body.label ? String(body.label) : null;

  const res = await updateTargetAccount(String(body.id), patch);
  if (!res.account) {
    return NextResponse.json({ error: 'Akun target tidak ditemukan' }, { status: 404 });
  }
  return NextResponse.json(res);
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Parameter id wajib diisi' }, { status: 400 });
  }
  await deleteTargetAccount(id);
  return NextResponse.json({ ok: true });
}
