import { NextResponse } from 'next/server';
import {
  deleteConnectedAccount,
  readAllData,
  sanitizeConnectedAccount,
} from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get('project_id');
  const snapshot = await readAllData();

  const filtered =
    projectId && projectId !== 'all'
      ? snapshot.connectedAccounts.filter((a) => a.project_id === projectId)
      : snapshot.connectedAccounts;

  return NextResponse.json({
    connectedAccounts: filtered.map(sanitizeConnectedAccount),
    mode: snapshot.mode,
  });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Parameter id wajib diisi' }, { status: 400 });
  }
  await deleteConnectedAccount(id);
  return NextResponse.json({ ok: true });
}
