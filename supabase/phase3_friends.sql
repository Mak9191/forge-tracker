-- Forge: Phase 3 setup (friends). Run after schema.sql. Safe to run more than once.

-- Privacy switches: what a person lets their friends see.
alter table public.profiles add column if not exists share_food boolean not null default true;
alter table public.profiles add column if not exists share_body boolean not null default true;

-- A friend request, which becomes a friendship once the other person accepts.
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester <> addressee)
);
-- Only one row per pair of people, whichever way round the request was sent.
create unique index if not exists friendships_pair
  on public.friendships (least(requester, addressee), greatest(requester, addressee));

alter table public.friendships enable row level security;

-- Signed-in people may read, send and delete their own requests, and change only the status.
revoke all on public.friendships from anon, authenticated;
grant select, insert, delete on public.friendships to authenticated;
grant update (status) on public.friendships to authenticated;
revoke all on public.profiles from anon;
revoke all on public.user_data from anon;

drop policy if exists "friendships visible to both people" on public.friendships;
create policy "friendships visible to both people" on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (requester, addressee));

-- You can only send a request as yourself, and it always starts as pending.
drop policy if exists "friendships send request" on public.friendships;
create policy "friendships send request" on public.friendships
  for insert to authenticated
  with check (requester = (select auth.uid()) and status = 'pending');

-- Only the person who received a request can accept it.
drop policy if exists "friendships accept" on public.friendships;
create policy "friendships accept" on public.friendships
  for update to authenticated
  using (addressee = (select auth.uid()) and status = 'pending')
  with check (addressee = (select auth.uid()) and status = 'accepted');

-- Either person can decline, cancel or unfriend.
drop policy if exists "friendships remove" on public.friendships;
create policy "friendships remove" on public.friendships
  for delete to authenticated
  using ((select auth.uid()) in (requester, addressee));

-- True when the caller is an accepted friend of `owner` and `owner` shares that section.
create or replace function public.can_view(owner uuid, sec text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester = (select auth.uid()) and f.addressee = owner)
        or (f.addressee = (select auth.uid()) and f.requester = owner))
  )
  and (
    sec in ('profile', 'training')
    or (sec = 'food' and coalesce((select p.share_food from public.profiles p where p.id = owner), false))
    or (sec = 'body' and coalesce((select p.share_body from public.profiles p where p.id = owner), false))
  );
$$;
revoke all on function public.can_view(uuid, text) from public, anon;
grant execute on function public.can_view(uuid, text) to authenticated;

-- Friends can read (never change) the sections a person shares.
drop policy if exists "user_data friends can read" on public.user_data;
create policy "user_data friends can read" on public.user_data
  for select to authenticated
  using (public.can_view(user_id, section));
