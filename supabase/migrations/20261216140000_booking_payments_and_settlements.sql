-- ==============================================================================
-- Phase 2 Studio Booking Financials: NPR Deposits, Final Payments, Tips & Settlements
-- ==============================================================================

-- 1. Add optional NPR payment tracking columns to bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS deposit_amount integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS final_payment integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tip_amount integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'cash',
  ADD COLUMN IF NOT EXISTS deposit_status text NOT NULL DEFAULT 'unpaid';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_deposit_amount_nonneg'
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_deposit_amount_nonneg CHECK (deposit_amount >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_final_payment_nonneg'
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_final_payment_nonneg CHECK (final_payment >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_tip_amount_nonneg'
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_tip_amount_nonneg CHECK (tip_amount >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_payment_method_check'
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_payment_method_check
      CHECK (payment_method IN ('cash', 'esewa', 'fonepay', 'bank', 'card', 'mixed'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_deposit_status_check'
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_deposit_status_check
      CHECK (deposit_status IN ('unpaid', 'paid', 'forfeited', 'refunded'));
  END IF;
END $$;

-- 2. Monthly artist advances, studio tab deductions (e.g. cafe/khaja), and bonuses
CREATE TABLE IF NOT EXISTS public.artist_settlement_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_month text NOT NULL CHECK (entry_month ~ '^\d{4}-\d{2}$'),
  artist_name text NOT NULL,
  entry_type text NOT NULL CHECK (entry_type IN ('advance', 'deduction', 'bonus')),
  label text NOT NULL,
  amount integer NOT NULL CHECK (amount >= 0),
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text NOT NULL DEFAULT '',
  created_by_staff_id uuid REFERENCES public.staff(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_settlement_entries_month_artist
  ON public.artist_settlement_entries(entry_month, lower(artist_name));

ALTER TABLE public.artist_settlement_entries ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.artist_settlement_entries TO service_role;
