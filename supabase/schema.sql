create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('line','train','route')),
  label text,
  line text,
  train_num text,
  origin text,
  dest text,
  days int[] not null default '{}',
  notify boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.notif_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.favorites enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notif_log enable row level security;
drop policy if exists "own favorites" on public.favorites;
create policy "own favorites" on public.favorites for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own subs" on public.push_subscriptions;
create policy "own subs" on public.push_subscriptions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.favorites to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
create table if not exists public.user_passes (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  type text not null default 'none',
  name text,
  days int,
  start date,
  trips int,
  used int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.user_passes enable row level security;
drop policy if exists "own pass" on public.user_passes;
create policy "own pass" on public.user_passes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.user_passes to authenticated;

-- Ajustes por cuenta (idioma de la aplicación)
create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  lang text not null default 'es' check (lang in ('es','ca','en')),
  updated_at timestamptz not null default now()
);
alter table public.user_settings enable row level security;
drop policy if exists "own settings" on public.user_settings;
create policy "own settings" on public.user_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.user_settings to authenticated;

-- Trenes consultados recientemente (para seguimiento y reclamaciones)
create table if not exists public.recent_trains (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  service_date date not null,
  train_num text not null,
  line text not null default '',
  origin text,
  dest text,
  sched_dep int,
  sched_arr int,
  delay_dest int,
  seen_at timestamptz not null default now(),
  unique (user_id, service_date, train_num, line)
);
alter table public.recent_trains enable row level security;
drop policy if exists "own recent" on public.recent_trains;
create policy "own recent" on public.recent_trains for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.recent_trains to authenticated;
create index if not exists recent_trains_user_seen on public.recent_trains (user_id, seen_at desc);
