-- ============================================================================
-- Traydelyt: Phase 2 Schema — Paper Trading (Long-Only MVP)
-- Run this in the Supabase SQL Editor to add paper trading tables.
-- ============================================================================

-- 1. Guest / Paper Wallets
CREATE TABLE IF NOT EXISTS public.paper_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT UNIQUE NOT NULL,
  cash_balance NUMERIC(14, 2) NOT NULL DEFAULT 100000.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Executed Paper Orders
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

-- 3. Open Long Positions (Long-only in Phase 2)
CREATE TABLE IF NOT EXISTS public.paper_positions (
  session_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  avg_price NUMERIC(12, 2) NOT NULL,
  PRIMARY KEY (session_id, symbol)
);

-- 4. Row Level Security (server-side service_role access only)
ALTER TABLE public.paper_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paper_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paper_positions ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.paper_wallets, public.paper_orders, public.paper_positions TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
