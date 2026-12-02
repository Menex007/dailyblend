# Trend Radar (`daily-blendd-trend-radar`)

Product discovery, explainable 100-point trend intelligence, and short-video promotion workflow platform for **Tara Trends** and **Daily Blendd**.

## Channels

- **Tara Trends**: Women's & men's fashion, clothing, ethnic wear, western wear, footwear, bags, accessories, jewellery, beauty & lifestyle.
- **Daily Blendd**: Kitchen essentials, home improvement, household products, cleaning products, daily necessities, storage & organisation, useful gadgets, personal care & small appliances.

## Tech Stack (₹0 Starting Budget)

- **Framework**: Next.js (App Router), TypeScript (`strict` + `noUncheckedIndexedAccess`), Tailwind CSS
- **Database & Auth**: Supabase PostgreSQL + Row-Level Security (RLS) + Supabase Auth
- **Charts & Motion**: Recharts + GSAP (`@gsap/react` with `prefers-reduced-motion` support)
- **Validation & Parsing**: Zod + PapaParse
- **Testing**: Vitest + Testing Library + Playwright

## Marketplace Integrations & Compliance

| Marketplace | Mode | Notes & Missing Requirements |
| --- | --- | --- |
| **Flipkart** | Official API + CSV/Manual | Full server-only `FlipkartAdapter` built (`Fk-Affiliate-Id`, `Fk-Affiliate-Token`, category feeds, search, DOTD offers, orders report). Direct public sign-ups are currently paused in India; requires legacy credentials or partner access, otherwise runs in CSV/Manual mode. |
| **Meesho** | Authorised CSV / Manual | Meesho Creator Club & Supplier Panel do not offer a public REST API. Supports CSV/Manual import, original URL preservation, and creator link tracking. Never automates login or bypasses anti-bot protections. |
| **Myntra** | Authorised CSV / Manual | Myntra Ultimate Glam Clan is mobile-app-only (affiliate unlocks after 3 approved UGC posts). Supports CSV/Manual import and `utm_source=ugc_affiliate` link management. |

## Explainable 100-Point Scoring Model

- **Verified Sales Evidence (25 pts)**: Only awarded from verified order reports; never fabricated.
- **Recent Popularity (20 pts)**
- **Trend Acceleration (15 pts)**
- **Price Attractiveness (10 pts)**
- **Ratings & Reviews (10 pts)**
- **Short-Video Potential (10 pts)** *(explicitly labeled as an estimated indicator)*
- **Affiliate Commission Potential (5 pts)** *(only awarded when verified)*
- **Availability & Stability (5 pts)**

Missing metrics are marked **Unavailable**, reduce **Data Confidence**, and are never invented. Bands: `Priority A (85–100)`, `Priority B (70–84)`, `Watchlist (55–69)`, `Excluded (<55)`.

## Zero-Investment Commercial Deployment Notice

- **Vercel Hobby** is strictly non-commercial and is **not** permitted for affiliate-monetised production workloads.
- **Recommended ₹0 Commercial Path**:
  1. **Supabase Free Tier**: Commercial use permitted (2 active projects, 500 MB DB, 50k MAUs). Scheduled 3h/6h queries prevent the 7-day inactivity pause.
  2. **Cloudflare Workers / Pages (Free Tier)**: Commercial use permitted (via `@opennextjs/cloudflare`; watch 10 ms CPU limit per dynamic invocation).
  3. **GitHub Actions**: Runs `.github/workflows/scheduled-sync.yml` every 3h / 6h / daily against bearer-protected `/api/cron/*` endpoints once `APP_URL` and `CRON_SECRET` repo secrets are added.

## Quick Start

1. Copy `.env.example` to `.env.local` and fill in your Supabase keys + `CRON_SECRET`.
2. Apply migrations in `supabase/migrations/0001_initial_schema.sql` and `0002_rls_and_seed.sql` inside your Supabase SQL Editor (or `supabase db push`).
3. Run locally:
   ```bash
   pnpm install
   pnpm run dev
   ```
4. Verify:
   ```bash
   pnpm run typecheck
   pnpm run lint
   pnpm run test
   pnpm run build
   pnpm run test:e2e
   ```
