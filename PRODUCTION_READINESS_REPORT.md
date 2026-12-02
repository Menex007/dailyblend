# Trend Radar (`daily-blendd-trend-radar`) — Production Readiness Report

Generated: 2026-12-02

Status Legend: **COMPLETED** · **VERIFIED** · **BLOCKED** · **NOT CONFIGURED**

---

## 1. GitHub Repository URL
- **COMPLETED**: https://github.com/knowledgeispower1715-sketch/daily-blendd-trend-radar (private repository created and linked as `origin`).

## 2. Latest Pushed Commit
- **BLOCKED (Remote Push Pending Interactive Auth)**: All changes are committed locally on branch `main`, but pushing `.github/workflows/*.yml` to GitHub requires adding the `workflow` OAuth scope via interactive login (`gh auth refresh -h github.com -s workflow`).

## 3. GitHub Actions Status
- **COMPLETED (Local Definitions)** / **NOT CONFIGURED (Remote Execution)**:
  - `.github/workflows/ci.yml`: Validates `typecheck`, `lint`, `vitest`, and `next build`.
  - `.github/workflows/scheduled-sync.yml`: Configured for **every 2 hours (`0 */2 * * *`)** (`/api/cron/ingest-feeds`, `/api/cron/check-prices`, `/api/cron/recalculate-trends`) and **daily (`0 3 * * *`)** (`/api/cron/daily-winners`).
  - Pending `git push -u origin main` and adding `APP_URL` + `CRON_SECRET` GitHub repository secrets.

## 4. Vercel / Hosting Production URL
- **NOT CONFIGURED / BLOCKED BY COMMERCIAL TERMS**:
  - `vercel` CLI is not installed locally and no `VERCEL_*` credentials exist.
  - **Commercial Compliance Finding**: Vercel Hobby prohibits commercial affiliate operations. **Cloudflare Workers / Pages Free Tier** (`wrangler.jsonc` prepared) or **Vercel Pro** is required for commercial affiliate production.

## 5. Deployment Status
- **VERIFIED LOCALLY** (`next build --webpack` passed; `http://127.0.0.1:3000` audited via Playwright + browser visual QA).
- **NOT DEPLOYED REMOTELY** (awaiting Supabase project keys + Cloudflare Workers or Vercel Pro authentication).

## 6. Supabase Project Connection Status
- **NOT CONFIGURED**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are not yet populated in `.env.local`.
- User-scoped RLS reads/writes (`createServerSupabaseClient`) and cron service-role writes (`createServiceRoleClient`) are implemented in `src/lib/data/workspace-store.ts`.

## 7. Database Migration Status
- **COMPLETED (SQL Authored & Tested Against Static Assertions)** / **NOT APPLIED REMOTELY**:
  - `supabase/migrations/0001_initial_schema.sql` (18 core tables)
  - `supabase/migrations/0002_rls_and_seed.sql` (RLS on all 18 tables + signup trigger + seed)
  - `supabase/migrations/0003_trend_signals_and_ebay.sql` (`trend_signals` table + RLS + `ebay` marketplace seed + source health counters)

## 8. Each API's Actual Connection Status
| Source | Status | Details |
| --- | --- | --- |
| **Google Trends India RSS** (`trends.google.com/trending/rss?geo=IN`) | **VERIFIED LIVE** | Zero API key required. Verified live HTTP 200 fetch returning 10 Indian search-trend signals inside `/api/cron/ingest-feeds` and `/api/trends/sync`. Treated strictly as search signals, not product sales. |
| **Google Trends API (Alpha)** | **BLOCKED / GATED** | Application-gated alpha via Google Developers; not enabled. |
| **Flipkart Affiliate API** | **NOT CONFIGURED** | Server-only `FlipkartAdapter` built; requires legacy `FLIPKART_AFFILIATE_ID` & `FLIPKART_AFFILIATE_TOKEN` (direct public registration in India is paused). CSV/Manual fallback active. |
| **eBay Browse API** | **NOT CONFIGURED** | `EbayBrowseAdapter` built with OAuth2 client-credentials + 5,000/day quota awareness; requires free `EBAY_CLIENT_ID` & `EBAY_CLIENT_SECRET` from `developer.ebay.com`. |
| **Meesho (Creator Club / Supplier Panel)** | **CSV / MANUAL ONLY** | No free public REST product API exists; authorised CSV/manual imports active. Zero scraping/login automation. |
| **Myntra (Ultimate Glam Clan)** | **CSV / MANUAL ONLY** | App-only UGC affiliate workflow (unlocked after 3 approved posts); authorised CSV/manual imports active. |

