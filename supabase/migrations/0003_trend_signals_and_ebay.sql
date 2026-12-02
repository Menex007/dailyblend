-- ============================================================================
-- Trend Radar — Phase 4/5 Migration: Live Trend Signals, eBay & Health Metrics
-- ============================================================================

-- 1. Expand marketplaces slug constraint to support official eBay Browse API
alter table public.marketplaces
  drop constraint if exists marketplaces_slug_check;

alter table public.marketplaces
  add constraint marketplaces_slug_check
  check (slug in ('flipkart', 'meesho', 'myntra', 'ebay'));

insert into public.marketplaces (slug, name, base_url, integration_mode, supports_api, supports_csv)
values (
  'ebay',
  'eBay Browse API',
  'https://www.ebay.com',
  'official_api',
  true,
  true
)
on conflict (slug) do update set
  name = excluded.name,
  base_url = excluded.base_url,
  integration_mode = excluded.integration_mode,
  supports_api = excluded.supports_api,
  supports_csv = excluded.supports_csv;

-- 2. Extend marketplace_connections & discovery_jobs with rejection/price counts
alter table public.marketplace_connections
  add column if not exists imported_products_count integer not null default 0,
  add column if not exists rejected_records_count integer not null default 0,
  add column if not exists verified_price_count integer not null default 0,
  add column if not exists latest_observation_at timestamptz;

alter table public.discovery_jobs
  add column if not exists items_rejected integer not null default 0,
  add column if not exists source_results jsonb not null default '{}'::jsonb;

-- 3. Add trend_signals table (strictly search-trend signals, NEVER product sales)
create table if not exists public.trend_signals (
  id uuid primary key default gen_random_uuid(),
  geo text not null default 'IN',
  keyword text not null,
  keyword_normalized text not null,
  observed_hour text not null,
  approx_traffic_label text not null,
  approx_traffic_value integer not null default 0 check (approx_traffic_value >= 0),
  matched_channel text check (matched_channel in ('tara_trends', 'daily_blendd')),
  matched_category text,
  news_headline text,
  news_url text,
  source_attribution text not null default 'Google Trends Trending Now RSS (India)',
  observed_at timestamptz not null,
  is_demo boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (geo, keyword_normalized, observed_hour, is_demo)
);

create index if not exists idx_trend_signals_observed on public.trend_signals (observed_at desc);
create index if not exists idx_trend_signals_channel on public.trend_signals (matched_channel, observed_at desc);

alter table public.trend_signals enable row level security;

create policy "trend_signals_read_authenticated" on public.trend_signals
  for select to authenticated using (true);
