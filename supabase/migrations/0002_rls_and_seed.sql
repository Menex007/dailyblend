-- ============================================================================
-- Trend Radar — Row-Level Security (RLS), Auth Provisioning & Reference Seed
-- ============================================================================

-- Provision public.users + default user_settings on auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, new.id::text || '@local.invalid'),
    coalesce(new.raw_user_meta_data->>'full_name', '')
  )
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Enable RLS on ALL tables
alter table public.users enable row level security;
alter table public.channels enable row level security;
alter table public.marketplaces enable row level security;
alter table public.marketplace_connections enable row level security;
alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_prices enable row level security;
alter table public.product_reviews_snapshots enable row level security;
alter table public.product_trend_snapshots enable row level security;
alter table public.product_scores enable row level security;
alter table public.affiliate_links enable row level security;
alter table public.affiliate_performance enable row level security;
alter table public.discovery_jobs enable row level security;
alter table public.sync_logs enable row level security;
alter table public.promotion_queue enable row level security;
alter table public.promotion_performance enable row level security;
alter table public.user_settings enable row level security;

-- Reference tables: authenticated read-only
create policy "channels_read_authenticated" on public.channels
  for select to authenticated using (true);

create policy "marketplaces_read_authenticated" on public.marketplaces
  for select to authenticated using (true);

create policy "categories_read_authenticated" on public.product_categories
  for select to authenticated using (true);

-- User profile & settings: strict owner isolation
create policy "users_select_own" on public.users
  for select to authenticated using (auth.uid() = id);
create policy "users_update_own" on public.users
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

create policy "user_settings_all_own" on public.user_settings
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Connections: owner or global system connection (user_id is null for cron-owned read)
create policy "connections_select_own" on public.marketplace_connections
  for select to authenticated using (user_id is null or auth.uid() = user_id);
create policy "connections_write_own" on public.marketplace_connections
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Products & child intelligence tables: owner or shared workspace rows (user_id is null for system cron ingestion)
create policy "products_select_workspace" on public.products
  for select to authenticated using (user_id is null or auth.uid() = user_id);
create policy "products_insert_own" on public.products
  for insert to authenticated with check (auth.uid() = user_id);
create policy "products_update_own" on public.products
  for update to authenticated using (user_id is null or auth.uid() = user_id)
  with check (user_id is null or auth.uid() = user_id);
create policy "products_delete_own" on public.products
  for delete to authenticated using (auth.uid() = user_id);

create policy "variants_select_workspace" on public.product_variants
  for select to authenticated using (
    exists (
      select 1 from public.products p
      where p.id = product_id and (p.user_id is null or p.user_id = auth.uid())
    )
  );

create policy "prices_select_workspace" on public.product_prices
  for select to authenticated using (
    exists (
      select 1 from public.products p
      where p.id = product_id and (p.user_id is null or p.user_id = auth.uid())
    )
  );

create policy "reviews_select_workspace" on public.product_reviews_snapshots
  for select to authenticated using (
    exists (
      select 1 from public.products p
      where p.id = product_id and (p.user_id is null or p.user_id = auth.uid())
    )
  );

create policy "trends_select_workspace" on public.product_trend_snapshots
  for select to authenticated using (
    exists (
      select 1 from public.products p
      where p.id = product_id and (p.user_id is null or p.user_id = auth.uid())
    )
  );

create policy "scores_select_workspace" on public.product_scores
  for select to authenticated using (
    exists (
      select 1 from public.products p
      where p.id = product_id and (p.user_id is null or p.user_id = auth.uid())
    )
  );

-- Affiliate & Promotion workflow: strict owner isolation
create policy "affiliate_links_own" on public.affiliate_links
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "affiliate_perf_own" on public.affiliate_performance
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "promotion_queue_own" on public.promotion_queue
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "promotion_perf_own" on public.promotion_performance
  for all to authenticated using (
    exists (
      select 1 from public.promotion_queue pq
      where pq.id = promotion_id and pq.user_id = auth.uid()
    )
  );

-- Jobs & Sync logs: authenticated read-only (writes happen via service_role in cron/ingestion routes)
create policy "discovery_jobs_read" on public.discovery_jobs
  for select to authenticated using (true);
create policy "sync_logs_read" on public.sync_logs
  for select to authenticated using (true);

-- Seed reference channels
insert into public.channels (slug, name, description, focus_categories)
values
  (
    'tara_trends',
    'Tara Trends',
    'Fashion, ethnic & western wear, footwear, bags, jewellery, accessories, beauty and lifestyle.',
    array['Women''s Fashion', 'Men''s Fashion', 'Clothing', 'Ethnic Wear', 'Western Wear', 'Footwear', 'Bags', 'Accessories', 'Jewellery', 'Beauty & Lifestyle']
  ),
  (
    'daily_blendd',
    'Daily Blendd',
    'Kitchen essentials, home improvement, cleaning, storage & organisation, useful gadgets, personal care and small appliances.',
    array['Kitchen Essentials', 'Home Improvement', 'Household Products', 'Cleaning Products', 'Daily Necessities', 'Storage & Organisation', 'Useful Gadgets', 'Personal Care', 'Small Appliances', 'Utility Products']
  )
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  focus_categories = excluded.focus_categories;

