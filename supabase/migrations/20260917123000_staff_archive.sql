-- ==============================================================================
-- Add Staff Archive Fields (is_archived & archived_at)
-- ==============================================================================

alter table public.staff 
add column if not exists is_archived boolean default false,
add column if not exists archived_at timestamptz default null;

-- Index for fast filtering between active and archived staff
create index if not exists idx_staff_is_archived on public.staff(is_archived);
