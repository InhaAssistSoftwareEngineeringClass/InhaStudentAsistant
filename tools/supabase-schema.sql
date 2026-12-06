-- InhaAssist accounts: database, rules and photo storage for the team's Supabase project.
-- Run it once in Supabase → SQL Editor (it can be run again safely). Setup: docs/ACCOUNTS_SETUP.md
--
-- Who can do what (enforced here, whatever the app sends):
--   everyone           reads posts, replies and the names on them
--   Inha accounts      (…@inha.edu, …@inha.ac.kr, signed in with Google) write a profile, post,
--                      reply and upload photos into their own folder
--   the author         edits or deletes their own posts and replies
--   any signed-in user reports a post once; 3 reports hide it until the team checks
--   each user          reads and writes only their own synced data (classes, deadlines, ...),
--                      and can delete their account with everything in it
--   team admins        (table public.admins) delete any post or reply
--   per account a day  at most 10 posts, 50 replies and 30 photos (against spam)

-- ---------- Helpers ----------
-- An Inha address that Google has confirmed (signed in with Google, not a typed email).
create or replace function public.is_inha() returns boolean
language sql stable as $$
  select coalesce(lower(auth.jwt() ->> 'email') ~ '@(inha\.edu|inha\.ac\.kr)$', false)
     and coalesce(auth.jwt() -> 'app_metadata' ->> 'provider' = 'google'
                  or (auth.jwt() -> 'app_metadata' -> 'providers') ? 'google', false)
$$;

create table if not exists public.admins (email text primary key);
alter table public.admins enable row level security;  -- no policies: edit it in the dashboard only

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where email = lower(auth.jwt() ->> 'email'))
$$;

-- ---------- Tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 2 and 30),
  major text not null default '' check (char_length(major) <= 40),
  country text not null default '' check (char_length(country) <= 40),
  languages text not null default '' check (char_length(languages) <= 60),
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category text not null check (category in ('housing', 'question', 'lost', 'event', 'other')),
  title text not null check (char_length(title) between 4 and 80),
  body text not null check (char_length(body) between 10 and 1000),
  contact text not null default '' check (char_length(contact) <= 100),
  photos text[] not null default '{}' check (cardinality(photos) <= 3),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index if not exists posts_created_at on public.posts (created_at desc);

create table if not exists public.replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  body text not null check (char_length(body) between 2 and 500),
  created_at timestamptz not null default now()
);
create index if not exists replies_post on public.replies (post_id, created_at);

