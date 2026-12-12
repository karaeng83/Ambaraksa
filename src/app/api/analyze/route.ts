import { NextResponse } from 'next/server';
import { evaluateUsernameBotRisk } from '@/lib/bot-detector';
import { analyzeVaderId } from '@/lib/vader-id';

export async function POST(req: Request) {
  const body = await req.json();
  const text = String(body?.text || '').trim();
  const username = String(body?.username || '').trim();

  if (!text) {
    return NextResponse.json({ error: 'Teks untuk dianalisis wajib diisi' }, { status: 400 });
  }

  const vader = analyzeVaderId(text);
  const botRisk = username ? evaluateUsernameBotRisk(username) : { score: 0, signals: [] };

  return NextResponse.json({
    vader,
    botRisk,
  });
}
