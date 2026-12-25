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

### Roadmap
- **Phase 3 — Algo Trading & Backtesting:** Pre-built strategies (e.g., EMA Crossover, RSI Mean Reversion) executed against stored historical data with trade logs and equity curves.

### Implemented (Phase 2 — Paper Trading)
- **Virtual Cash Wallet:** Guest session-backed paper trading wallet initialized with ₹100,000.00 virtual cash.
- **Order Execution:** Place long-only `BUY` and `SELL` paper orders executed at the active replay candle's close price.
- **Portfolio & P&L Tracking:** Track open positions, average entry price, unrealized P&L, and executed order history, with a one-click portfolio reset.
- **Chart Trade Markers:** Executed `BUY` and `SELL` orders are plotted directly on the replay chart.

---

## Tech Stack

- **Framework:** [Next.js](https://nextjs.org/) (App Router) with React 19 & TypeScript
- **Styling:** Tailwind CSS v4
- **Charting:** [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/) (`lightweight-charts`)
- **Icons:** `lucide-react`
- **Database:** [Supabase](https://supabase.com/) (PostgreSQL + Row Level Security)
- **Data Seeding:** Python (`yfinance`, `pandas`, `supabase`, `python-dotenv`)
- **Package Manager:** `pnpm`

---

## Project Structure

```text
├── scripts/
│   ├── requirements.txt          # Python dependencies for seeding
│   └── seed_nse_data.py          # Fetches & upserts NSE 1d/1m candles via yfinance
├── supabase/
│   ├── phase2_schema.sql         # Paper trading tables (wallets, orders, positions)
│   └── schema.sql                # PostgreSQL tables, indexes, RLS policies, and RPC
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── candles/route.ts  # GET candles by symbol, timeframe, and date
│   │   │   ├── health/route.ts   # Keep-alive health check endpoint
│   │   │   ├── paper/
│   │   │   │   ├── orders/route.ts    # Execute & list paper orders
│   │   │   │   ├── portfolio/route.ts # GET wallet, positions & orders
│   │   │   │   └── reset/route.ts     # POST reset paper portfolio
│   │   │   └── stocks/route.ts   # GET available stocks & valid replay dates
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx              # Main replay & paper trading workspace
│   ├── components/
│   │   ├── ChartCanvas.tsx       # Lightweight Charts wrapper
│   │   ├── OrderPanel.tsx        # Paper trading order & portfolio panel
│   │   └── ReplayControls.tsx    # Play/Pause/Step/Reset & speed controls
│   ├── lib/
│   │   ├── guestSession.ts       # Guest session cookie helper
│   │   ├── paperPortfolio.ts     # Paper trading portfolio & order logic
│   │   └── supabase.ts           # Supabase client helper
│   └── types/
│       └── market.ts             # Shared TypeScript types
├── .env.example                  # Required environment variables template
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

Open the **SQL Editor** in your Supabase dashboard and run [`supabase/schema.sql`](supabase/schema.sql), followed by [`supabase/phase2_schema.sql`](supabase/phase2_schema.sql). This creates:
- `public.stocks` and `public.candles` tables with composite lookup indexes
- Read-only Row Level Security (RLS) policies for `anon` and `authenticated` roles
- The `get_available_trading_dates()` RPC function
- `public.paper_wallets`, `public.paper_orders`, and `public.paper_positions` tables for Phase 2 paper trading (restricted to `service_role`)

### 5. Seed Historical NSE Data

Install the Python dependencies and run the seeding script:

```bash
pip install -r scripts/requirements.txt
python scripts/seed_nse_data.py
```

The script fetches `1d` and recent `1m` OHLCV candles for ~16 popular NSE symbols via `yfinance` and upserts them into Supabase. It is decoupled from the frontend and database schema so the data provider can be swapped later without frontend changes.

### 6. Run the Development Server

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

## API Endpoints

- `GET /api/stocks` — Returns the list of seeded NSE stocks and available `1m` replay dates (`YYYY-MM-DD`, descending).
- `GET /api/candles?symbol=RELIANCE.NS&timeframe=1m&date=YYYY-MM-DD` — Returns sorted OHLCV candles. `date` is required for intraday timeframes (`1m`, `5m`) and optional for `1d`.
- `GET /api/paper/portfolio` — Returns the current guest session's virtual cash balance, open positions, and executed orders.
- `POST /api/paper/orders` — Executes a long-only `BUY` or `SELL` paper order at the active replay candle price.
- `POST /api/paper/reset` — Resets the current guest session's paper trading wallet, positions, and order history.
- `GET /api/health` — Lightweight database check (`{ ok, stocksCount, ts }`) useful as a periodic keep-alive ping for Supabase free-tier projects.