-- Seed marketplaces
insert into public.marketplaces (slug, name, base_url, integration_mode, supports_api, supports_csv)
values
  ('flipkart', 'Flipkart', 'https://www.flipkart.com', 'hybrid', true, true),
  ('meesho', 'Meesho', 'https://www.meesho.com', 'csv_manual', false, true),
  ('myntra', 'Myntra', 'https://www.myntra.com', 'csv_manual', false, true)
on conflict (slug) do update set
  name = excluded.name,
  base_url = excluded.base_url,
  integration_mode = excluded.integration_mode,
  supports_api = excluded.supports_api,
  supports_csv = excluded.supports_csv;

-- Seed taxonomy rules for automatic channel routing
insert into public.product_categories (channel_id, slug, name, keywords, excluded_keywords, needs_physical_demo_default)
select id, 'tara-ethnic-wear', 'Ethnic Wear', array['kurti', 'kurta', 'saree', 'lehenga', 'anarkali', 'salwar', 'dupatta', 'ethnic', 'sharara', 'sherwani'], array['cover', 'hanger', 'storage bag'], true
from public.channels where slug = 'tara_trends'
on conflict (slug) do nothing;

insert into public.product_categories (channel_id, slug, name, keywords, excluded_keywords, needs_physical_demo_default)
select id, 'tara-western-wear', 'Western Wear & Clothing', array['dress', 'tops', 'jeans', 'shirt', 't-shirt', 'trousers', 'co-ord', 'jacket', 'hoodie', 'blazer', 'skirt', 'denim', 'menswear', 'womenswear'], array['detergent', 'lint remover', 'ironing', 'rack'], true
from public.channels where slug = 'tara_trends'
on conflict (slug) do nothing;

insert into public.product_categories (channel_id, slug, name, keywords, excluded_keywords, needs_physical_demo_default)
select id, 'tara-footwear-bags', 'Footwear & Bags', array['sneakers', 'heels', 'sandals', 'flats', 'loafers', 'boots', 'handbag', 'tote', 'sling bag', 'backpack', 'clutch', 'wallet'], array['shoe rack', 'shoe cleaner', 'dustbin'], true
from public.channels where slug = 'tara_trends'
on conflict (slug) do nothing;

insert into public.product_categories (channel_id, slug, name, keywords, excluded_keywords, needs_physical_demo_default)
select id, 'tara-jewellery-beauty', 'Jewellery, Accessories & Beauty', array['earrings', 'necklace', 'bangles', 'bracelet', 'jhumka', 'ring', 'sunglasses', 'watch', 'lipstick', 'serum', 'makeup', 'kajal', 'eyeliner', 'perfume'], array['organizer box', 'makeup organizer', 'mirror light'], true
from public.channels where slug = 'tara_trends'
on conflict (slug) do nothing;

insert into public.product_categories (channel_id, slug, name, keywords, excluded_keywords, needs_physical_demo_default)
select id, 'daily-kitchen-essentials', 'Kitchen Essentials', array['kitchen', 'chopper', 'blender', 'oil dispenser', 'cookware', 'pan', 'utensil', 'spice rack', 'lunch box', 'tiffin', 'peeler', 'strainer', 'silicone spatula'], array['kurti', 'saree'], true
from public.channels where slug = 'daily_blendd'
on conflict (slug) do nothing;

insert into public.product_categories (channel_id, slug, name, keywords, excluded_keywords, needs_physical_demo_default)
select id, 'daily-storage-organisation', 'Storage & Organisation', array['organizer', 'storage box', 'wardrobe', 'shoe rack', 'shelf', 'caddy', 'container', 'jar set', 'basket', 'hanger', 'foldable bin'], array['handbag', 'tote bag'], true
from public.channels where slug = 'daily_blendd'
on conflict (slug) do nothing;

insert into public.product_categories (channel_id, slug, name, keywords, excluded_keywords, needs_physical_demo_default)
select id, 'daily-cleaning-household', 'Cleaning & Household', array['mop', 'brush', 'scrubber', 'cleaner', 'microfiber', 'lint remover', 'broom', 'wiper', 'vacuum', 'descaler', 'stain remover', 'detergent'], array['face wash', 'makeup'], true
from public.channels where slug = 'daily_blendd'
on conflict (slug) do nothing;

insert into public.product_categories (channel_id, slug, name, keywords, excluded_keywords, needs_physical_demo_default)
select id, 'daily-gadgets-appliances', 'Useful Gadgets & Small Appliances', array['kettle', 'mini sealer', 'frother', 'mixer', 'trimmer', 'steamer', 'usb lamp', 'sensor light', 'motion light', 'extension board', 'weighing scale', 'air fryer', 'chopper electric'], array['smartwatch strap', 'fashion watch'], true
from public.channels where slug = 'daily_blendd'
on conflict (slug) do nothing;

insert into public.product_categories (channel_id, slug, name, keywords, excluded_keywords, needs_physical_demo_default)
select id, 'daily-personal-care-utility', 'Personal Care & Daily Necessities', array['hair dryer', 'straightener', 'massage gun', 'foot scrubber', 'razor', 'toothbrush', 'water bottle', 'flask', 'towel', 'door stopper', 'home improvement'], array['lipstick', 'eyeshadow', 'earrings'], true
from public.channels where slug = 'daily_blendd'
on conflict (slug) do nothing;
