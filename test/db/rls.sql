-- Who may do what: every rule in tools/supabase-schema.sql, tried as four users and as a visitor.
\set ON_ERROR_STOP on
create or replace function public.t_fail(q text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then return; end;
  raise exception 'EXPECTED FAILURE, BUT IT WORKED: %', q;
end $$;
create or replace function public.t_rows(q text, n int) returns void language plpgsql as $$
declare c int;
begin
  execute q; get diagnostics c = row_count;
  if c <> n then raise exception 'EXPECTED % ROWS, GOT %: %', n, c, q; end if;
end $$;
create or replace function public.t_eq(q text, want text) returns void language plpgsql as $$
declare got text;
begin
  execute q into got;
  if got is distinct from want then raise exception 'EXPECTED % GOT %: %', want, got, q; end if;
end $$;
grant execute on function public.t_fail(text), public.t_rows(text,int), public.t_eq(text,text) to anon, authenticated;
insert into public.admins values ('x@inha.ac.kr');

-- helpers to act as a user
create or replace function public.t_as(uid text, email text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'email', email, 'role', 'authenticated',
    'app_metadata', json_build_object('provider', 'google', 'providers', json_build_array('google')))::text, false);
$$;
grant execute on function public.t_as(text,text) to anon, authenticated;

-- ===== A (Inha) =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001', 'a@inha.edu'); set role authenticated;
select t_fail($$insert into posts (category, title, body) values ('question', 'No profile yet', 'Posting before a profile exists')$$);
insert into profiles (id, name, major, country) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Aziz', 'ISE', 'Uzbekistan');
select t_fail($$insert into profiles (id, name) values ('bbbbbbbb-0000-0000-0000-000000000002', 'Fake B')$$);
select t_fail($$insert into profiles (id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'x')$$); -- duplicate + too short
insert into posts (id, category, title, body, photos) values ('11111111-0000-0000-0000-000000000001', 'lost', 'Blue umbrella', 'Found in 6-326 after class', '{aaaaaaaa-0000-0000-0000-000000000001/p1.jpg}');
select t_fail($$insert into posts (category, title, body, user_id) values ('lost', 'As someone else', 'Trying to post as B', 'bbbbbbbb-0000-0000-0000-000000000002')$$);
select t_fail($$insert into posts (category, title, body, photos) values ('lost', 'Too many', 'Four photos is too many', '{a,b,c,d}')$$);
select t_fail($$insert into posts (category, title, body) values ('spam', 'Bad category', 'Not a real category here')$$);
insert into storage.objects (bucket_id, name) values ('post-photos', 'aaaaaaaa-0000-0000-0000-000000000001/p1.jpg');
select t_fail($$insert into storage.objects (bucket_id, name) values ('post-photos', 'bbbbbbbb-0000-0000-0000-000000000002/evil.jpg')$$);
insert into user_data (data, at) values ('{"classes":[1]}', '{"classes":5}');
reset role;

-- ===== G (gmail, not Inha) =====
select t_as('cccccccc-0000-0000-0000-000000000003', 'g@gmail.com'); set role authenticated;
select t_fail($$insert into profiles (id, name) values ('cccccccc-0000-0000-0000-000000000003', 'Gmail user')$$);
select t_fail($$insert into posts (category, title, body) values ('other', 'Hello all', 'I am not an Inha student')$$);
select t_fail($$insert into storage.objects (bucket_id, name) values ('post-photos', 'cccccccc-0000-0000-0000-000000000003/x.jpg')$$);
select t_eq($$select count(*)::text from board_posts$$, '1');  -- can still read
select t_rows($$update posts set title = 'Hacked title' where id = '11111111-0000-0000-0000-000000000001'$$, 0);
reset role;

-- ===== B (Inha) =====
select t_as('bbbbbbbb-0000-0000-0000-000000000002', 'b@inha.edu'); set role authenticated;
insert into profiles (id, name, country) values ('bbbbbbbb-0000-0000-0000-000000000002', 'Bao', 'Vietnam');
select t_rows($$update posts set title = 'Changed by B' where id = '11111111-0000-0000-0000-000000000001'$$, 0);
select t_rows($$delete from posts where id = '11111111-0000-0000-0000-000000000001'$$, 0);
select t_rows($$delete from storage.objects where name = 'aaaaaaaa-0000-0000-0000-000000000001/p1.jpg'$$, 0);
insert into replies (post_id, body) values ('11111111-0000-0000-0000-000000000001', 'That is mine, thanks!');
select t_fail($$insert into replies (post_id, body, user_id) values ('11111111-0000-0000-0000-000000000001', 'as A', 'aaaaaaaa-0000-0000-0000-000000000001')$$);
select t_eq($$select count(*)::text from user_data$$, '0');  -- cannot see A's data
select t_fail($$insert into user_data (user_id, data) values ('aaaaaaaa-0000-0000-0000-000000000001', '{}')$$);
insert into posts (id, category, title, body) values ('22222222-0000-0000-0000-000000000002', 'housing', 'Room near back gate', 'One room free from January, ask me');
reset role;