## 9. Free API Limits and Restrictions
- **Google Trends India RSS**: Unauthenticated public RSS; 8s timeout + exponential backoff retry + 2h cadence avoids burst throttling.
- **eBay Browse API**: Free tier allows commercial use, capped at **5,000 calls/day** default production limit (Application Growth Check required to scale), active listings only.
- **Supabase Free Tier**: Commercial use permitted; 2 active projects, 500 MB DB, 50k MAUs, 5 GB egress; 7-day inactivity pause prevented by 2-hour scheduled queries.
- **Cloudflare Workers Free Tier**: Commercial use permitted; 100k requests/day, 10 ms CPU/invocation, unlimited static bandwidth.
- **GitHub Actions**: 2,000 free mins/month on private repos; unlimited on public repos.

## 10. Last Successful Ingestion Time
- **VERIFIED LIVE (Local Session)**: Live Google Trends India RSS ingestion executed cleanly against `/api/cron/ingest-feeds` and `/api/trends/sync` during verification on `2026-12-02` (local server). No remote production database ingestion has occurred yet.

## 11. Actual Live Product Count
- **0 live products in remote Supabase** (database not connected yet).
- Local live CSV ingestion verified inserting & deduplicating authorised CSV rows cleanly (`isDemo = false`), strictly separated from the 12 synthetic `DEMO` sandbox items.

## 12. Cron Execution Status
- **VERIFIED LOCALLY**:
  - Unauthorized `POST /api/cron/ingest-feeds` returns `401`.
  - Authorized Bearer `CRON_SECRET` executions of `/api/cron/ingest-feeds`, `/api/cron/recalculate-trends`, and `/api/cron/daily-winners` return `200` with `executionId`, `startedAt`, `completedAt`, and overlap lock protection (`409` on concurrent overlap).
- **NOT ACTIVATED REMOTELY**: Awaiting GitHub push (`workflow` scope) and repo secrets (`APP_URL`, `CRON_SECRET`).

## 13. Security Audit Results
- **VERIFIED**:
  - `pnpm.cmd audit --audit-level=moderate`: **0 known vulnerabilities**.
  - CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) neutralized via `sanitizeCsvText()`.
  - External product/affiliate/news URLs enforced as `https://` with private/loopback SSRF host blocking (`isSafeHttpsExternalUrl()`).
  - Sliding-window rate limiting (`checkRateLimit()`) on `/api/import/csv`, `/api/import/manual`, and `/api/trends/sync`.
  - Constant-time `CRON_SECRET` Bearer verification + in-flight job lock (`acquireCronJobLock()`).
  - Server-only `SUPABASE_SERVICE_ROLE_KEY`, `FLIPKART_AFFILIATE_*`, and `EBAY_CLIENT_*` never exposed to browser bundles.

## 14. Typecheck, Lint & Test Results (Post-Final-Edit)
- `pnpm.cmd run typecheck`: **PASS** (0 errors)
- `pnpm.cmd run lint`: **PASS** (0 errors, 0 warnings)
- `pnpm.cmd run test`: **PASS** (6 test files, 24 tests)
- `pnpm.cmd run build`: **PASS** (`next build --webpack`, 26 routes + Proxy)
- `pnpm.cmd run test:e2e`: **PASS** (2/2 Playwright specs: `desktop-chromium` + `mobile-chromium`)

## 15. Remaining Blockers & 16. Required Manual Actions
1. **GitHub Push (`workflow` scope)**: Run `gh auth refresh -h github.com -s workflow` and approve in browser, then run `git push -u origin main`.
2. **Supabase Setup**: Create a free Supabase project, apply `0001_initial_schema.sql`, `0002_rls_and_seed.sql`, and `0003_trend_signals_and_ebay.sql`, and configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
3. **Commercial Deployment**: Deploy via Cloudflare Workers (`@opennextjs/cloudflare` + `wrangler.jsonc`) or Vercel Pro with `NEXT_PUBLIC_ENABLE_DEMO_SANDBOX=false` and a strong `CRON_SECRET`.
4. **GitHub Actions Secrets**: Set `APP_URL` and `CRON_SECRET` in GitHub repo Settings → Secrets and variables → Actions.
5. **Optional API Keys**: Add legacy `FLIPKART_AFFILIATE_ID`/`TOKEN` and free `EBAY_CLIENT_ID`/`SECRET` if desired.