create table if not exists public.reports (
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.user_data (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null default '{}',
  at jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create or replace function public.report_count(pid uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.reports where post_id = pid
$$;

-- "Delete my account" in the app: removes the sign-in and, through "on delete cascade", the
-- profile, posts, replies, reports and synced data. (The app deletes the photo files first.)
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- Daily limits against spam (per account, last 24 hours) ----------
-- 10 posts, 50 replies, 30 photos. The message is shown in the app as it is.
create or replace function public.limit_posts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.posts where user_id = new.user_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Daily limit: up to 10 posts a day. Try again tomorrow.';
  end if;
  return new;
end $$;
drop trigger if exists posts_daily_limit on public.posts;
create trigger posts_daily_limit before insert on public.posts for each row execute function public.limit_posts();

create or replace function public.limit_replies() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.replies where user_id = new.user_id and created_at > now() - interval '1 day') >= 50 then
    raise exception 'Daily limit: up to 50 replies a day. Try again tomorrow.';
  end if;
  return new;
end $$;
drop trigger if exists replies_daily_limit on public.replies;
create trigger replies_daily_limit before insert on public.replies for each row execute function public.limit_replies();

create or replace function public.photos_today() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from storage.objects
  where bucket_id = 'post-photos' and (storage.foldername(name))[1] = auth.uid()::text
    and created_at > now() - interval '1 day'
$$;
revoke execute on function public.photos_today() from public, anon;
grant execute on function public.photos_today() to authenticated;

-- ---------- What the app reads ----------
create or replace view public.board_posts with (security_invoker = true) as
  select p.id, p.user_id, p.category, p.title, p.body, p.contact, p.photos, p.created_at, p.edited_at,
         pr.name, pr.major, pr.country, pr.languages,
         (select count(*) from public.replies r where r.post_id = p.id)::int as reply_count
  from public.posts p
  left join public.profiles pr on pr.id = p.user_id
  where public.report_count(p.id) < 3;

create or replace view public.board_replies with (security_invoker = true) as
  select r.id, r.post_id, r.user_id, r.body, r.created_at, pr.name, pr.major, pr.country
  from public.replies r
  left join public.profiles pr on pr.id = r.user_id;

-- ---------- Rules (row level security) ----------
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.replies enable row level security;
alter table public.reports enable row level security;
alter table public.user_data enable row level security;

drop policy if exists "profiles: everyone reads" on public.profiles;
create policy "profiles: everyone reads" on public.profiles for select using (true);
drop policy if exists "profiles: Inha users write their own" on public.profiles;
create policy "profiles: Inha users write their own" on public.profiles for insert to authenticated
  with check (id = auth.uid() and public.is_inha());
drop policy if exists "profiles: Inha users update their own" on public.profiles;
create policy "profiles: Inha users update their own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid() and public.is_inha());

drop policy if exists "posts: everyone reads" on public.posts;
create policy "posts: everyone reads" on public.posts for select using (true);
drop policy if exists "posts: Inha users with a profile post" on public.posts;
create policy "posts: Inha users with a profile post" on public.posts for insert to authenticated
  with check (user_id = auth.uid() and public.is_inha()
              and exists (select 1 from public.profiles where id = auth.uid()));
drop policy if exists "posts: authors edit" on public.posts;
create policy "posts: authors edit" on public.posts for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_inha());
drop policy if exists "posts: authors and admins delete" on public.posts;
create policy "posts: authors and admins delete" on public.posts for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "replies: everyone reads" on public.replies;
create policy "replies: everyone reads" on public.replies for select using (true);
drop policy if exists "replies: Inha users with a profile reply" on public.replies;
create policy "replies: Inha users with a profile reply" on public.replies for insert to authenticated
  with check (user_id = auth.uid() and public.is_inha()
              and exists (select 1 from public.profiles where id = auth.uid()));
drop policy if exists "replies: authors and admins delete" on public.replies;
create policy "replies: authors and admins delete" on public.replies for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "reports: signed-in users report once" on public.reports;
create policy "reports: signed-in users report once" on public.reports for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists "reports: users see their own" on public.reports;
create policy "reports: users see their own" on public.reports for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "user_data: only the owner" on public.user_data;
create policy "user_data: only the owner" on public.user_data for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Explicit, so the script also works when "Grant API access to new tables automatically" is off.
grant usage on schema public to anon, authenticated;
grant execute on function public.is_inha(), public.is_admin(), public.report_count(uuid) to anon, authenticated;
grant select on public.profiles, public.posts, public.replies, public.board_posts, public.board_replies to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant insert, update, delete on public.posts to authenticated;
grant insert, delete on public.replies to authenticated;
grant select, insert on public.reports to authenticated;
grant select, insert, update, delete on public.user_data to authenticated;

-- ---------- Photos: public bucket, each user uploads only into their own folder ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-photos', 'post-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "post-photos: Inha users upload to their folder" on storage.objects;
create policy "post-photos: Inha users upload to their folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-photos' and (storage.foldername(name))[1] = auth.uid()::text and public.is_inha()
              and public.photos_today() < 30);
drop policy if exists "post-photos: owners see their files" on storage.objects;
create policy "post-photos: owners see their files" on storage.objects for select to authenticated
  using (bucket_id = 'post-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "post-photos: owners delete their files" on storage.objects;
create policy "post-photos: owners delete their files" on storage.objects for delete to authenticated
  using (bucket_id = 'post-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Team admins (can delete any post or reply) ----------
-- insert into public.admins (email) values ('your.name@inha.edu') on conflict do nothing;
