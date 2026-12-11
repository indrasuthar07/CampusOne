-- Test harness only: the actual Supabase platform supplies these identities.
-- This is not an Auth implementation and must never be used as a migration.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key);
