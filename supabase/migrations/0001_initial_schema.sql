-- ============================================================================
-- Trend Radar (daily-blendd-trend-radar) — Initial PostgreSQL Schema
-- Keeps raw marketplace facts strictly separate from calculated intelligence.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Helper function for updated_at columns
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. users (operator profiles linked to Supabase auth.users)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text,
  role text not null default 'operator' check (role in ('operator', 'admin')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 2. channels (Tara Trends & Daily Blendd)
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug in ('tara_trends', 'daily_blendd')),
  name text not null,
  description text not null,
  focus_categories text[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 3. marketplaces (Flipkart, Meesho, Myntra)
create table if not exists public.marketplaces (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug in ('flipkart', 'meesho', 'myntra')),
  name text not null,
  base_url text not null,
  integration_mode text not null check (integration_mode in ('official_api', 'csv_manual', 'hybrid')),
  supports_api boolean not null default false,
  supports_csv boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 4. marketplace_connections (health, freshness, reliability, missing reqs)
create table if not exists public.marketplace_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  marketplace_id uuid not null references public.marketplaces(id) on delete cascade,
  status text not null default 'unconfigured' check (status in ('connected', 'csv_only', 'degraded', 'unconfigured', 'error')),
  auth_mode text not null default 'csv_manual' check (auth_mode in ('api_key', 'csv_manual', 'affiliate_tag')),
  last_successful_sync_at timestamptz,
  last_attempted_sync_at timestamptz,
  freshness_sla_hours integer not null default 6,
  reliability_score numeric(5,2) not null default 0.00 check (reliability_score >= 0 and reliability_score <= 100),
  consecutive_failures integer not null default 0,
  missing_requirements text[] not null default '{}',
  last_error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, marketplace_id)
);

-- 5. product_categories (taxonomy routing rules)
create table if not exists public.product_categories (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  slug text not null unique,
  name text not null,
  parent_slug text,
  keywords text[] not null default '{}',
  excluded_keywords text[] not null default '{}',
  needs_physical_demo_default boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 6. products (Raw Marketplace Identity & Latest Verified Snapshot)
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  marketplace_id uuid not null references public.marketplaces(id) on delete restrict,
  external_product_id text not null,
  canonical_url text not null,
  product_url text not null,
  name text not null,
  raw_category text not null,
  raw_subcategory text,
  channel_id uuid references public.channels(id) on delete set null,
  category_id uuid references public.product_categories(id) on delete set null,
  needs_channel_review boolean not null default false,
  image_url text,
  current_price numeric(12,2) check (current_price is null or current_price >= 0),
  previous_price numeric(12,2) check (previous_price is null or previous_price >= 0),
  mrp numeric(12,2) check (mrp is null or mrp >= 0),
  discount_percentage numeric(5,2) check (discount_percentage is null or (discount_percentage >= 0 and discount_percentage <= 100)),
  currency text not null default 'INR',
  rating numeric(3,2) check (rating is null or (rating >= 0 and rating <= 5)),
  review_count integer check (review_count is null or review_count >= 0),
  availability text not null default 'unknown' check (availability in ('in_stock', 'low_stock', 'out_of_stock', 'unknown')),
  verified_order_count integer check (verified_order_count is null or verified_order_count >= 0),
  verified_order_evidence text,
  verified_commission_rate numeric(5,2) check (verified_commission_rate is null or (verified_commission_rate >= 0 and verified_commission_rate <= 100)),
  source_attribution text not null,
  raw_payload jsonb not null default '{}'::jsonb,
  is_demo boolean not null default false,
  is_archived boolean not null default false,
  is_stale boolean not null default false,
  first_discovered_at timestamptz not null default timezone('utc', now()),
  last_updated_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (marketplace_id, external_product_id, is_demo)
);

-- 7. product_variants
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  external_variant_id text not null,
  title text not null,
  attributes jsonb not null default '{}'::jsonb,
  price numeric(12,2) check (price is null or price >= 0),
  availability text not null default 'unknown' check (availability in ('in_stock', 'low_stock', 'out_of_stock', 'unknown')),
  image_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (product_id, external_variant_id)
);

-- 8. product_prices (append-only historical price ledger)
create table if not exists public.product_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  price numeric(12,2) not null check (price >= 0),
  previous_price numeric(12,2) check (previous_price is null or previous_price >= 0),
  mrp numeric(12,2) check (mrp is null or mrp >= 0),
  discount_percentage numeric(5,2) check (discount_percentage is null or (discount_percentage >= 0 and discount_percentage <= 100)),
  availability text not null default 'unknown' check (availability in ('in_stock', 'low_stock', 'out_of_stock', 'unknown')),
  source_attribution text not null,
  recorded_at timestamptz not null default timezone('utc', now())
);

