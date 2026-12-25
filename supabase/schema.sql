-- ============================================================================
-- Traydelyt: Indian Stock Market (NSE) Paper Trading & Replay Platform
-- Phase 1 Schema: stocks, candles, indexes, RLS, and date helper RPC
-- ============================================================================

-- 1. Stocks metadata table
CREATE TABLE IF NOT EXISTS public.stocks (
  symbol TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  exchange TEXT NOT NULL DEFAULT 'NSE'
);

-- 2. Historical OHLCV candles table
CREATE TABLE IF NOT EXISTS public.candles (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  symbol TEXT NOT NULL REFERENCES public.stocks(symbol) ON DELETE CASCADE,
  timeframe TEXT NOT NULL CHECK (timeframe IN ('1m', '5m', '1d')),
  timestamp BIGINT NOT NULL, -- Unix seconds (UTC)
  trading_date DATE NOT NULL, -- IST calendar date (YYYY-MM-DD)
  open NUMERIC(12, 2) NOT NULL,
  high NUMERIC(12, 2) NOT NULL,
  low NUMERIC(12, 2) NOT NULL,
  close NUMERIC(12, 2) NOT NULL,
  volume BIGINT NOT NULL DEFAULT 0,
  CONSTRAINT candles_symbol_timeframe_timestamp_key UNIQUE (symbol, timeframe, timestamp)
);

-- Composite index for fast day-wise lookups
CREATE INDEX IF NOT EXISTS idx_candles_lookup
  ON public.candles (symbol, timeframe, trading_date, timestamp);

-- 3. Row Level Security (RLS)
ALTER TABLE public.stocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.candles ENABLE ROW LEVEL SECURITY;

-- Public read-only access for anon and authenticated clients
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'stocks' AND policyname = 'Public read access on stocks'
  ) THEN
    CREATE POLICY "Public read access on stocks"
      ON public.stocks FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'candles' AND policyname = 'Public read access on candles'
  ) THEN
    CREATE POLICY "Public read access on candles"
      ON public.candles FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END $$;

-- 4. Fast RPC to fetch distinct trading dates available for 1m replay
CREATE OR REPLACE FUNCTION public.get_available_trading_dates()
RETURNS TABLE (trading_date DATE)
LANGUAGE sql
STABLE
AS $$
  SELECT DISTINCT c.trading_date
  FROM public.candles c
  WHERE c.timeframe = '1m'
  ORDER BY c.trading_date DESC;
$$;

-- 5. Explicit role grants (required on newer Supabase projects)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.stocks, public.candles TO anon, authenticated;
GRANT ALL ON public.stocks, public.candles TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION public.get_available_trading_dates() TO anon, authenticated, service_role;


-- ============================================================================
-- Phase 2: Paper Trading Tables (Long-Only MVP)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.paper_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT UNIQUE NOT NULL,
  cash_balance NUMERIC(14, 2) NOT NULL DEFAULT 100000.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.paper_orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  trading_date DATE NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  price NUMERIC(12, 2) NOT NULL,
  candle_timestamp BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_paper_orders_session
  ON public.paper_orders (session_id, symbol, trading_date, candle_timestamp);

CREATE TABLE IF NOT EXISTS public.paper_positions (
  session_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  avg_price NUMERIC(12, 2) NOT NULL,
  PRIMARY KEY (session_id, symbol)
);

ALTER TABLE public.paper_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paper_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paper_positions ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.paper_wallets, public.paper_orders, public.paper_positions TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
