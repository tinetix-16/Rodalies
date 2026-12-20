-- Avisos push + interruptores de administrador (los secretos VAPID/cron se insertan aparte en app_secrets)
create table if not exists public.app_secrets (name text primary key, value text not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
grant select on public.app_secrets to service_role;
grant select, insert, update, delete on public.favorites, public.push_subscriptions, public.notif_log to service_role;
alter table public.push_subscriptions add column if not exists ua text;
alter table public.push_subscriptions add column if not exists min_delay int not null default 10;
create table if not exists public.app_admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.app_admins enable row level security;
drop policy if exists "admin self" on public.app_admins;
create policy "admin self" on public.app_admins for select using (user_id = auth.uid());
grant select on public.app_admins to authenticated, service_role;
create table if not exists public.app_flags (name text primary key, enabled boolean not null default true, text_value text, updated_at timestamptz not null default now());
alter table public.app_flags enable row level security;
drop policy if exists "flags read" on public.app_flags;
create policy "flags read" on public.app_flags for select using (true);
drop policy if exists "flags admin write" on public.app_flags;
create policy "flags admin write" on public.app_flags for all
  using (exists (select 1 from public.app_admins a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.app_admins a where a.user_id = auth.uid()));
grant select on public.app_flags to anon, authenticated, service_role;
grant insert, update, delete on public.app_flags to authenticated;
insert into public.app_flags(name, enabled) values ('push', true), ('recents', true), ('refund', true), ('routefav', true) on conflict (name) do nothing;
insert into public.app_flags(name, enabled, text_value) values ('banner', false, '') on conflict (name) do nothing;
-- Cron (cada 2 min): select cron.schedule('rodalies-notify','*/2 * * * *', $$ select net.http_post(url:='https://<proyecto>.supabase.co/functions/v1/notify', headers:=jsonb_build_object('x-cron-secret',(select value from public.app_secrets where name='cron_secret'),'content-type','application/json'), body:='{}'::jsonb) where coalesce((select enabled from public.app_flags where name='push'),true) $$);