-- 9. product_reviews_snapshots (append-only rating/review/order evidence snapshots)
create table if not exists public.product_reviews_snapshots (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  rating numeric(3,2) check (rating is null or (rating >= 0 and rating <= 5)),
  review_count integer check (review_count is null or review_count >= 0),
  verified_order_count integer check (verified_order_count is null or verified_order_count >= 0),
  evidence_note text,
  recorded_at timestamptz not null default timezone('utc', now())
);

-- 10. product_trend_snapshots (calculated velocity & popularity series)
create table if not exists public.product_trend_snapshots (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  overall_score numeric(5,2) not null check (overall_score >= 0 and overall_score <= 100),
  popularity_index numeric(6,2),
  trend_velocity numeric(6,2) not null default 0,
  trend_direction text not null check (trend_direction in ('rising', 'steady', 'falling', 'insufficient_data')),
  data_confidence numeric(5,2) not null check (data_confidence >= 0 and data_confidence <= 100),
  recorded_at timestamptz not null default timezone('utc', now())
);

-- 11. product_scores (Calculated Intelligence — strictly separated from raw facts)
create table if not exists public.product_scores (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null unique references public.products(id) on delete cascade,
  overall_score numeric(5,2) not null check (overall_score >= 0 and overall_score <= 100),
  ranking_band text not null check (ranking_band in ('Priority A', 'Priority B', 'Watchlist', 'Excluded')),
  data_confidence numeric(5,2) not null check (data_confidence >= 0 and data_confidence <= 100),
  trend_direction text not null check (trend_direction in ('rising', 'steady', 'falling', 'insufficient_data')),
  score_delta numeric(6,2) not null default 0,
  factor_breakdown jsonb not null,
  verified_facts text[] not null default '{}',
  estimated_indicators text[] not null default '{}',
  unavailable_metrics text[] not null default '{}',
  positive_signals text[] not null default '{}',
  negative_signals text[] not null default '{}',
  explanation text not null,
  calibration_multiplier numeric(5,3) not null default 1.000,
  calculated_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 12. affiliate_links
create table if not exists public.affiliate_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  marketplace_id uuid not null references public.marketplaces(id) on delete restrict,
  affiliate_url text not null,
  tracking_tag text,
  commission_rate numeric(5,2) check (commission_rate is null or (commission_rate >= 0 and commission_rate <= 100)),
  commission_verified boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (product_id, affiliate_url)
);

-- 13. affiliate_performance (calibration ground truth)
create table if not exists public.affiliate_performance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  marketplace_id uuid not null references public.marketplaces(id) on delete restrict,
  period_start date not null,
  period_end date not null,
  clicks integer not null default 0 check (clicks >= 0),
  orders integer not null default 0 check (orders >= 0),
  cancellations integer not null default 0 check (cancellations >= 0),
  gross_commission numeric(12,2) not null default 0 check (gross_commission >= 0),
  net_earnings numeric(12,2) not null default 0,
  currency text not null default 'INR',
  source_report text not null,
  is_demo boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

-- 14. discovery_jobs
create table if not exists public.discovery_jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null check (job_type in ('feed_refresh', 'trend_recalculate', 'price_monitor', 'availability_check', 'daily_winners', 'csv_import', 'manual_import')),
  marketplace_id uuid references public.marketplaces(id) on delete set null,
  triggered_by text not null check (triggered_by in ('cron', 'manual', 'csv_upload', 'system')),
  status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed', 'partial')),
  attempt_count integer not null default 1 check (attempt_count >= 1),
  max_attempts integer not null default 3 check (max_attempts >= 1),
  items_processed integer not null default 0,
  items_created integer not null default 0,
  items_updated integer not null default 0,
  items_skipped_duplicate integer not null default 0,
  error_summary text,
  started_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz
);

-- 15. sync_logs (detailed audit & error trail)
create table if not exists public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.discovery_jobs(id) on delete cascade,
  marketplace_id uuid references public.marketplaces(id) on delete set null,
  level text not null check (level in ('info', 'warn', 'error')),
  message text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

-- 16. promotion_queue (8-stage creator workflow)
create table if not exists public.promotion_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete restrict,
  status text not null default 'Discovered' check (
    status in (
      'Discovered',
      'Shortlisted',
      'Researching',
      'Ready to Create',
      'Video Created',
      'Published',
      'Performing',
      'Archived'
    )
  ),
  video_concept text,
  video_hook text,
  video_structure jsonb not null default '[]'::jsonb,
  product_benefits text[] not null default '{}',
  caption_draft text,
  hashtags text[] not null default '{}',
  call_to_action text,
  affiliate_link text,
  needs_physical_demo boolean not null default false,
  compliance_verified boolean not null default false,
  compliance_notes text,
  scheduled_publish_at timestamptz,
  published_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, product_id)
);

