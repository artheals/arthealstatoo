-- ==============================================================================
-- Artist Leave / Holiday Approval Workflow on public.calendar_blocks
-- ==============================================================================

ALTER TABLE public.calendar_blocks
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS reviewed_by_staff_id uuid REFERENCES public.staff(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_note text NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'calendar_blocks_approval_status_check'
  ) THEN
    ALTER TABLE public.calendar_blocks
      ADD CONSTRAINT calendar_blocks_approval_status_check
      CHECK (approval_status IN ('approved', 'pending', 'declined'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_calendar_blocks_pending
  ON public.calendar_blocks(block_date)
  WHERE approval_status = 'pending';
