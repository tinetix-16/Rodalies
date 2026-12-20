create table if not exists public.notif_prefs (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  delays boolean not null default true,
  delay_min int not null default 10 check (delay_min in (5,10,15,20)),
  cancels boolean not null default true,
  incidents boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.notif_prefs enable row level security;
drop policy if exists "own prefs" on public.notif_prefs;
create policy "own prefs" on public.notif_prefs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.notif_prefs to authenticated;
grant select on public.notif_prefs to service_role;
