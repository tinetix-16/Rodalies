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
