-- ============================================================================
-- Tradelyt: Phase 3 Schema — Intraday (MIS) Trading, Short Selling & 4x Leverage
-- Run this in the Supabase SQL Editor after phase2_schema.sql.
-- ============================================================================

-- 1. Extend paper_positions to support separate DELIVERY/INTRADAY & LONG/SHORT rows
ALTER TABLE public.paper_positions
  ADD COLUMN IF NOT EXISTS product_type TEXT NOT NULL DEFAULT 'DELIVERY'
    CHECK (product_type IN ('DELIVERY', 'INTRADAY')),
  ADD COLUMN IF NOT EXISTS direction TEXT NOT NULL DEFAULT 'LONG'
    CHECK (direction IN ('LONG', 'SHORT')),
  ADD COLUMN IF NOT EXISTS margin_used NUMERIC(14, 2) NOT NULL DEFAULT 0.00;

-- Replace primary key (session_id, symbol) -> (session_id, symbol, product_type)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.paper_positions'::regclass
      AND conname = 'paper_positions_pkey'
      AND pg_get_constraintdef(oid) NOT LIKE '%product_type%'
  ) THEN
    ALTER TABLE public.paper_positions DROP CONSTRAINT paper_positions_pkey;
    ALTER TABLE public.paper_positions
      ADD CONSTRAINT paper_positions_pkey PRIMARY KEY (session_id, symbol, product_type);
  END IF;
END $$;

-- 2. Extend paper_orders to record product mode, action label, leverage & realized PnL
ALTER TABLE public.paper_orders
  ADD COLUMN IF NOT EXISTS product_type TEXT NOT NULL DEFAULT 'DELIVERY'
    CHECK (product_type IN ('DELIVERY', 'INTRADAY')),
  ADD COLUMN IF NOT EXISTS order_action TEXT NOT NULL DEFAULT 'BUY'
    CHECK (order_action IN ('BUY', 'SELL', 'SHORT_SELL', 'SHORT_BUY')),
  ADD COLUMN IF NOT EXISTS leverage INTEGER NOT NULL DEFAULT 1
    CHECK (leverage IN (1, 4)),
  ADD COLUMN IF NOT EXISTS realized_pnl NUMERIC(14, 2) NOT NULL DEFAULT 0.00;
