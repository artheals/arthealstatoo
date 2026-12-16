-- Add configurable Homepage Selected Works limit (6, 9, 10, or 12) to site_settings
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS selected_works_limit integer NOT NULL DEFAULT 10;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'site_settings_selected_works_limit_check'
  ) THEN
    ALTER TABLE public.site_settings
      ADD CONSTRAINT site_settings_selected_works_limit_check
      CHECK (selected_works_limit IN (6, 9, 10, 12));
  END IF;
END $$;
