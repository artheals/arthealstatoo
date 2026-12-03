-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ==============================================================================
-- 1. TABLES
-- ==============================================================================

-- Studio & Site Settings (Single row configuration)
create table if not exists public.site_settings (
  id uuid primary key default gen_random_uuid(),
  studio_name text default 'Art Heals Tattoo Studio',
  tagline text default 'Tattoo Studio & Gallery — Kathmandu, Nepal. Walk-ins & Appointments.',
  phone text default '+977 9800000000',
  email text default 'Artheals.111@gmail.com',
  address text default 'Thamel, Kathmandu, Nepal',
  google_maps_url text default 'https://www.google.com/maps/place/Art+Heals.+Tattoo+and+Gallery/',
  hours text default '10:00 – 20:00 DAILY',
  open_time text default '10:00',
  close_time text default '20:00',
  is_temporarily_closed boolean default false,
  closure_reason text default '',
  closed_days text[] default '{}',
  slot_duration int default 120,
  buffer_minutes int default 30,
  max_bookings_per_slot int default 2,
  blocked_dates text[] default '{}',
  instagram text default 'https://www.instagram.com/artheals_tattooandgallery/',
  facebook text default '',
  hero_image_url text default '/images/hero/stupa.jpg',
  editorial_image_url text default '/images/healing-projects-editorial.png',
  studio_image_url text default '/images/studio/sanctuary-architectural.png',
  studio_page_interior_image_url text default '/images/hero.png',
  studio_page_workstation_image_url text default '/images/studio/sanctuary-architectural.png',
  updated_at timestamptz default now()
);

-- Categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  title text not null unique,
  sort_order int default 0,
  created_at timestamptz default now()
);

-- Artists
create table if not exists public.artists (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  specialty text not null,
  bio text default '',
  avatar_url text,
  instagram text default '',
  created_at timestamptz default now()
);

-- Artworks
create table if not exists public.artworks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text,
  style text,
  category_id uuid references public.categories(id) on delete set null,
  artist_id uuid references public.artists(id) on delete set null,
  image_url text not null,
  featured boolean default false,
  description text default '',
  created_at timestamptz default now()
);

-- Bookings
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_ref text unique not null,
  client_name text not null,
  client_email text,
  client_phone text,
  booking_source text default 'online',
  requested_date date not null,
  requested_time_slot text not null,
  preferred_artist text default 'Any Resident',
  placement text default '',
  size text default '',
  concept text default '',
  reference_image_url text,
  status text default 'pending', -- 'pending' | 'confirmed' | 'completed' | 'cancelled'
  is_archived boolean default false,
  archived_at timestamptz,
  admin_notes text default '',
  notification_log jsonb default '{}'::jsonb,
  submitted_at timestamptz default now(),
  confirmed_at timestamptz
);

-- Aftercare
create table if not exists public.aftercare (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  stage text not null,
  instructions text[] default '{}',
  warning_note text default '',
  sort_order int default 0,
  created_at timestamptz default now()
);

-- Healing Projects / Journal
create table if not exists public.healing_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text default '',
  slug text unique not null,
  cover_image_url text,
  excerpt text default '',
  content jsonb default '[]'::jsonb,
  published_at timestamptz default now()
);

-- Indexes for optimal query performance
create index if not exists idx_artworks_category on public.artworks(category_id);
create index if not exists idx_artworks_artist on public.artworks(artist_id);
create index if not exists idx_artworks_featured on public.artworks(featured);
create index if not exists idx_bookings_date on public.bookings(requested_date);
create index if not exists idx_bookings_status on public.bookings(status);
create index if not exists idx_bookings_archived on public.bookings(is_archived);

-- Seed initial site settings row if table is empty
insert into public.site_settings (studio_name)
select 'Art Heals Tattoo Studio'
where not exists (select 1 from public.site_settings);

-- ==============================================================================
-- 2. STORAGE BUCKETS
-- ==============================================================================

insert into storage.buckets (id, name, public)
values 
  ('artworks', 'artworks', true),
  ('avatars', 'avatars', true),
  ('reference-images', 'reference-images', true),
  ('site-assets', 'site-assets', true)
on conflict (id) do nothing;

-- ==============================================================================
-- 3. ROW LEVEL SECURITY (RLS)
-- ==============================================================================

alter table public.site_settings enable row level security;
alter table public.categories enable row level security;
alter table public.artists enable row level security;
alter table public.artworks enable row level security;
alter table public.bookings enable row level security;
alter table public.aftercare enable row level security;
alter table public.healing_projects enable row level security;

-- Drop existing policies if any to allow safe re-runs
drop policy if exists "Allow public read site_settings" on public.site_settings;
drop policy if exists "Allow public read categories" on public.categories;
drop policy if exists "Allow public read artists" on public.artists;
drop policy if exists "Allow public read artworks" on public.artworks;
drop policy if exists "Allow public read aftercare" on public.aftercare;
drop policy if exists "Allow public read healing_projects" on public.healing_projects;
drop policy if exists "Allow public insert bookings" on public.bookings;
drop policy if exists "Allow public check booking slots" on public.bookings;

drop policy if exists "Allow admin all site_settings" on public.site_settings;
drop policy if exists "Allow admin all categories" on public.categories;
drop policy if exists "Allow admin all artists" on public.artists;
drop policy if exists "Allow admin all artworks" on public.artworks;
drop policy if exists "Allow admin all bookings" on public.bookings;
drop policy if exists "Allow admin all aftercare" on public.aftercare;
drop policy if exists "Allow admin all healing_projects" on public.healing_projects;

-- Public Read Policies (Website visitors can view content)
create policy "Allow public read site_settings" on public.site_settings for select using (true);
create policy "Allow public read categories" on public.categories for select using (true);
create policy "Allow public read artists" on public.artists for select using (true);
create policy "Allow public read artworks" on public.artworks for select using (true);
create policy "Allow public read aftercare" on public.aftercare for select using (true);
create policy "Allow public read healing_projects" on public.healing_projects for select using (true);

-- Bookings Policies: Public can create bookings, only active slots can be queried
create policy "Allow public insert bookings" on public.bookings for insert with check (true);
create policy "Allow public check booking slots" on public.bookings for select using (is_archived = false);

-- Authenticated Admin Policies (Full Access)
create policy "Allow admin all site_settings" on public.site_settings for all to authenticated using (true) with check (true);
create policy "Allow admin all categories" on public.categories for all to authenticated using (true) with check (true);
create policy "Allow admin all artists" on public.artists for all to authenticated using (true) with check (true);
create policy "Allow admin all artworks" on public.artworks for all to authenticated using (true) with check (true);
create policy "Allow admin all bookings" on public.bookings for all to authenticated using (true) with check (true);
create policy "Allow admin all aftercare" on public.aftercare for all to authenticated using (true) with check (true);
create policy "Allow admin all healing_projects" on public.healing_projects for all to authenticated using (true) with check (true);

-- Storage Policies
drop policy if exists "Public can view storage objects" on storage.objects;
drop policy if exists "Public can upload booking references" on storage.objects;
drop policy if exists "Admin can manage all storage objects" on storage.objects;

create policy "Public can view storage objects" on storage.objects for select using (bucket_id in ('artworks', 'avatars', 'reference-images', 'site-assets'));
create policy "Public can upload booking references" on storage.objects for insert with check (bucket_id = 'reference-images');
create policy "Admin can manage all storage objects" on storage.objects for all to authenticated using (true) with check (true);
