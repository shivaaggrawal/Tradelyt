# Implementation Plan: Indian Stock Market Paper Trading & Replay Platform

This plan breaks down the implementation of the NSE Market Replay & Paper Trading platform into **Phase 1 (MVP: Historical Charts & Market Replay)** and **Phase 2 (Paper Trading Overlay & Chart Markers)**, structured in build order with actionable checklists.

---

## Phase 1: MVP — Historical Charts & Market Replay

### Step 1.1: Project Setup & Base UI Shell
Initialize the Next.js App Router project with TypeScript, `pnpm`, charting/icon dependencies, and required legal/educational disclosures.

- [x] **Initialize Next.js + TypeScript app** in `d:\Development\Projects\Traydelyt` using `pnpm create next-app` (App Router, TypeScript, Tailwind CSS, ESLint, `src/` directory).
- [x] **Install core dependencies** via `pnpm add`:
  - `lightweight-charts` (TradingView Lightweight Charts, Apache 2.0)
  - `lucide-react` (UI icons)
  - `@supabase/supabase-js` (Supabase client)
- [x] **Configure environment variables**:
  - Create `.env.example` and `.env.local` (gitignored) with:
    - `NEXT_PUBLIC_SUPABASE_URL`
    - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
    - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
- [x] **Add required attribution & disclaimer**:
  - Include a persistent, clear UI disclaimer stating that all market data is historical/simulated for educational purposes only.
  - Include the required TradingView Lightweight Charts attribution link in the footer/chart area.

---

### Step 1.2: Supabase Schema, RLS & Keep-Alive
Set up the PostgreSQL tables, indexes, and security policies on Supabase's free tier (500 MB DB limit).

- [x] **Create `supabase/schema.sql`** and apply it in the Supabase SQL Editor once the project is created:
  - **`stocks` table**: `symbol` `TEXT PRIMARY KEY` (e.g., `RELIANCE.NS`, `^NSEI`), `name` `TEXT NOT NULL`, `exchange` `TEXT NOT NULL DEFAULT 'NSE'`
  - **`candles` table**:
    - `id` `BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`
    - `symbol` `TEXT NOT NULL REFERENCES stocks(symbol) ON DELETE CASCADE`
    - `timeframe` `TEXT NOT NULL CHECK (timeframe IN ('1m', '5m', '1d'))`
    - `timestamp` `BIGINT NOT NULL` (Unix seconds)
    - `trading_date` `DATE NOT NULL` (IST calendar date)
    - `open` `NUMERIC(12, 2) NOT NULL`
    - `high` `NUMERIC(12, 2) NOT NULL`
    - `low` `NUMERIC(12, 2) NOT NULL`
    - `close` `NUMERIC(12, 2) NOT NULL`
    - `volume` `BIGINT NOT NULL DEFAULT 0`
- [x] **Add constraints & indexes**:
  - `UNIQUE (symbol, timeframe, timestamp)` to prevent duplicate candles on re-seeding.
  - Composite index `idx_candles_lookup ON candles (symbol, timeframe, trading_date, timestamp)` for fast day-wise queries.
- [x] **Configure Row Level Security (RLS)**:
  - Enable RLS on `stocks` and `candles`.
  - Create public read-only `SELECT` policies for `anon` / `authenticated` roles.
  - Restrict all `INSERT` / `UPDATE` / `DELETE` operations to `service_role` (`SUPABASE_SERVICE_ROLE_KEY`).
- [x] **Set up Supabase inactivity keep-alive**:
  - Add a lightweight `GET /api/health` route (or scheduled GitHub Action / Vercel Cron every 4–5 days) that performs a minimal `SELECT 1` / `stocks` count query so the free-tier project does not pause after 7 days of inactivity.

---

### Step 1.3: Python Data Seeding Script (`scripts/seed_nse_data.py`)
Build a decoupled data ingestion script using `yfinance` so the app never hits external stock APIs on user requests.

