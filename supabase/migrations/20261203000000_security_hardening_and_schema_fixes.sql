-- ==============================================================================
-- Security Hardening, Durable Staff/Auth Linking, Health Notes & Strict RLS
-- ==============================================================================

-- 1. Link staff rows durably to Supabase Auth users
alter table public.staff
  add column if not exists auth_user_id uuid unique references auth.users(id) on delete set null;

create index if not exists idx_staff_auth_user_id on public.staff(auth_user_id);

-- Enforce non-null boolean flags to avoid 3-valued NULL checks
update public.staff set is_archived = false where is_archived is null;
alter table public.staff
  alter column is_archived set default false,
  alter column is_archived set not null;

-- 2. Add durable referral FK + client health notes on bookings
alter table public.bookings
  add column if not exists referred_by_staff_id uuid references public.staff(id) on delete set null,
  add column if not exists health_notes text default '';

update public.bookings set is_archived = false where is_archived is null;
alter table public.bookings
  alter column is_archived set default false,
  alter column is_archived set not null;

create index if not exists idx_bookings_referred_by_staff_id on public.bookings(referred_by_staff_id);
create index if not exists idx_bookings_referred_by_email_lower on public.bookings(lower(referred_by_email));

-- Backfill referred_by_staff_id from existing normalized emails
update public.bookings b
set referred_by_staff_id = s.id
from public.staff s
where b.referred_by_staff_id is null
  and b.referred_by_email is not null
  and lower(b.referred_by_email) = lower(s.email);

-- 3. Drop overly permissive anon & authenticated RLS policies
-- All write operations and public booking lookups/inserts go through server API routes
-- backed by service_role with strict validation and RBAC checks.
drop policy if exists "Allow public insert bookings" on public.bookings;
drop policy if exists "Allow public check booking slots" on public.bookings;
drop policy if exists "Allow public read staff" on public.staff;

drop policy if exists "Allow admin all site_settings" on public.site_settings;
drop policy if exists "Allow admin all categories" on public.categories;
drop policy if exists "Allow admin all artists" on public.artists;
drop policy if exists "Allow admin all artworks" on public.artworks;
drop policy if exists "Allow admin all bookings" on public.bookings;
drop policy if exists "Allow admin all aftercare" on public.aftercare;
drop policy if exists "Allow admin all healing_projects" on public.healing_projects;
drop policy if exists "Allow admin all staff" on public.staff;

drop policy if exists "Public can upload booking references" on storage.objects;
drop policy if exists "Admin can manage all storage objects" on storage.objects;

-- 4. Least-privilege authenticated read policies using server-managed app_metadata
-- (Never trust user_metadata in RLS; wrap auth functions in SELECT for initPlan caching.)
drop policy if exists "Allow admin manager read bookings" on public.bookings;
create policy "Allow admin manager read bookings" on public.bookings
  for select
  to authenticated
  using (
    (((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('admin', 'manager'))
  );

drop policy if exists "Allow staff read own profile" on public.staff;
create policy "Allow staff read own profile" on public.staff
  for select
  to authenticated
  using (
    auth_user_id = (select auth.uid())
    or (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  );
