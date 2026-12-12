-- ============================================================================
-- Ambaraksa Social Media Monitoring & Intelligence Platform
-- Supabase PostgreSQL Schema Migration (supabase/schema.sql)
-- ============================================================================

-- Enable UUID generation extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enum definitions
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'platform_type') THEN
    CREATE TYPE platform_type AS ENUM ('x', 'instagram', 'tiktok', 'youtube', 'news', 'facebook');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'channel_type') THEN
    CREATE TYPE channel_type AS ENUM ('media_online', 'media_sosial');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'benchmark_category') THEN
    CREATE TYPE benchmark_category AS ENUM ('leader', 'region');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'sentiment_type') THEN
    CREATE TYPE sentiment_type AS ENUM ('positive', 'neutral', 'negative');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'interaction_type') THEN
    CREATE TYPE interaction_type AS ENUM ('reply', 'repost', 'mention');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'target_account_platform') THEN
    CREATE TYPE target_account_platform AS ENUM ('x', 'instagram', 'tiktok');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'connected_account_platform') THEN
    CREATE TYPE connected_account_platform AS ENUM ('x', 'instagram', 'youtube', 'tiktok');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'connected_account_status') THEN
    CREATE TYPE connected_account_status AS ENUM ('connected', 'expired');
  END IF;
END
$$;

-- Ensure 'facebook' exists if platform_type was already created earlier
ALTER TYPE platform_type ADD VALUE IF NOT EXISTS 'facebook';

-- ============================================================================
-- 1. Projects Table
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  keywords TEXT[] NOT NULL DEFAULT '{}',
  negative_keywords TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. Mentions Table
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.mentions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  platform platform_type NOT NULL,
  author_username TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_followers INTEGER NOT NULL DEFAULT 0 CHECK (author_followers >= 0),
  content TEXT NOT NULL,
  url TEXT NOT NULL,
  sentiment sentiment_type NOT NULL,
  sentiment_score DOUBLE PRECISION NOT NULL CHECK (sentiment_score >= -1.0 AND sentiment_score <= 1.0),
  emotion TEXT NOT NULL DEFAULT 'neutral',
  reach INTEGER NOT NULL DEFAULT 0 CHECK (reach >= 0),
  engagement_count INTEGER NOT NULL DEFAULT 0 CHECK (engagement_count >= 0),
  is_bot_suspected BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  channel_type channel_type NOT NULL DEFAULT 'media_sosial',
  topic_cluster TEXT,
  entity_opd TEXT,
  entity_official TEXT,
  region_kabupaten TEXT,
  is_crisis_potential BOOLEAN NOT NULL DEFAULT FALSE,
  crisis_analysis TEXT
);

-- Idempotent column upgrades for existing mentions tables
ALTER TABLE public.mentions ADD COLUMN IF NOT EXISTS channel_type channel_type NOT NULL DEFAULT 'media_sosial';
ALTER TABLE public.mentions ADD COLUMN IF NOT EXISTS topic_cluster TEXT;
ALTER TABLE public.mentions ADD COLUMN IF NOT EXISTS entity_opd TEXT;
ALTER TABLE public.mentions ADD COLUMN IF NOT EXISTS entity_official TEXT;
ALTER TABLE public.mentions ADD COLUMN IF NOT EXISTS region_kabupaten TEXT;
ALTER TABLE public.mentions ADD COLUMN IF NOT EXISTS is_crisis_potential BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.mentions ADD COLUMN IF NOT EXISTS crisis_analysis TEXT;

-- ============================================================================
-- 3. Interactions Table (Social Network Analysis / SNA Edges)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  source_user TEXT NOT NULL,
  target_user TEXT NOT NULL,
  interaction_type interaction_type NOT NULL,
  weight INTEGER NOT NULL DEFAULT 1 CHECK (weight >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 4. Target Accounts Table (Monitored Public Accounts)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.target_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  platform target_account_platform NOT NULL,
  username TEXT NOT NULL,
  label TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_crawled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 5. Connected Accounts Table (OAuth Official Accounts)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.connected_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  platform connected_account_platform NOT NULL,
  provider_account_id TEXT NOT NULL,
  username TEXT NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  status connected_account_status NOT NULL DEFAULT 'connected',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_connected_accounts_project_platform_provider
    UNIQUE (project_id, platform, provider_account_id)
);

-- ============================================================================
-- 6. National Benchmarks Table (38 Leaders & 38 Provinces Comparison)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.national_benchmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  category benchmark_category NOT NULL,
  entity_name TEXT NOT NULL,
  online_count INTEGER NOT NULL DEFAULT 0 CHECK (online_count >= 0),
  social_count INTEGER NOT NULL DEFAULT 0 CHECK (social_count >= 0),
  is_highlighted BOOLEAN NOT NULL DEFAULT FALSE,
  period_label TEXT NOT NULL DEFAULT 'Desember 2026',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Indexes for Dashboard Queries & Analytics
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_mentions_project_published
  ON public.mentions (project_id, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_mentions_project_platform
  ON public.mentions (project_id, platform);

CREATE INDEX IF NOT EXISTS idx_mentions_project_sentiment
  ON public.mentions (project_id, sentiment);

CREATE INDEX IF NOT EXISTS idx_mentions_project_bot
  ON public.mentions (project_id, is_bot_suspected);

CREATE INDEX IF NOT EXISTS idx_mentions_author
  ON public.mentions (project_id, author_username);

CREATE INDEX IF NOT EXISTS idx_interactions_project_created
  ON public.interactions (project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_interactions_users
  ON public.interactions (project_id, source_user, target_user);

CREATE INDEX IF NOT EXISTS idx_target_accounts_project_active
  ON public.target_accounts (project_id, is_active);

CREATE INDEX IF NOT EXISTS idx_connected_accounts_project_platform
  ON public.connected_accounts (project_id, platform, status);

CREATE INDEX IF NOT EXISTS idx_mentions_project_channel
  ON public.mentions (project_id, channel_type);

CREATE INDEX IF NOT EXISTS idx_mentions_project_crisis
  ON public.mentions (project_id, is_crisis_potential);

CREATE INDEX IF NOT EXISTS idx_national_benchmarks_project_cat
  ON public.national_benchmarks (project_id, category);

-- ============================================================================
-- Row Level Security (RLS)
-- Note: For production multi-tenant apps, scope policies to auth.uid().
-- Below policies allow full read/write for anon/authenticated clients so
-- the dashboard & seed button work immediately in local/staging Supabase setups.
-- ============================================================================
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.target_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connected_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.national_benchmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read/write on projects" ON public.projects;
CREATE POLICY "Allow public read/write on projects"
  ON public.projects FOR ALL
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read/write on mentions" ON public.mentions;
CREATE POLICY "Allow public read/write on mentions"
  ON public.mentions FOR ALL
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read/write on interactions" ON public.interactions;
CREATE POLICY "Allow public read/write on interactions"
  ON public.interactions FOR ALL
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read/write on target_accounts" ON public.target_accounts;
CREATE POLICY "Allow public read/write on target_accounts"
  ON public.target_accounts FOR ALL
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read/write on connected_accounts" ON public.connected_accounts;
CREATE POLICY "Allow public read/write on connected_accounts"
  ON public.connected_accounts FOR ALL
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read/write on national_benchmarks" ON public.national_benchmarks;
CREATE POLICY "Allow public read/write on national_benchmarks"
  ON public.national_benchmarks FOR ALL
  USING (true)
  WITH CHECK (true);