- [x] **Create `scripts/requirements.txt`** with `yfinance`, `supabase`, `python-dotenv`, and `pandas`.
- [x] **Define initial NSE watchlist (~15–20 symbols)** in `scripts/seed_nse_data.py` (e.g., `^NSEI`, `RELIANCE.NS`, `TCS.NS`, `HDFCBANK.NS`, `INFY.NS`, `ICICIBANK.NS`, `SBIN.NS`, `BHARTIARTL.NS`, `ITC.NS`, `LT.NS`, `KOTAKBANK.NS`, `AXISBANK.NS`, `HINDUNILVR.NS`, `BAJFINANCE.NS`, `MARUTI.NS`, `SUNPHARMA.NS`).
- [x] **Implement `1d` historical fetch**:
  - Fetch 1–5 years of daily (`1d`) OHLCV data per symbol.
- [x] **Implement `1m` intraday fetch**:
  - Fetch the last ~20–30 trading days in 7–8 day chunks (respecting `yfinance` `1m` window limits; ~375 candles/stock/day).
- [x] **Normalize & sanitize data**:
  - Convert timestamps to Unix seconds (`int`).
  - Derive `trading_date` in `Asia/Kolkata` (IST) timezone (`YYYY-MM-DD`).
  - Drop NaN/invalid rows and ensure numeric types match PostgreSQL schema.
- [x] **Batch upsert into Supabase**:
  - Upsert `stocks` metadata first, then batch-upsert `candles` in chunks (e.g., 500–1,000 rows per request) using `SUPABASE_SERVICE_ROLE_KEY` with `on_conflict='symbol,timeframe,timestamp'`.
  - Keep provider logic isolated in a fetch helper so `yfinance` can be swapped for ICICIdirect Breeze API later without touching the DB schema or frontend.
- [ ] **Run and verify seed**:
  - Execute `python scripts/seed_nse_data.py` and verify row counts and date coverage in Supabase.

---

### Step 1.4: Supabase Client & Next.js API Routes
Expose fast, read-only endpoints for the frontend to load metadata and day-wise candles.

