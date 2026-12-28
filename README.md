# Tradelyt

An Indian stock market (NSE) historical chart viewer and interactive **Market Replay** platform built with Next.js, TradingView Lightweight Charts, and Supabase. Designed to run 24/7 on free-tier infrastructure—even when markets are closed on weekends or holidays.

> **Disclaimer:** All market data displayed in this application is historical and simulated for educational and portfolio demonstration purposes only.

---

## Features

### Implemented (Phase 1 — Historical Charts & Market Replay)
- **NSE Symbol & Date Selection:** Browse pre-seeded NSE equities and indices (e.g., `^NSEI`, `RELIANCE.NS`, `TCS.NS`, `HDFCBANK.NS`, `INFY.NS`) across valid trading dates (excluding weekends and holidays).
- **Multi-Timeframe Support:** View daily (`1d`) historical overview charts or intraday (`1m` / `5m`) sessions.
- **Interactive Client-Side Market Replay:**
  - Play / Pause minute-by-minute candle playback
  - Step forward (`+1` candle) and Reset controls
  - Adjustable replay speeds (`1x`, `2x`, `5x`, `10x`)
  - IST (`Asia/Kolkata`) timestamp tracking and progress indicator
- **Free-Tier Friendly Architecture:** Historical OHLCV data is pre-seeded into Supabase PostgreSQL via a decoupled Python script, avoiding live external API rate limits during user sessions.

### Implemented (Phase 2 — Paper Trading & Intraday)
- **Virtual Cash Wallet:** Initialized with ₹100,000.00 virtual cash (persisted in Supabase for signed-in users, or stored locally in `localStorage` for guest mode).
- **Order Execution:** Place `DELIVERY` (CNC, 1x long-only) and `INTRADAY` (MIS, 4x leverage, including short selling) paper orders validated against the active candle's price range (`low`–`high`) for server-persisted trades.
- **Portfolio & P&L Tracking:** Track open positions, average entry price, margin used, realized/unrealized P&L, and executed order history in the bottom blotter, with a one-click portfolio reset.
- **Chart Trade Markers:** Executed `BUY` and `SELL` orders are plotted directly on the replay chart.

### Implemented (Phase 4 — Authentication & Portfolio Dashboard)
- **Google OAuth Sign-In:** Secure sign-in via Supabase Auth (`@supabase/ssr`) at `/login` with OAuth callback handling at `/auth/callback` and session refresh via `src/proxy.ts`.
- **User-Scoped Persistence & RLS:** Authenticated users' wallets, orders, and positions are strictly scoped by `user_id` with SELECT-only Row Level Security policies (all writes happen server-side via `service_role`). New users automatically receive a ₹100,000.00 virtual wallet via a database trigger.
- **Client-Only Guest Mode:** Try the replay and paper trading workspace without signing in—guest portfolios live strictly in browser `localStorage` with no guest rows written to Supabase.
- **Portfolio Dashboard (`/dashboard`):** Dedicated authenticated overview showing cash balance, margin used, total realized P&L, open positions, and recent order history.

### Roadmap
- **Phase 3 — Algo Trading & Backtesting:** Pre-built strategies (e.g., EMA Crossover, RSI Mean Reversion) executed against stored historical data with trade logs and equity curves.

---

## Tech Stack

