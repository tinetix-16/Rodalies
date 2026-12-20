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
