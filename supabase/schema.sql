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

