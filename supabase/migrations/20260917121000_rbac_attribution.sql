-- ==============================================================================
-- Add Booking Attribution (referred_by_name & referred_by_email)
-- ==============================================================================

alter table public.bookings 
add column if not exists referred_by_name text,
add column if not exists referred_by_email text;

-- Index for fast grouping and filtering in analytics & payroll
create index if not exists idx_bookings_referred_by_email on public.bookings(referred_by_email);
create index if not exists idx_bookings_referred_by_name on public.bookings(referred_by_name);
