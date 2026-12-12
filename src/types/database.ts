export type PlatformType = 'x' | 'instagram' | 'tiktok' | 'youtube' | 'news' | 'facebook';
export type ChannelType = 'media_online' | 'media_sosial';
export type BenchmarkCategory = 'leader' | 'region';
export type TargetAccountPlatform = 'x' | 'instagram' | 'tiktok';
export type ConnectedAccountPlatform = 'x' | 'instagram' | 'youtube' | 'tiktok';
export type ConnectedAccountStatus = 'connected' | 'expired';
export type SentimentType = 'positive' | 'neutral' | 'negative';
export type InteractionType = 'reply' | 'repost' | 'mention';

export interface Project {
  id: string;
  name: string;
  keywords: string[];
  negative_keywords: string[];
  created_at: string;
}

export interface TargetAccount {
  id: string;
  project_id: string;
  platform: TargetAccountPlatform;
  username: string;
  label?: string | null;
  is_active: boolean;
  last_crawled_at?: string | null;
  created_at: string;
}

export interface ConnectedAccount {
  id: string;
  user_id: string;
  project_id: string;
  platform: ConnectedAccountPlatform;
  provider_account_id: string;
  username: string;
  display_name?: string | null;
  avatar_url?: string | null;
  access_token?: string;
  refresh_token?: string | null;
  token_expires_at?: string | null;
  status: ConnectedAccountStatus;
  created_at: string;
  has_token?: boolean;
}

export interface Mention {
  id: string;
  project_id: string;
  platform: PlatformType;
  author_username: string;
  author_name: string;
  author_followers: number;
  content: string;
  url: string;
  sentiment: SentimentType;
  sentiment_score: number;
  emotion: string;
  reach: number;
  engagement_count: number;
  is_bot_suspected: boolean;
  published_at: string;
  channel_type?: ChannelType;
  topic_cluster?: string | null;
  entity_opd?: string | null;
  entity_official?: string | null;
  region_kabupaten?: string | null;
  is_crisis_potential?: boolean;
  crisis_analysis?: string | null;
}

export interface NationalBenchmark {
  id: string;
  project_id: string;
  category: BenchmarkCategory;
  entity_name: string;
  online_count: number;
  social_count: number;
  is_highlighted: boolean;
  period_label: string;
  created_at: string;
}

export interface Interaction {
  id: string;
  project_id: string;
  source_user: string;
  target_user: string;
  interaction_type: InteractionType;
  weight: number;
  created_at: string;
}

export type DateRangePreset = '24h' | '7d' | '14d' | '30d' | 'all';

export interface GlobalFilters {
  projectId: string;
  dateRange: DateRangePreset;
  platform: PlatformType | 'all';
  sentiment: SentimentType | 'all';
  targetAccount: string; // 'all' or normalized username
  searchQuery: string;
}
