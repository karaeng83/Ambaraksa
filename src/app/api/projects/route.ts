import { NextResponse } from 'next/server';
import { createProject, deleteProject, updateProject } from '@/lib/data-store';

export async function POST(req: Request) {
  const body = await req.json();
  if (!body?.name || typeof body.name !== 'string') {
    return NextResponse.json({ error: 'Nama proyek wajib diisi' }, { status: 400 });
  }
  const keywords = Array.isArray(body.keywords) ? body.keywords : [];
  const negative_keywords = Array.isArray(body.negative_keywords) ? body.negative_keywords : [];
  const res = await createProject({ name: body.name, keywords, negative_keywords });

  return NextResponse.json(res, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = await req.json();
  if (!body?.id || !body?.name) {
    return NextResponse.json({ error: 'ID dan nama proyek wajib diisi' }, { status: 400 });
  }
  const res = await updateProject(body.id, {
    name: body.name,
    keywords: Array.isArray(body.keywords) ? body.keywords : [],
    negative_keywords: Array.isArray(body.negative_keywords) ? body.negative_keywords : [],
  });
  if (!res.project) {
    return NextResponse.json({ error: 'Proyek tidak ditemukan' }, { status: 404 });
  }
  return NextResponse.json(res);
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Parameter id wajib diisi' }, { status: 400 });
  }
  await deleteProject(id);
  return NextResponse.json({ ok: true });
}
