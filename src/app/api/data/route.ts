import { NextResponse } from 'next/server';
import { readAllData, sanitizeConnectedAccount } from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const snapshot = await readAllData();
  return NextResponse.json({
    ...snapshot,
    connectedAccounts: snapshot.connectedAccounts.map(sanitizeConnectedAccount),
  });
}