- [x] **Create `src/lib/supabase.ts`**:
  - Export public read client (`NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
  - Export server-only admin client helper (`SUPABASE_SERVICE_ROLE_KEY`, guarded against client-side import) for seeding/Phase 2 writes.
- [x] **Create `src/app/api/stocks/route.ts` (`GET /api/stocks`)**:
  - Query `stocks` ordered by symbol.
  - Query distinct valid `trading_date` values where `1m` candles exist (sorted descending), automatically skipping weekends/holidays.
  - Return `{ stocks, tradingDates }` JSON.
- [x] **Create `src/app/api/candles/route.ts` (`GET /api/candles`)**:
  - Validate query params: `symbol`, `timeframe` (`1m` | `5m` | `1d`), and `date` (required for intraday `1m`/`5m`, optional for `1d`).
  - Query `candles` filtered by `symbol`, `timeframe`, and `trading_date` (when intraday), ordered ascending by `timestamp`.
  - Return `{ candles }` JSON formatted for `lightweight-charts` (`time`, `open`, `high`, `low`, `close`, `volume`).

---

### Step 1.5: `ChartCanvas.tsx` with IST Timezone & Strict Mode Safety
Wrap TradingView Lightweight Charts in a client-only component with proper lifecycle cleanup and IST formatting.

- [x] **Create `src/components/ChartCanvas.tsx`** marked `'use client'`:
  - Import in `src/app/page.tsx` using `next/dynamic(() => import('@/components/ChartCanvas'), { ssr: false })`.
- [x] **Handle React Strict Mode & responsive sizing**:
  - Initialize `createChart(containerRef.current, ...)` inside `useEffect`.
  - Attach a `ResizeObserver` to update chart width/height on container resize.
  - Return cleanup function `() => { observer.disconnect(); chart.remove(); }` to prevent duplicate stacked charts in dev mode.
- [x] **Configure IST (`Asia/Kolkata`) timezone formatting**:
  - Format axis ticks (`localization.timeFormatter` and `timeScale.tickMarkFormatter`) for `Asia/Kolkata` (or apply the `+19800`s offset consistently) so intraday market hours render as `09:15` – `15:30` IST instead of UTC.
- [x] **Support replay updates**:
  - Expose imperative or prop-driven updates so initial load uses `series.setData(initialCandles)` and each replay tick calls `series.update(nextCandle)` smoothly without re-creating the chart.
  - Add optional volume histogram series below the candlesticks.

---

### Step 1.6: `ReplayControls.tsx` & Main Workspace (`src/app/page.tsx`)
Build the client-side replay engine and interactive workspace.

- [x] **Create `src/components/ReplayControls.tsx`**:
  - **Play / Pause** toggle button
  - **Step +1** button (advances exactly one candle when paused)
  - **Reset** button (rewinds to the start of the selected trading day)
  - **Speed selector** (`1x`, `2x`, `5x`, `10x`)
  - Progress bar / candle counter & current IST timestamp display (`09:15` -> `15:30`)
- [x] **Assemble `src/app/page.tsx`**:
  - Fetch `/api/stocks` on mount to populate the stock dropdown and valid `trading_date` selector.
  - Fetch `/api/candles` when `symbol`, `timeframe`, or `date` changes.
  - Manage client-side replay state (`allCandles`, `replayIndex`, `isPlaying`, `speed`, `currentCandle`) using a `setInterval` timer scaled by `speed`.
  - Display live OHLCV header bar for `currentCandle`.
  - Render `ChartCanvas` + `ReplayControls` + educational disclaimer & TradingView attribution.

---

## Phase 2: Paper Trading Overlay & Chart Markers

### Step 2.1: Paper Trading Schema & "Try as Guest" Session
Add persistent virtual wallets, orders, and positions without requiring user signup.

- [ ] **Create Phase 2 tables in Supabase**:
  - `paper_wallets`: `id` (`UUID PK`), `session_id` (`TEXT UNIQUE NOT NULL`), `cash_balance` (`NUMERIC(14, 2) NOT NULL DEFAULT 100000.00`), `updated_at` (`TIMESTAMPTZ DEFAULT now()`).
  - `paper_orders`: `id` (`BIGINT GENERATED ALWAYS AS IDENTITY PK`), `session_id` (`TEXT NOT NULL`), `symbol` (`TEXT NOT NULL`), `trading_date` (`DATE NOT NULL`), `side` (`TEXT CHECK (side IN ('BUY', 'SELL'))`), `quantity` (`INTEGER NOT NULL CHECK (quantity > 0)`), `price` (`NUMERIC(12, 2) NOT NULL`), `candle_timestamp` (`BIGINT NOT NULL`), `created_at` (`TIMESTAMPTZ DEFAULT now()`).
  - `paper_positions`: `session_id` (`TEXT NOT NULL`), `symbol` (`TEXT NOT NULL`), `quantity` (`INTEGER NOT NULL`), `avg_price` (`NUMERIC(12, 2) NOT NULL`), `PRIMARY KEY (session_id, symbol)`.
- [ ] **Enable RLS on paper trading tables**:
  - Keep `paper_wallets`, `paper_orders`, and `paper_positions` accessible only via server-side Next.js API routes using `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] **Implement "Try as Guest" session helper**:
  - Generate a UUID `session_id` on first visit and persist it in `localStorage` (e.g., `traydelyt_guest_session_id`), sending it in API requests so anyone can test immediately without login.

---

### Step 2.2: Paper Trading API Routes
Create server-side endpoints to manage virtual cash, execute orders, and track positions.

- [ ] **Create `GET /api/paper/portfolio`** (`src/app/api/paper/portfolio/route.ts`):
  - Accept `sessionId`. If no wallet exists for `sessionId`, auto-create one with `cash_balance = 100000.00`.
  - Return `{ wallet, positions, orders }`.
