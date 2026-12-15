create table public.neighbor_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  search_radius_miles numeric(3, 2) not null default 0.10
    check (search_radius_miles in (0.05, 0.10, 0.15, 0.20, 0.25)),
  enabled_bins text[] not null
    check (
      cardinality(enabled_bins) > 0
      and enabled_bins <@ array['trash', 'yard_waste', 'recycling']::text[]
    ),
  bin_rules jsonb not null default '{}'::jsonb
    check (jsonb_typeof(bin_rules) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.neighbor_profiles enable row level security;

revoke all on table public.neighbor_profiles from anon, authenticated;
grant select, insert, update, delete
  on table public.neighbor_profiles to authenticated;
grant all on table public.neighbor_profiles to service_role;

create policy "Users can manage their own neighbor profile"
  on public.neighbor_profiles
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
