# Traydelyt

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
- **Phase 2 — Paper Trading:** Virtual cash wallet, market/limit/stop-loss orders at the active replay candle price, open positions, realized/unrealized P&L, and chart trade markers.
- **Phase 3 — Algo Trading & Backtesting:** Pre-built strategies (e.g., EMA Crossover, RSI Mean Reversion) executed against stored historical data with trade logs and equity curves.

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
│   └── schema.sql                # PostgreSQL tables, indexes, RLS policies, and RPC
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── candles/route.ts  # GET candles by symbol, timeframe, and date
│   │   │   ├── health/route.ts   # Keep-alive health check endpoint
│   │   │   └── stocks/route.ts   # GET available stocks & valid replay dates
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx              # Main replay workspace
│   ├── components/
│   │   ├── ChartCanvas.tsx       # Lightweight Charts wrapper
│   │   └── ReplayControls.tsx    # Play/Pause/Step/Reset & speed controls
│   ├── lib/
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

Open the **SQL Editor** in your Supabase dashboard and run the contents of [`supabase/schema.sql`](supabase/schema.sql). This creates:
- `public.stocks` and `public.candles` tables with composite lookup indexes
- Read-only Row Level Security (RLS) policies for `anon` and `authenticated` roles
- The `get_available_trading_dates()` RPC function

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
- `GET /api/health` — Lightweight database check (`{ ok, stocksCount, ts }`) useful as a periodic keep-alive ping for Supabase free-tier projects.
