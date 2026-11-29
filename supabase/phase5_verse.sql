-- Forge: Phase 5 setup (Friend Verse: groups, challenges, notifications, nudges). Safe to run more than once.

-- ---------- tables ----------
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  owner uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  creator uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  metric text not null check (metric in ('workouts', 'volume', 'active_days', 'score', 'protein_days')),
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  created_at timestamptz not null default now()
);
create table if not exists public.challenge_members (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined boolean not null default false,
  added_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,   -- who receives it
  actor uuid references auth.users (id) on delete cascade,              -- who caused it
  kind text not null,
  ref text,
  body text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_user on public.notifications (user_id, created_at desc);

-- ---------- helper checks (run with definer rights so policies do not recurse) ----------
create or replace function public.is_group_member(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m where m.group_id = g and m.user_id = (select auth.uid()));
$$;
create or replace function public.is_group_owner(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.groups x where x.id = g and x.owner = (select auth.uid()));
$$;
create or replace function public.is_challenge_member(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.challenge_members m where m.challenge_id = c and m.user_id = (select auth.uid()));
$$;
create or replace function public.is_challenge_creator(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.challenges x where x.id = c and x.creator = (select auth.uid()));
$$;
-- True when the caller and `owner` are in the same group, or have both joined the same challenge.
create or replace function public.shares_circle(owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members a join public.group_members b on a.group_id = b.group_id
    where a.user_id = (select auth.uid()) and b.user_id = owner
  ) or exists (
    select 1 from public.challenge_members a join public.challenge_members b on a.challenge_id = b.challenge_id
    where a.user_id = (select auth.uid()) and a.joined and b.user_id = owner and b.joined
  );
$$;
-- Friends, group mates and challenge rivals can read the sections a person shares.
create or replace function public.can_view(owner uuid, sec text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (
    exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.requester = (select auth.uid()) and f.addressee = owner)
          or (f.addressee = (select auth.uid()) and f.requester = owner))
    ) or public.shares_circle(owner)
  )
  and (
    sec in ('profile', 'training')
    or (sec = 'food' and coalesce((select p.share_food from public.profiles p where p.id = owner), false))
    or (sec = 'body' and coalesce((select p.share_body from public.profiles p where p.id = owner), false))
  );
