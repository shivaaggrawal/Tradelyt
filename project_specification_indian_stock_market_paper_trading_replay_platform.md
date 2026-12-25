# Project Specification: Indian Stock Market Paper Trading & Replay Platform

## 1. Project Goal & Scope

* **Purpose:** A personal portfolio web application for Indian stock market (NSE) simulation, deployed live so anyone can test it 24/7 via a shareable link—even when the market is closed on weekends or holidays.

* **Core Features (in build order):**

  1. **Phase 1 (MVP):** Historical day-wise graphs and interactive **Market Replay** (play back past trading days minute by minute).

  2. **Phase 2:** **Paper Trading** on top of the replay engine (buy/sell at the current replayed candle price, virtual cash wallet, positions, and live realized/unrealized P&L).

  3. **Phase 3 (Future):** **Algo Trading / Backtesting** (pre-built strategies like EMA Crossover or RSI Mean Reversion run against stored historical days with trade logs and equity curves).

* **Important Constraint:** Must run entirely on **free tiers** with no paid market data licenses. Include a clear UI disclaimer that data is historical/simulated for educational purposes. Include a **"Try as Guest"** experience (no mandatory signup).

## 2. Tech Stack & Deployment

* **Framework:** Next.js (App Router) with TypeScript

* **Package Manager:** `pnpm`

* **Charting Library:** `lightweight-charts` (TradingView Lightweight Charts, free Apache 2.0 license — keep required attribution link to TradingView)

* **Icons:** `lucide-react`

* **Database:** Supabase (Free PostgreSQL tier — 500 MB DB limit, 5 GB monthly egress)

* **Data Fetching / Seeding:** Python script using `yfinance` (no API key required; fetch once and store permanently in Supabase)

* **Hosting:** Vercel (Frontend + Next.js API routes)

## 3. Data Strategy (Free & 24/7 Reliable)

* Do **not** fetch from external stock APIs on every user request. Pre-fetch historical OHLCV candles in batches via a Python script and store them in Supabase PostgreSQL.

* **Initial Stock List:** Start with \~15–20 popular NSE symbols (e.g., `RELIANCE.NS`, `TCS.NS`, `HDFCBANK.NS`, `INFY.NS`, `^NSEI` for NIFTY 50).

* **Data Depth (staying comfortably within Supabase's 500 MB free limit):**

  * **Daily (`1d`) candles:** 1–5 years of history for day-wise overview graphs.

  * **Intraday (`1m`) candles:** Rolling recent archive (starting with the last \~20–30 trading days fetched via `yfinance` in 7–8 day chunks; \~375 candles per stock per day).

* **Future Upgrade Path:** Keep the app decoupled from the data provider so the Python seeding script can later be swapped to **ICICIdirect Breeze API** (up to 3 years of `1s`/`1m` history) without changing the frontend or database schema.

## 4. Database Schema (Supabase PostgreSQL)

* **`stocks`:** `symbol` (PK, e.g. `RELIANCE.NS`), `name`, `exchange` (default `'NSE'`)

* **`candles`:** `id`, `symbol` (FK), `timeframe` (`'1m'`, `'5m'`, `'1d'`), `timestamp` (Unix seconds), `trading_date` (`DATE`), `open`, `high`, `low`, `close`, `volume`

  * Unique constraint on `(symbol, timeframe, timestamp)`

  * Composite index on `(symbol, timeframe, trading_date, timestamp)` for fast day-wise lookups

* **Paper Trading Tables (Phase 2):**

  * `paper_wallets`: `id`, `session_id` (unique), `cash_balance` (default `100000.00`), `updated_at`

  * `paper_orders`: `id`, `session_id`, `symbol`, `trading_date`, `side` (`'BUY'`/`'SELL'`), `quantity`, `price`, `candle_timestamp`, `created_at`

  * `paper_positions`: `session_id`, `symbol` (composite PK), `quantity`, `avg_price`

* **Security:** Enable Row Level Security (RLS)—allow public read-only `SELECT` on `stocks` and `candles`; keep `SUPABASE_SERVICE_ROLE_KEY` strictly server-side.

## 5. End-to-End Application Flow

### Phase 1: Historical Charts & Market Replay

1. **Seed Data:** Python script fetches `1d` and `1m` OHLCV candles from `yfinance`, normalizes timestamps/dates, exports CSV or batch-inserts into Supabase.

2. **Load App Metadata:** Frontend calls `GET /api/stocks` to populate the stock selector and valid `trading_date` dropdown (skipping weekends/holidays).

3. **Fetch Selected Day:** When a user selects a stock, timeframe, and date, Frontend calls `GET /api/candles?symbol=...&timeframe=1m&date=...`. Backend queries Supabase and returns the sorted array of \~375 candles as JSON.

4. **Client-Side Replay (No WebSockets needed):**

   * Frontend loads the full day's candle array into memory and renders the initial candle(s) on TradingView Lightweight Charts.

   * A JavaScript timer (`setInterval`) feeds hidden candles one by one via `candlestickSeries.update(nextCandle)`.

   * User controls: **Play / Pause**, **Step +1**, **Reset**, and **Speed (`1x`, `2x`, `5x`, `10x`)**.

### Phase 2: Paper Trading on Replay

1. Track the current replayed candle in React state (`currentCandle`). Execution price is always `currentCandle.close`.

2. **Order Panel:** User enters quantity and clicks **Buy** or **Sell** (supports Market orders immediately; Limit/Stop-Loss checks if `low <= target <= high` on each new candle).

3. **Portfolio Calculation:**

   * Update `cash_balance`, open `paper_positions` (quantity + weighted average buy price), and record each trade in `paper_orders`.

   * Recalculate **Unrealized P&L** on every replay tick: `(currentCandle.close - avg_price) * quantity`.

   * Plot **Buy (`B`) / Sell (`S`)** series markers directly on the chart candles where trades occurred.

## 6. Suggested Folder Structure

```
src/
├── app/
│   ├── page.tsx                  # Main workspace (selector + chart + replay bar)
│   └── api/
│       ├── stocks/route.ts       # GET available stocks & valid replay dates
│       └── candles/route.ts      # GET candles by symbol, timeframe & date
├── components/
│   ├── ChartCanvas.tsx           # 'use client' TradingView Lightweight Charts wrapper
│   ├── ReplayControls.tsx        # Play / Pause / Step / Speed controls
│   └── OrderPanel.tsx            # (Phase 2) Buy/Sell paper trading & P&L panel
└── lib/
    └── supabase.ts               # Supabase client helper
scripts/
└── seed_nse_data.py              # yfinance script to fetch & seed NSE candles

```

## 7. Key Technical Requirements & Gotchas

* **Disable SSR for Charts:** Mark `ChartCanvas.tsx` as `'use client'` and import it with `next/dynamic(..., { ssr: false })` because `lightweight-charts` requires browser APIs.

* **Strict Mode Cleanup & Sizing:** Use `ResizeObserver` for responsive resizing and return `() => chart.remove()` in `useEffect` cleanup to prevent duplicate stacked charts in dev mode.

* **IST Timezone Formatting:** Adjust Unix timestamps by `+19800` seconds (+5h 30m) or use a custom `tickMarkFormatter` (`Asia/Kolkata`) so market hours display accurately as `09:15` – `15:30` IST instead of UTC.

* **Prevent Supabase Inactivity Pause:** Note that free Supabase projects pause after 7 days of inactivity; include a lightweight keep-alive plan (e.g., scheduled ping every 4–5 days).