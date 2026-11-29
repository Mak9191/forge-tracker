-- Forge: Phase 4 setup (activity feed: likes and comments on workouts). Safe to run more than once.

-- True when the caller is the owner or an accepted friend of the owner.
create or replace function public.is_friend_or_self(owner uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select owner = (select auth.uid()) or exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester = (select auth.uid()) and f.addressee = owner)
        or (f.addressee = (select auth.uid()) and f.requester = owner))
  );
$$;
revoke all on function public.is_friend_or_self(uuid) from public, anon;
grant execute on function public.is_friend_or_self(uuid) to authenticated;

create table if not exists public.likes (
  owner uuid not null references auth.users (id) on delete cascade,      -- whose workout
  workout_id text not null check (char_length(workout_id) <= 64),
  user_id uuid not null references auth.users (id) on delete cascade,    -- who liked it
  created_at timestamptz not null default now(),
  primary key (owner, workout_id, user_id)
);
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  workout_id text not null check (char_length(workout_id) <= 64),
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists comments_post on public.comments (owner, workout_id, created_at);

alter table public.likes enable row level security;
alter table public.comments enable row level security;
revoke all on public.likes from anon, authenticated;
revoke all on public.comments from anon, authenticated;
grant select, insert, delete on public.likes to authenticated;
grant select, insert, delete on public.comments to authenticated;

-- Only the owner and their friends can see or add likes and comments on a workout.
drop policy if exists "likes visible to owner and friends" on public.likes;
create policy "likes visible to owner and friends" on public.likes
  for select to authenticated using (public.is_friend_or_self(owner));
drop policy if exists "likes add own" on public.likes;
create policy "likes add own" on public.likes
  for insert to authenticated with check (user_id = (select auth.uid()) and public.is_friend_or_self(owner));
drop policy if exists "likes remove own" on public.likes;
create policy "likes remove own" on public.likes
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "comments visible to owner and friends" on public.comments;
create policy "comments visible to owner and friends" on public.comments
  for select to authenticated using (public.is_friend_or_self(owner));
drop policy if exists "comments add own" on public.comments;
create policy "comments add own" on public.comments
  for insert to authenticated with check (user_id = (select auth.uid()) and public.is_friend_or_self(owner));
-- You can delete your own comment, or any comment on your own workout.
drop policy if exists "comments remove" on public.comments;
create policy "comments remove" on public.comments
  for delete to authenticated using (user_id = (select auth.uid()) or owner = (select auth.uid()));
