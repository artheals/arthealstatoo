-- ==============================================================================
-- Phase 1 Studio Booking Calendar: Per-Artist Off Days, Conventions & Holidays
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.calendar_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  block_date date NOT NULL,
  scope text NOT NULL DEFAULT 'artist' CHECK (scope IN ('studio', 'artist')),
  artist_id uuid REFERENCES public.artists(id) ON DELETE CASCADE,
  artist_name text,
  block_type text NOT NULL DEFAULT 'off' CHECK (block_type IN ('off', 'holiday', 'convention', 'partial')),
  title text NOT NULL DEFAULT 'Day Off',
  notes text NOT NULL DEFAULT '',
  created_by_staff_id uuid REFERENCES public.staff(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for fast monthly calendar range queries and artist lookups
CREATE INDEX IF NOT EXISTS idx_calendar_blocks_date
  ON public.calendar_blocks(block_date);

CREATE INDEX IF NOT EXISTS idx_calendar_blocks_artist_date
  ON public.calendar_blocks(artist_id, block_date);

CREATE INDEX IF NOT EXISTS idx_calendar_blocks_scope_date
  ON public.calendar_blocks(scope, block_date);

-- Enforce Row Level Security (all reads/writes handled via server API routes using service_role)
ALTER TABLE public.calendar_blocks ENABLE ROW LEVEL SECURITY;

-- Explicit least-privilege grants for service_role
GRANT ALL ON public.calendar_blocks TO service_role;