$$;
do $$ declare f text; begin
  foreach f in array array['is_group_member(uuid)', 'is_group_owner(uuid)', 'is_challenge_member(uuid)', 'is_challenge_creator(uuid)', 'shares_circle(uuid)', 'can_view(uuid, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------- access rules ----------
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_members enable row level security;
alter table public.notifications enable row level security;
revoke all on public.groups, public.group_members, public.challenges, public.challenge_members, public.notifications from anon, authenticated;
grant select, insert, delete on public.groups, public.group_members, public.challenges, public.challenge_members to authenticated;
grant update (name) on public.groups to authenticated;
grant update (joined) on public.challenge_members to authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

drop policy if exists "groups read" on public.groups;
create policy "groups read" on public.groups for select to authenticated using (owner = (select auth.uid()) or public.is_group_member(id));
drop policy if exists "groups create" on public.groups;
create policy "groups create" on public.groups for insert to authenticated with check (owner = (select auth.uid()));
drop policy if exists "groups rename" on public.groups;
create policy "groups rename" on public.groups for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
drop policy if exists "groups delete" on public.groups;
create policy "groups delete" on public.groups for delete to authenticated using (owner = (select auth.uid()));

drop policy if exists "group_members read" on public.group_members;
create policy "group_members read" on public.group_members for select to authenticated using (public.is_group_member(group_id) or public.is_group_owner(group_id));
-- Only the group's owner adds people, and only themselves or their own friends.
drop policy if exists "group_members add" on public.group_members;
create policy "group_members add" on public.group_members for insert to authenticated with check (public.is_group_owner(group_id) and public.is_friend_or_self(user_id));
drop policy if exists "group_members remove" on public.group_members;
create policy "group_members remove" on public.group_members for delete to authenticated using (user_id = (select auth.uid()) or public.is_group_owner(group_id));

drop policy if exists "challenges read" on public.challenges;
create policy "challenges read" on public.challenges for select to authenticated using (creator = (select auth.uid()) or public.is_challenge_member(id));
drop policy if exists "challenges create" on public.challenges;
create policy "challenges create" on public.challenges for insert to authenticated with check (creator = (select auth.uid()));
drop policy if exists "challenges delete" on public.challenges;
create policy "challenges delete" on public.challenges for delete to authenticated using (creator = (select auth.uid()));

drop policy if exists "challenge_members read" on public.challenge_members;
create policy "challenge_members read" on public.challenge_members for select to authenticated using (public.is_challenge_member(challenge_id) or public.is_challenge_creator(challenge_id));
-- The creator invites themselves (already joined) or friends (who must accept).
drop policy if exists "challenge_members invite" on public.challenge_members;
create policy "challenge_members invite" on public.challenge_members for insert to authenticated
  with check (public.is_challenge_creator(challenge_id) and public.is_friend_or_self(user_id) and (user_id = (select auth.uid()) or joined = false));
drop policy if exists "challenge_members join" on public.challenge_members;
create policy "challenge_members join" on public.challenge_members for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "challenge_members leave" on public.challenge_members;
create policy "challenge_members leave" on public.challenge_members for delete to authenticated using (user_id = (select auth.uid()) or public.is_challenge_creator(challenge_id));

-- Notifications are written only by the database (triggers below); people read and clear their own.
drop policy if exists "notifications read own" on public.notifications;
create policy "notifications read own" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "notifications mark read" on public.notifications;
create policy "notifications mark read" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "notifications clear own" on public.notifications;
create policy "notifications clear own" on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

-- ---------- notifications written by triggers ----------
create or replace function public.notify_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  if tg_table_name = 'friendships' then
    if tg_op = 'INSERT' then
      insert into public.notifications (user_id, actor, kind) values (new.addressee, new.requester, 'request');
    elsif new.status = 'accepted' and old.status <> 'accepted' then
      insert into public.notifications (user_id, actor, kind) values (new.requester, new.addressee, 'accepted');
    end if;
  elsif tg_table_name = 'likes' then
    if new.owner <> new.user_id then
      insert into public.notifications (user_id, actor, kind, ref) values (new.owner, new.user_id, 'like', new.workout_id);
    end if;
  elsif tg_table_name = 'comments' then
    if new.owner <> new.user_id then
      insert into public.notifications (user_id, actor, kind, ref, body) values (new.owner, new.user_id, 'comment', new.workout_id, left(new.body, 90));
    end if;
  elsif tg_table_name = 'group_members' then
    select g.name into t from public.groups g where g.id = new.group_id;
    if new.user_id <> (select g.owner from public.groups g where g.id = new.group_id) then
      insert into public.notifications (user_id, actor, kind, ref, body)
        values (new.user_id, (select g.owner from public.groups g where g.id = new.group_id), 'group', new.group_id::text, t);
    end if;
  elsif tg_table_name = 'challenge_members' then
    select c.title into t from public.challenges c where c.id = new.challenge_id;
    if tg_op = 'INSERT' then
      if new.user_id <> (select c.creator from public.challenges c where c.id = new.challenge_id) then
        insert into public.notifications (user_id, actor, kind, ref, body)
          values (new.user_id, (select c.creator from public.challenges c where c.id = new.challenge_id), 'challenge', new.challenge_id::text, t);
      end if;
    elsif new.joined and not old.joined then
      insert into public.notifications (user_id, actor, kind, ref, body)
        values ((select c.creator from public.challenges c where c.id = new.challenge_id), new.user_id, 'joined', new.challenge_id::text, t);
    end if;
  end if;
  return new;
end $$;
revoke all on function public.notify_event() from public, anon, authenticated;

drop trigger if exists notify_friendships_ins on public.friendships;
create trigger notify_friendships_ins after insert on public.friendships for each row execute function public.notify_event();
drop trigger if exists notify_friendships_upd on public.friendships;
create trigger notify_friendships_upd after update on public.friendships for each row execute function public.notify_event();
drop trigger if exists notify_likes on public.likes;
create trigger notify_likes after insert on public.likes for each row execute function public.notify_event();
drop trigger if exists notify_comments on public.comments;
create trigger notify_comments after insert on public.comments for each row execute function public.notify_event();
drop trigger if exists notify_group_members on public.group_members;
create trigger notify_group_members after insert on public.group_members for each row execute function public.notify_event();
drop trigger if exists notify_challenge_members_ins on public.challenge_members;
create trigger notify_challenge_members_ins after insert on public.challenge_members for each row execute function public.notify_event();
drop trigger if exists notify_challenge_members_upd on public.challenge_members;
create trigger notify_challenge_members_upd after update on public.challenge_members for each row execute function public.notify_event();

-- A nudge: "go train". Friends only, and at most one per friend every 3 hours.
create or replace function public.nudge(target uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if target = (select auth.uid()) or not public.is_friend_or_self(target) then
    return 'not_friends';
  end if;
  if exists (select 1 from public.notifications n where n.user_id = target and n.actor = (select auth.uid()) and n.kind = 'nudge' and n.created_at > now() - interval '3 hours') then
    return 'too_soon';
  end if;
  insert into public.notifications (user_id, actor, kind) values (target, (select auth.uid()), 'nudge');
  return 'sent';
end $$;
revoke all on function public.nudge(uuid) from public, anon;
grant execute on function public.nudge(uuid) to authenticated;

-- Let the app receive new notifications live.
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; when undefined_object then null;
end $$;