-- 17. promotion_performance (post-publication metrics)
create table if not exists public.promotion_performance (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references public.promotion_queue(id) on delete cascade,
  platform text not null check (platform in ('instagram_reels', 'youtube_shorts', 'facebook_reels', 'other')),
  post_url text,
  views integer not null default 0 check (views >= 0),
  likes integer not null default 0 check (likes >= 0),
  comments integer not null default 0 check (comments >= 0),
  shares integer not null default 0 check (shares >= 0),
  link_clicks integer not null default 0 check (link_clicks >= 0),
  conversions integer not null default 0 check (conversions >= 0),
  revenue_inr numeric(12,2) not null default 0 check (revenue_inr >= 0),
  recorded_at timestamptz not null default timezone('utc', now())
);

-- 18. user_settings
create table if not exists public.user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  default_channel_slug text not null default 'all' check (default_channel_slug in ('all', 'tara_trends', 'daily_blendd')),
  min_priority_score integer not null default 70 check (min_priority_score >= 0 and min_priority_score <= 100),
  demo_mode_enabled boolean not null default false,
  flipkart_affiliate_tag text,
  meesho_creator_tag text,
  myntra_glam_clan_id text,
  scoring_weights jsonb not null default '{
    "verified_sales_evidence": 25,
    "recent_popularity": 20,
    "trend_acceleration": 15,
    "price_attractiveness": 10,
    "ratings_and_reviews": 10,
    "short_video_potential": 10,
    "affiliate_commission_potential": 5,
    "availability_and_stability": 5
  }'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Indexes for analytical queries & time-series lookups
create index if not exists idx_products_channel_demo_archived on public.products (channel_id, is_demo, is_archived);
create index if not exists idx_products_marketplace_updated on public.products (marketplace_id, last_updated_at desc);
create index if not exists idx_products_discovered on public.products (first_discovered_at desc);
create index if not exists idx_product_prices_product_recorded on public.product_prices (product_id, recorded_at desc);
create index if not exists idx_product_reviews_product_recorded on public.product_reviews_snapshots (product_id, recorded_at desc);
create index if not exists idx_product_trends_product_recorded on public.product_trend_snapshots (product_id, recorded_at desc);
create index if not exists idx_product_scores_overall on public.product_scores (overall_score desc, data_confidence desc);
create index if not exists idx_promotion_queue_status on public.promotion_queue (status, channel_id);
create index if not exists idx_discovery_jobs_started on public.discovery_jobs (started_at desc);
create index if not exists idx_sync_logs_job on public.sync_logs (job_id, created_at desc);

-- updated_at triggers
drop trigger if exists trg_users_updated on public.users;
create trigger trg_users_updated before update on public.users for each row execute function public.set_updated_at();

drop trigger if exists trg_channels_updated on public.channels;
create trigger trg_channels_updated before update on public.channels for each row execute function public.set_updated_at();

drop trigger if exists trg_marketplaces_updated on public.marketplaces;
create trigger trg_marketplaces_updated before update on public.marketplaces for each row execute function public.set_updated_at();

drop trigger if exists trg_connections_updated on public.marketplace_connections;
create trigger trg_connections_updated before update on public.marketplace_connections for each row execute function public.set_updated_at();

drop trigger if exists trg_categories_updated on public.product_categories;
create trigger trg_categories_updated before update on public.product_categories for each row execute function public.set_updated_at();

drop trigger if exists trg_products_updated on public.products;
create trigger trg_products_updated before update on public.products for each row execute function public.set_updated_at();

drop trigger if exists trg_variants_updated on public.product_variants;
create trigger trg_variants_updated before update on public.product_variants for each row execute function public.set_updated_at();

drop trigger if exists trg_scores_updated on public.product_scores;
create trigger trg_scores_updated before update on public.product_scores for each row execute function public.set_updated_at();

drop trigger if exists trg_affiliate_links_updated on public.affiliate_links;
create trigger trg_affiliate_links_updated before update on public.affiliate_links for each row execute function public.set_updated_at();

drop trigger if exists trg_promotion_queue_updated on public.promotion_queue;
create trigger trg_promotion_queue_updated before update on public.promotion_queue for each row execute function public.set_updated_at();

drop trigger if exists trg_user_settings_updated on public.user_settings;
create trigger trg_user_settings_updated before update on public.user_settings for each row execute function public.set_updated_at();
