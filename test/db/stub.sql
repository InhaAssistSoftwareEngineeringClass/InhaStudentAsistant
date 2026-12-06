-- Stand-in for the parts of Supabase the schema uses (roles, auth.uid()/auth.jwt(), storage), so the
-- rules in tools/supabase-schema.sql can be tested on a plain local PostgreSQL. See test/db/run.sh.
-- Minimal stand-in for Supabase: roles, auth schema, storage schema.
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
create extension if not exists pgcrypto;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, owner uuid default auth.uid(), created_at timestamptz default now());
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema storage to anon, authenticated;
grant all on storage.objects to anon, authenticated;
grant select on storage.buckets to anon, authenticated;
insert into auth.users values
 ('aaaaaaaa-0000-0000-0000-000000000001', 'a@inha.edu'),
 ('bbbbbbbb-0000-0000-0000-000000000002', 'b@inha.edu'),
 ('cccccccc-0000-0000-0000-000000000003', 'g@gmail.com'),
 ('dddddddd-0000-0000-0000-000000000004', 'x@inha.ac.kr');
