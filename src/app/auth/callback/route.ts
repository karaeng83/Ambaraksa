import { NextResponse } from 'next/server';
import { readAllData, upsertConnectedAccount } from '@/lib/data-store';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import type { ConnectedAccountPlatform } from '@/types/database';

export const dynamic = 'force-dynamic';

function resolvePlatform(
  queryPlatform: string | null,
  provider?: string
): ConnectedAccountPlatform {
  if (
    queryPlatform === 'x' ||
    queryPlatform === 'instagram' ||
    queryPlatform === 'youtube' ||
    queryPlatform === 'tiktok'
  ) {
    return queryPlatform;
  }
  if (provider === 'twitter') return 'x';
  if (provider === 'google') return 'youtube';
  if (provider === 'facebook') return 'instagram';
  return 'x';
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const code = url.searchParams.get('code');
  const projectIdParam = url.searchParams.get('project_id');
  const platformParam = url.searchParams.get('platform');
  const oauthError = url.searchParams.get('error_description') || url.searchParams.get('error');

  if (oauthError) {
    return NextResponse.redirect(
      `${origin}/settings?connected=error&reason=${encodeURIComponent(oauthError)}`
    );
  }

  if (!code) {
    return NextResponse.redirect(
      `${origin}/settings?connected=error&reason=${encodeURIComponent('Kode otorisasi OAuth tidak ditemukan')}`
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(
      `${origin}/settings?connected=error&reason=${encodeURIComponent('Supabase SSR belum dikonfigurasi di .env.local')}`
    );
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session || !data.user) {
    const msg = error?.message || 'Gagal menukar kode OAuth menjadi sesi';
    return NextResponse.redirect(
      `${origin}/settings?connected=error&reason=${encodeURIComponent(msg)}`
    );
  }

  const session = data.session;
  const user = data.user;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const providerName =
    (user.app_metadata?.provider as string | undefined) ||
    user.identities?.[user.identities.length - 1]?.provider;

  const platform = resolvePlatform(platformParam, providerName);

  const matchingIdentity =
    user.identities?.find((idObj) => {
      if (platform === 'x') return idObj.provider === 'twitter';
      if (platform === 'youtube') return idObj.provider === 'google';
      if (platform === 'instagram') return idObj.provider === 'facebook';
      return false;
    }) || user.identities?.[user.identities.length - 1];

  const identityData = (matchingIdentity?.identity_data || {}) as Record<string, unknown>;

  const providerAccountId = String(
    matchingIdentity?.id ||
      identityData.provider_id ||
      identityData.sub ||
      meta.provider_id ||
      meta.sub ||
      user.id
  );

  const rawUsername = String(
    identityData.user_name ||
      identityData.preferred_username ||
      meta.user_name ||
      meta.preferred_username ||
      meta.username ||
      identityData.name ||
      meta.name ||
      user.email?.split('@')[0] ||
      `official_${platform}`
  )
    .replace(/^@/, '')
    .replace(/\s+/g, '_')
    .toLowerCase();

  const displayName = String(
    identityData.full_name ||
      meta.full_name ||
      identityData.name ||
      meta.name ||
      rawUsername
  );

  const avatarUrl =
    (identityData.avatar_url as string | undefined) ||
    (meta.avatar_url as string | undefined) ||
    (identityData.picture as string | undefined) ||
    (meta.picture as string | undefined) ||
    null;

  const accessToken = session.provider_token || session.access_token;
  const refreshToken = session.provider_refresh_token || null;
  const tokenExpiresAt = session.expires_at
    ? new Date(session.expires_at * 1000).toISOString()
    : new Date(Date.now() + 3600 * 1000).toISOString();

  let targetProjectId = projectIdParam;
  if (!targetProjectId || targetProjectId === 'all') {
    const snapshot = await readAllData();
    targetProjectId = snapshot.projects[0]?.id || '';
  }

  if (!targetProjectId) {
    return NextResponse.redirect(
      `${origin}/settings?connected=error&reason=${encodeURIComponent('Tidak ada proyek aktif untuk menautkan akun')}`
    );
  }

  await upsertConnectedAccount({
    user_id: user.id,
    project_id: targetProjectId,
    platform,
    provider_account_id: providerAccountId,
    username: rawUsername,
    display_name: displayName,
    avatar_url: avatarUrl,
    access_token: accessToken,
    refresh_token: refreshToken,
    token_expires_at: tokenExpiresAt,
    status: 'connected',
  });

  return NextResponse.redirect(
    `${origin}/settings?connected=success&platform=${encodeURIComponent(platform)}`
  );
}
