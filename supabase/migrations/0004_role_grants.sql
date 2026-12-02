-- ============================================================================
-- Trend Radar — Explicit PostgreSQL Role Grants for Supabase PostgREST / SSR
-- Ensures RLS policies govern authenticated users while service_role can run
-- server-side cron ingestion and administration without exposing data to anon.
-- ============================================================================

grant usage on schema public to anon, authenticated, service_role;

-- Service role (server-only, bypasses RLS)
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;

-- Authenticated operators (RLS policies enforce row-level & write boundaries)
grant select on
  public.channels,
  public.marketplaces,
  public.product_categories,
  public.product_variants,
  public.product_prices,
  public.product_reviews_snapshots,
  public.product_trend_snapshots,
  public.product_scores,
  public.discovery_jobs,
  public.sync_logs,
  public.trend_signals
to authenticated;

grant select, insert, update, delete on
  public.users,
  public.user_settings,
  public.marketplace_connections,
  public.products,
  public.affiliate_links,
  public.affiliate_performance,
  public.promotion_queue,
  public.promotion_performance
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

-- Ensure anon has zero direct table privileges
revoke all privileges on all tables in schema public from anon;
