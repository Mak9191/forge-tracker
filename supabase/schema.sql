-- Forge: Phase 2 setup (accounts and sync).
-- Paste this whole file into Supabase > SQL Editor and press Run. Safe to run more than once.

-- Public profile: one row per account. Usernames are how friends will find each other.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '',
  created_at timestamptz not null default now()
);

-- Each person's app data, split into four sections so sharing can be controlled per section later.
create table if not exists public.user_data (
  user_id uuid not null references auth.users (id) on delete cascade,
  section text not null check (section in ('profile', 'training', 'food', 'body')),
  data jsonb not null,
  client_ts bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, section)
);

alter table public.profiles enable row level security;
alter table public.user_data enable row level security;

-- Profiles: any signed-in person can look up usernames; only the owner can create or change theirs.
drop policy if exists "profiles readable by signed-in users" on public.profiles;
create policy "profiles readable by signed-in users" on public.profiles
  for select to authenticated using (true);
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- App data: private to its owner. Friend access is added in Phase 3.
drop policy if exists "user_data owner only" on public.user_data;
create policy "user_data owner only" on public.user_data
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.user_data to authenticated;
