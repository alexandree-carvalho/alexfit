create table if not exists public.alexfit_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.alexfit_data enable row level security;
revoke all on table public.alexfit_data from anon, authenticated;
grant select, insert, update on table public.alexfit_data to authenticated;

drop policy if exists "Read own ALEXFIT data" on public.alexfit_data;
drop policy if exists "Insert own ALEXFIT data" on public.alexfit_data;
drop policy if exists "Update own ALEXFIT data" on public.alexfit_data;

create policy "Read own ALEXFIT data"
on public.alexfit_data for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Insert own ALEXFIT data"
on public.alexfit_data for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Update own ALEXFIT data"
on public.alexfit_data for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