- **Framework:** [Next.js 16](https://nextjs.org/) (App Router) with React 19 & TypeScript
- **Styling:** Tailwind CSS v4
- **Charting:** [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/) (`lightweight-charts`)
- **Icons:** `lucide-react`
- **Database & Auth:** [Supabase](https://supabase.com/) (PostgreSQL, Row Level Security, Google OAuth via `@supabase/ssr`)
- **Data Seeding:** Python (`yfinance`, `pandas`, `supabase`, `python-dotenv`)
- **Package Manager:** `pnpm`

---

## Project Structure

```text
├── scripts/
│   ├── requirements.txt             # Python dependencies for seeding
│   └── seed_nse_data.py             # Fetches & upserts NSE 1d/1m candles via yfinance
├── supabase/
│   ├── schema.sql                   # Core stocks, candles tables, RLS policies, and RPC
│   ├── phase2_schema.sql            # Paper trading tables (wallets, orders, positions)
│   ├── phase3_intraday_schema.sql   # Intraday (MIS), short selling & 4x leverage columns
│   └── phase4_auth_schema.sql       # user_id scoping, RLS policies & auto-wallet trigger
├── src/
│   ├── proxy.ts                     # Next.js 16 proxy for Supabase session refresh
│   ├── app/
│   │   ├── api/
│   │   │   ├── candles/route.ts     # GET candles by symbol, timeframe, and date
│   │   │   ├── health/route.ts      # Keep-alive health check endpoint
│   │   │   ├── paper/
│   │   │   │   ├── orders/route.ts    # POST execute authenticated paper orders
│   │   │   │   ├── portfolio/route.ts # GET authenticated wallet, positions & orders
│   │   │   │   └── reset/route.ts     # POST reset authenticated paper portfolio
│   │   │   └── stocks/route.ts      # GET available stocks & valid replay dates
│   │   ├── auth/
│   │   │   └── callback/route.ts    # OAuth code-to-session exchange handler
│   │   ├── dashboard/
│   │   │   └── page.tsx             # Protected portfolio overview dashboard
│   │   ├── login/
│   │   │   └── page.tsx             # Google OAuth sign-in page
│   │   ├── trade/
│   │   │   └── page.tsx             # Main replay & paper trading workspace
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx                 # Landing page
│   ├── components/
│   │   ├── landing/                 # Landing page visuals & motion primitives
│   │   │   ├── FlowDiagram.tsx
│   │   │   ├── HeroDeck.tsx
│   │   │   └── MotionPrimitives.tsx
│   │   ├── AuthHeaderControls.tsx   # Header sign-in / profile / dashboard controls
│   │   ├── BottomBlotter.tsx        # Positions & order history blotter
│   │   ├── ChartCanvas.tsx          # Lightweight Charts wrapper
│   │   ├── DashboardActions.tsx     # Dashboard actions (e.g., reset portfolio)
│   │   ├── DateCalendarPicker.tsx   # Trading date selector
│   │   ├── OrderPanel.tsx           # Paper trading order & margin panel
│   │   ├── ReplayControls.tsx       # Play/Pause/Step/Reset & speed controls
│   │   └── TimelineBar.tsx          # Replay timeline scrubber
│   ├── lib/
│   │   ├── supabase/                # @supabase/ssr helpers
│   │   │   ├── client.ts            # Browser Supabase client
│   │   │   ├── middleware.ts        # Session refresh middleware helper
│   │   │   └── server.ts            # Server Component / Route Handler client
│   │   ├── guestPortfolio.ts        # Client-side localStorage paper portfolio
│   │   ├── guestSession.ts          # Legacy guest session cookie helper
│   │   ├── margin.ts                # Intraday 4x leverage & margin calculations
│   │   ├── paperPortfolio.ts        # Server-side authenticated portfolio & wallet logic
│   │   └── supabase.ts              # Shared Supabase admin/public client helper
│   └── types/
│       └── market.ts                # Shared TypeScript types
├── .env.example                     # Required environment variables template
├── vercel.json                      # Vercel deployment configuration
└── package.json
```

---

## Getting Started

### 1. Prerequisites
- Node.js 20+ and `pnpm`
- Python 3.10+ (for seeding market data)
- A free [Supabase](https://supabase.com/) project

### 2. Install Dependencies

```bash
pnpm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase credentials:

```bash
cp .env.example .env.local
```

Required variables in `.env.local`:
- `NEXT_PUBLIC_SUPABASE_URL` — Your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Your Supabase publishable/anon key (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY` — Service role key used **only** for server-side operations and data seeding (never expose to the browser)

### 4. Set Up the Database Schema

Open the **SQL Editor** in your Supabase dashboard and run these scripts in order:
1. [`supabase/schema.sql`](supabase/schema.sql)
2. [`supabase/phase2_schema.sql`](supabase/phase2_schema.sql)
3. [`supabase/phase3_intraday_schema.sql`](supabase/phase3_intraday_schema.sql)
4. [`supabase/phase4_auth_schema.sql`](supabase/phase4_auth_schema.sql)

This creates:
- `public.stocks` and `public.candles` tables with composite lookup indexes and read-only RLS policies
- The `get_available_trading_dates()` RPC function
- `public.paper_wallets`, `public.paper_orders`, and `public.paper_positions` tables with intraday/leverage columns and `user_id` scoping
- SELECT-only RLS policies for authenticated users (all mutations go through server-side API routes using `service_role`)
- The `on_auth_user_created_wallet` trigger that initializes a ₹100,000.00 wallet on first Google sign-in

### 5. Configure Google OAuth (Optional)

To enable signed-in cloud persistence and `/dashboard`:
1. In your Supabase dashboard, go to **Authentication → Providers → Google** and enable it with your Google OAuth Client ID and Secret.
2. Under **Authentication → URL Configuration**, add your local and production callback URLs:
   - `http://localhost:3000/auth/callback`
   - `https://<your-domain>/auth/callback`

Without Google OAuth configured, you can still use `/trade` in client-only **Guest Mode**.

### 6. Seed Historical NSE Data

Install the Python dependencies and run the seeding script:

```bash
pip install -r scripts/requirements.txt
python scripts/seed_nse_data.py
```

The script fetches `1d` and recent `1m` OHLCV candles for ~16 popular NSE symbols via `yfinance` and upserts them into Supabase. It is decoupled from the frontend and database schema so the data provider can be swapped later without frontend changes.

### 7. Run the Development Server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the Next.js development server |
| `pnpm build` | Build the production application |
| `pnpm start` | Start the production server |
| `pnpm lint` | Run ESLint |

---

## API & Auth Endpoints

- `GET /api/stocks` — Returns the list of seeded NSE stocks and available `1m` replay dates (`YYYY-MM-DD`, descending).
- `GET /api/candles?symbol=RELIANCE.NS&timeframe=1m&date=YYYY-MM-DD` — Returns sorted OHLCV candles. `date` is required for intraday timeframes (`1m`, `5m`) and optional for `1d`.
- `GET /api/paper/portfolio` — Returns the authenticated user's virtual cash balance, open positions, and executed orders (`401` when signed out; guest mode runs locally in `localStorage`).
- `POST /api/paper/orders` — Executes an authenticated `BUY` or `SELL` paper order (`DELIVERY` or `INTRADAY`), validated server-side against the active candle's `low`–`high` price range (`401` when signed out).
- `POST /api/paper/reset` — Resets the authenticated user's paper trading wallet, positions, and order history (`401` when signed out).
- `GET /auth/callback` — Exchanges the Supabase OAuth authorization code for a session cookie and redirects to `/dashboard` (or the requested `next` path).
- `GET /api/health` — Lightweight database check (`{ ok, stocksCount, ts }`) useful as a periodic keep-alive ping for Supabase free-tier projects.

---

## Deployment

A [`vercel.json`](vercel.json) configuration is included for deploying to Vercel. Set the environment variables from `.env.example` in your Vercel project settings and add your production `/auth/callback` URL to Supabase Auth URL Configuration.
