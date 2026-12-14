create table public.account_locations (
  user_id uuid primary key references auth.users (id) on delete cascade,
  latitude double precision not null
    check (latitude >= -90 and latitude <= 90),
  longitude double precision not null
    check (longitude >= -180 and longitude <= 180),
  accuracy_meters double precision
    check (accuracy_meters is null or accuracy_meters >= 0),
  captured_at timestamptz not null
);

alter table public.account_locations enable row level security;

revoke all on table public.account_locations from anon, authenticated;
grant select, insert, update, delete
  on table public.account_locations to authenticated;
grant all on table public.account_locations to service_role;

create policy "Users can manage their own account location"
  on public.account_locations
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
