-- ==============================================================================
-- Staff Management Schema & Initial Seeding
-- ==============================================================================

create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  phone text default '',
  role text not null check (role in ('admin', 'artist', 'manager')) default 'artist',
  designation text default '',
  status text not null check (status in ('active', 'on_leave', 'inactive')) default 'active',
  artist_id uuid references public.artists(id) on delete set null,
  avatar_url text,
  notes text default '',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Indexes for performance
create index if not exists idx_staff_role on public.staff(role);
create index if not exists idx_staff_status on public.staff(status);
create index if not exists idx_staff_artist_id on public.staff(artist_id);

-- Enable RLS
alter table public.staff enable row level security;

-- Drop prior policies if exist
drop policy if exists "Allow public read staff" on public.staff;
drop policy if exists "Allow admin all staff" on public.staff;

-- Public read policy (allows public to verify active team members or view artist staff)
create policy "Allow public read staff" on public.staff for select using (true);

-- Authenticated Admin Policies (full access)
create policy "Allow admin all staff" on public.staff for all to authenticated using (true) with check (true);

-- ==============================================================================
-- Initial Seeding
-- ==============================================================================

-- 1. Insert Master Admin if not exists
insert into public.staff (name, email, phone, role, designation, status, avatar_url, notes)
values (
  'Master Atelier Admin',
  'admin@artheals.com',
  '+977 9800000000',
  'admin',
  'Atelier Director & Studio Lead',
  'active',
  '/images/branding/logo.svg',
  'Primary atelier administrator with master operational control.'
)
on conflict (email) do nothing;

-- 2. Link existing artists to staff table automatically
insert into public.staff (name, email, phone, role, designation, status, artist_id, avatar_url, notes)
select 
  a.name,
  lower(replace(a.name, ' ', '.')) || '@artheals.com',
  '+977 980000' || lpad((row_number() over (order by a.created_at))::text, 4, '0'),
  'artist',
  coalesce(a.specialty, 'Resident Tattoo Master'),
  'active',
  a.id,
  coalesce(a.avatar_url, '/images/artists/artist-1.png'),
  'Imported from existing Master Artist roster.'
from public.artists a
where not exists (
  select 1 from public.staff s where s.artist_id = a.id
)
on conflict (email) do nothing;