-- ===== A edits own post, reports B's post; reports hide after 3 =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001', 'a@inha.edu'); set role authenticated;
select t_rows($$update posts set title = 'Blue umbrella (found)', edited_at = now() where id = '11111111-0000-0000-0000-000000000001'$$, 1);
select t_fail($$update posts set user_id = 'bbbbbbbb-0000-0000-0000-000000000002' where id = '11111111-0000-0000-0000-000000000001'$$);
insert into reports (post_id) values ('22222222-0000-0000-0000-000000000002');
insert into reports (post_id) values ('22222222-0000-0000-0000-000000000002') on conflict do nothing;
select t_eq($$select reply_count::text from board_posts where id = '11111111-0000-0000-0000-000000000001'$$, '1');
select t_eq($$select name from board_posts where id = '22222222-0000-0000-0000-000000000002'$$, 'Bao');
reset role;
select t_as('cccccccc-0000-0000-0000-000000000003', 'g@gmail.com'); set role authenticated;
insert into reports (post_id) values ('22222222-0000-0000-0000-000000000002');
select t_eq($$select count(*)::text from reports$$, '1');  -- sees only their own report
reset role;
select t_as('dddddddd-0000-0000-0000-000000000004', 'x@inha.ac.kr'); set role authenticated;
insert into reports (post_id) values ('22222222-0000-0000-0000-000000000002');
select t_eq($$select count(*)::text from board_posts where id = '22222222-0000-0000-0000-000000000002'$$, '0'); -- hidden
-- admin deletes any reply
select t_rows($$delete from replies where post_id = '11111111-0000-0000-0000-000000000001'$$, 1);
reset role;

-- ===== an @inha.edu address typed into an email sign-up (not confirmed by Google) =====
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-0000-0000-000000000003', 'email', 'fake@inha.edu', 'role', 'authenticated',
  'app_metadata', json_build_object('provider', 'email', 'providers', json_build_array('email')))::text, false);
set role authenticated;
select t_fail($$insert into profiles (id, name) values ('cccccccc-0000-0000-0000-000000000003', 'Fake student')$$);
select t_fail($$insert into posts (category, title, body) values ('other', 'Fake post', 'Typed an inha address')$$);
reset role;

-- ===== anon (not signed in) =====
select set_config('request.jwt.claims', '', false); set role anon;
select t_eq($$select name from board_posts where id = '11111111-0000-0000-0000-000000000001'$$, 'Aziz');
select t_fail($$insert into posts (category, title, body) values ('other', 'Anonymous post', 'No account at all here')$$);
select t_fail($$insert into user_data (user_id, data) values ('aaaaaaaa-0000-0000-0000-000000000001', '{}')$$);
select t_fail($$insert into reports (post_id, user_id) values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001')$$);
reset role;

-- ===== A deletes own post and photo file =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001', 'a@inha.edu'); set role authenticated;
select t_rows($$delete from storage.objects where name = 'aaaaaaaa-0000-0000-0000-000000000001/p1.jpg'$$, 1);
select t_rows($$delete from posts where id = '11111111-0000-0000-0000-000000000001'$$, 1);
select t_eq($$select (data->'classes')::text from user_data$$, '[1]');
reset role;

-- ===== daily limits: 10 posts, 50 replies, 30 photos per account =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001', 'a@inha.edu'); set role authenticated;
do $$ begin
  for i in 1..10 loop
    insert into posts (category, title, body) values ('other', 'Limit test ' || i, 'Checking the daily post limit');
  end loop;
end $$;
select t_fail($$insert into posts (category, title, body) values ('other', 'One too many', 'This is the eleventh post today')$$);
do $$ begin
  for i in 1..50 loop
    insert into replies (post_id, body) values ((select id from posts where title = 'Limit test 1'), 'Reply number ' || i);
  end loop;
end $$;
select t_fail($$insert into replies (post_id, body) values ((select id from posts where title = 'Limit test 1'), 'Reply 51')$$);
do $$ begin
  for i in 1..30 loop
    insert into storage.objects (bucket_id, name) values ('post-photos', 'aaaaaaaa-0000-0000-0000-000000000001/limit' || i || '.jpg');
  end loop;
end $$;
select t_fail($$insert into storage.objects (bucket_id, name) values ('post-photos', 'aaaaaaaa-0000-0000-0000-000000000001/limit31.jpg')$$);
reset role;
-- yesterday's posts do not count
update posts set created_at = now() - interval '2 days' where title like 'Limit test%';
select t_as('aaaaaaaa-0000-0000-0000-000000000001', 'a@inha.edu'); set role authenticated;
insert into posts (category, title, body) values ('other', 'A new day', 'Yesterday''s posts no longer count');
reset role;

-- ===== B deletes their account: everything of B goes, A's data stays =====
select t_as('bbbbbbbb-0000-0000-0000-000000000002', 'b@inha.edu'); set role authenticated;
select public.delete_my_account();
reset role;
select t_eq($$select count(*)::text from auth.users where id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, '0');
select t_eq($$select count(*)::text from profiles where id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, '0');
select t_eq($$select count(*)::text from posts where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, '0');
select t_eq($$select count(*)::text from reports where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, '0');
select t_eq($$select count(*)::text from profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$, '1');
select t_eq($$select count(*)::text from user_data where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'$$, '1');
-- a visitor cannot call it
select set_config('request.jwt.claims', '', false); set role anon;
select t_fail($$select public.delete_my_account()$$);
reset role;
select 'ALL RLS CHECKS PASSED' as result;