- [ ] **Create `POST /api/paper/orders`** (`src/app/api/paper/orders/route.ts`):
  - Validate payload (`sessionId`, `symbol`, `tradingDate`, `side`, `quantity`, `price`, `candleTimestamp`).
  - **Long-only rules (no short selling in Phase 2):**
    - For `BUY`: verify `buy_cost <= cash_balance` (`quantity * price <= cash_balance`), deduct cash, and upsert `paper_positions` with new weighted average buy price.
    - For `SELL`: verify an open long position exists and `sell_quantity <= held_quantity`, credit `quantity * price` to `cash_balance`, calculate realized P&L, and reduce or delete the `paper_positions` row.
  - Insert executed trade into `paper_orders` and return updated `{ wallet, position, order }`.
  - *(Note: Intraday short selling will be added as a Phase 3 enhancement.)*
- [ ] **Create `POST /api/paper/reset`** (`src/app/api/paper/reset/route.ts`):
  - Reset guest `cash_balance` back to `100000.00`, clear `paper_positions` and `paper_orders` for that `session_id`.

---

### Step 2.3: `OrderPanel.tsx` & Live P&L Engine
Build the trading interface overlay/sidebar that reacts to every replayed candle tick.

- [ ] **Create `src/components/OrderPanel.tsx`**:
  - Display current execution price (`currentCandle.close`), virtual Cash Balance (₹1,00,000 starting), Realized P&L, and live **Unrealized P&L**.
  - **Market Order tab**: Quantity input (with quick presets like `1`, `10`, `25`, `50`), **Buy** and **Sell** buttons.
  - **Limit / Stop-Loss tab**: Target price input + pending orders list; on every new `currentCandle` tick, evaluate `currentCandle.low <= targetPrice <= currentCandle.high` and auto-trigger execution.
  - **Positions & Order History tabs**: Show open positions (`symbol`, `qty`, `avg_price`, live `Unrealized P&L = (currentCandle.close - avg_price) * quantity`) and executed `paper_orders` log.
- [ ] **Wire `OrderPanel` into `src/app/page.tsx`**:
  - Pass `currentCandle`, `symbol`, `tradingDate`, and `sessionId` to `OrderPanel`.
  - Recalculate Unrealized P&L in real time on every replay tick.

---

### Step 2.4: Buy (`B`) & Sell (`S`) Chart Markers
Plot executed paper trades directly onto the replayed candlesticks.

- [ ] **Pass executed orders for the active `symbol` & `trading_date` into `ChartCanvas.tsx`**.
- [ ] **Render series markers on `ChartCanvas.tsx`**:
  - Map each `paper_order` to a TradingView marker (`time: order.candle_timestamp`, `position: 'belowBar'` / `'aboveBar'`, `color: '#22c55e'` / `'#ef4444'`, `shape: 'arrowUp'` / `'arrowDown'`, `text: 'B'` / `'S'`).
  - Use `createSeriesMarkers(candlestickSeries, markers)` (for `lightweight-charts` v5+) or `candlestickSeries.setMarkers(markers)` (for v4) depending on the installed version.
- [ ] **Sync markers with replay state**:
  - Update markers immediately when an order executes.
  - Filter/re-sync markers when switching symbols, changing dates, or resetting the replay/portfolio.

---

## Verification & Deployment Checklist
- [x] Run `pnpm tsc --noEmit` (passed) and `pnpm lint` (pending).
- [x] Run `pnpm build` (`next build --webpack`) to verify production SSR/client bundle (ensuring `ChartCanvas` does not break SSR).
- [ ] Smoke-test locally: select stock & date -> Play/Pause/Step/Speed -> execute Market & Limit Buy/Sell -> verify `B`/`S` markers, cash balance, weighted avg price, and Unrealized P&L.
- [ ] Deploy to Vercel, configure Supabase environment variables, and verify the live shareable URL works 24/7 in Guest mode.
