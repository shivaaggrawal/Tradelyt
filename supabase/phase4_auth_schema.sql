-- ============================================================================
-- Tradelyt: Phase 4 Schema — Google OAuth Authentication & User-Scoped Data
-- Run this in the Supabase SQL Editor after phase2_schema.sql and phase3_intraday_schema.sql.
--
-- Architecture note:
--   - Authenticated users (Google OAuth) are stored strictly by user_id.
--   - Guest mode is client-only (localStorage) — no new guest rows are written.
--   - Legacy session_id columns are made nullable to avoid breaking existing rows.
-- ============================================================================

-- 1. Add user_id column referencing auth.users on all paper trading tables
ALTER TABLE public.paper_wallets
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.paper_orders
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.paper_positions
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- 2. Replace legacy session_id-only constraints BEFORE dropping NOT NULL
-- 2a. paper_wallets: drop old UNIQUE(session_id) if present
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.paper_wallets'::regclass
      AND conname = 'paper_wallets_session_id_key'
  ) THEN
    ALTER TABLE public.paper_wallets DROP CONSTRAINT paper_wallets_session_id_key;
  END IF;
END $$;

-- 2b. paper_positions: replace any composite PK containing session_id with surrogate id PK
ALTER TABLE public.paper_positions
  ADD COLUMN IF NOT EXISTS id BIGINT GENERATED ALWAYS AS IDENTITY;

DO $$
DECLARE
  pk_name TEXT;
  pk_def TEXT;
BEGIN
  SELECT c.conname, pg_get_constraintdef(c.oid)
    INTO pk_name, pk_def
  FROM pg_constraint c
  WHERE c.conrelid = 'public.paper_positions'::regclass
    AND c.contype = 'p'
  LIMIT 1;

  IF pk_name IS NOT NULL AND pk_def ILIKE '%session_id%' THEN
    EXECUTE format('ALTER TABLE public.paper_positions DROP CONSTRAINT %I', pk_name);
    ALTER TABLE public.paper_positions ADD CONSTRAINT paper_positions_pkey PRIMARY KEY (id);
  ELSIF pk_name IS NULL THEN
    ALTER TABLE public.paper_positions ADD CONSTRAINT paper_positions_pkey PRIMARY KEY (id);
  END IF;
END $$;

-- Now safe to allow NULL session_id for authenticated user rows
ALTER TABLE public.paper_wallets
  ALTER COLUMN session_id DROP NOT NULL;

ALTER TABLE public.paper_orders
  ALTER COLUMN session_id DROP NOT NULL;

ALTER TABLE public.paper_positions
  ALTER COLUMN session_id DROP NOT NULL;

-- 3. Partial unique indexes & lookup indexes scoped to authenticated users
CREATE UNIQUE INDEX IF NOT EXISTS uq_paper_wallets_user_id
  ON public.paper_wallets (user_id)
  WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_paper_positions_user_symbol_product
  ON public.paper_positions (user_id, symbol, product_type)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_paper_wallets_user_id
  ON public.paper_wallets (user_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_paper_orders_user_id
  ON public.paper_orders (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_paper_positions_user_id
  ON public.paper_positions (user_id)
  WHERE user_id IS NOT NULL;

-- 4. Row Level Security (RLS): SELECT-only for authenticated users; writes strictly server-side
ALTER TABLE public.paper_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paper_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paper_positions ENABLE ROW LEVEL SECURITY;

-- Ensure authenticated users only have SELECT (no direct browser INSERT/UPDATE/DELETE)
REVOKE INSERT, UPDATE, DELETE ON public.paper_wallets, public.paper_orders, public.paper_positions FROM anon, authenticated;
GRANT SELECT ON public.paper_wallets, public.paper_orders, public.paper_positions TO authenticated;
GRANT ALL ON public.paper_wallets, public.paper_orders, public.paper_positions TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'paper_wallets' AND policyname = 'Users can view own wallet'
  ) THEN
    CREATE POLICY "Users can view own wallet"
      ON public.paper_wallets FOR SELECT
      TO authenticated
      USING ((SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'paper_orders' AND policyname = 'Users can view own orders'
  ) THEN
    CREATE POLICY "Users can view own orders"
      ON public.paper_orders FOR SELECT
      TO authenticated
      USING ((SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'paper_positions' AND policyname = 'Users can view own positions'
  ) THEN
    CREATE POLICY "Users can view own positions"
      ON public.paper_positions FOR SELECT
      TO authenticated
      USING ((SELECT auth.uid()) = user_id);
  END IF;
END $$;

-- 5. Auto-initialize a virtual wallet with ₹1,00,000.00 on first Google sign-in
CREATE OR REPLACE FUNCTION public.handle_new_user_wallet()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.paper_wallets (user_id, cash_balance)
  VALUES (NEW.id, 100000.00)
  ON CONFLICT (user_id) WHERE user_id IS NOT NULL DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_wallet ON auth.users;
CREATE TRIGGER on_auth_user_created_wallet
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_wallet();
