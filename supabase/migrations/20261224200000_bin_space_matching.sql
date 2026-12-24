-- Display names: a user-chosen name shown only to their matched neighbors.
create table public.neighbor_display_names (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (
      length(trim(display_name)) >= 2
      and length(display_name) <= 40
    ),
  updated_at timestamptz not null default now()
);

alter table public.neighbor_display_names enable row level security;

revoke all on table public.neighbor_display_names from anon, authenticated;
grant select, insert, update, delete
  on table public.neighbor_display_names to authenticated;
grant all on table public.neighbor_display_names to service_role;

-- Users can read and write only their own display name directly.
-- Matched partners' names are exposed through the match_bin_space function
-- (security definer), not through direct table access.
create policy "Users can manage their own display name"
  on public.neighbor_display_names
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- How many bags the "Need space" user wants to drop off per bin.
alter table public.neighbor_profiles
  add column need_space_bag_counts jsonb not null default '{}'::jsonb
    check (jsonb_typeof(need_space_bag_counts) = 'object');

-- match_bin_space: returns matches for the calling user only.
-- A match pairs one user who needs space (available_bins, need_space_bag_counts)
-- with one or two users who have space (needs_space_bins, has_space_bag_counts).
--
-- Match types in priority order:
--   1  exact   — one has-space neighbor whose bag count equals the need count
--   2  split   — two has-space neighbors whose bag counts sum to the need count
--
-- Only rows where the calling user is a participant are returned.
-- The calling user appears as either the needer or one of the providers.
-- Distances are from the calling user's saved GPS location.
-- Display names are included for the matched partner(s) only; the calling
-- user's own name is not included (they already know who they are).
create or replace function public.match_bin_space()
returns table (
  bin_id            text,
  match_type        text,   -- 'exact' or 'split'
  needer_id         uuid,
  needer_name       text,
  needer_bag_count  integer,
  provider_a_id     uuid,
  provider_a_name   text,
  provider_a_bags   integer,
  provider_a_dist_miles double precision,
  provider_b_id     uuid,   -- null for exact matches
  provider_b_name   text,   -- null for exact matches
  provider_b_bags   integer, -- null for exact matches
  provider_b_dist_miles double precision -- null for exact matches
)
language sql
stable
security definer
set search_path = ''
as $$
  with
  me as (
    select
      p.user_id,
      p.search_radius_miles,
      p.available_bins,
      p.needs_space_bins,
      p.need_space_bag_counts,
      p.has_space_bag_counts,
      l.latitude,
      l.longitude
    from public.neighbor_profiles p
    join public.account_locations l on l.user_id = p.user_id
    where p.user_id = (select auth.uid())
  ),

  -- Every neighbor within the calling user's radius who has space
  nearby_providers as (
    select
      p.user_id,
      p.needs_space_bins,
      p.has_space_bag_counts,
      acos(
        least(1.0::double precision, greatest(-1.0::double precision,
          sin(radians(me.latitude))  * sin(radians(l.latitude))
          + cos(radians(me.latitude)) * cos(radians(l.latitude))
            * cos(radians(l.longitude - me.longitude))
        ))
      ) * 3958.7613 as dist_miles
    from me
    join public.neighbor_profiles p
      on p.user_id <> me.user_id
      and cardinality(p.needs_space_bins) > 0
    join public.account_locations l on l.user_id = p.user_id
    where
      acos(
        least(1.0::double precision, greatest(-1.0::double precision,
          sin(radians(me.latitude))  * sin(radians(l.latitude))
          + cos(radians(me.latitude)) * cos(radians(l.latitude))
            * cos(radians(l.longitude - me.longitude))
        ))
      ) * 3958.7613 <= me.search_radius_miles
  ),

  -- Every neighbor within radius who needs space
  nearby_needers as (
    select
      p.user_id,
      p.available_bins,
      p.need_space_bag_counts,
      acos(
        least(1.0::double precision, greatest(-1.0::double precision,
          sin(radians(me.latitude))  * sin(radians(l.latitude))
          + cos(radians(me.latitude)) * cos(radians(l.latitude))
            * cos(radians(l.longitude - me.longitude))
        ))
      ) * 3958.7613 as dist_miles
    from me
    join public.neighbor_profiles p
      on p.user_id <> me.user_id
      and cardinality(p.available_bins) > 0
    join public.account_locations l on l.user_id = p.user_id
    where
      acos(
        least(1.0::double precision, greatest(-1.0::double precision,
          sin(radians(me.latitude))  * sin(radians(l.latitude))
          + cos(radians(me.latitude)) * cos(radians(l.latitude))
            * cos(radians(l.longitude - me.longitude))
        ))
      ) * 3958.7613 <= me.search_radius_miles
  ),

  -- Bin types to iterate over
  bin_types(bin_id) as (
    values ('trash'::text), ('yard_waste'::text), ('recycling'::text)
  ),

  -- ── CASE 1: calling user is the NEEDER ──────────────────────────────────
  -- Exact: one provider has exactly the right number of bags
  i_need_exact as (
    select
      bt.bin_id,
      'exact'::text                                           as match_type,
      me.user_id                                              as needer_id,
      null::text                                              as needer_name,
      (me.need_space_bag_counts ->> bt.bin_id)::integer      as needer_bag_count,
      pr.user_id                                              as provider_a_id,
      dn.display_name                                         as provider_a_name,
      (pr.has_space_bag_counts ->> bt.bin_id)::integer        as provider_a_bags,
      pr.dist_miles                                           as provider_a_dist_miles,
      null::uuid                                              as provider_b_id,
      null::text                                              as provider_b_name,
      null::integer                                           as provider_b_bags,
      null::double precision                                  as provider_b_dist_miles
    from me
    cross join bin_types bt
    join nearby_providers pr
      on bt.bin_id = any(pr.needs_space_bins)
      and (pr.has_space_bag_counts ->> bt.bin_id) ~ '^[1-9][0-9]*$'
    left join public.neighbor_display_names dn on dn.user_id = pr.user_id
    where
      bt.bin_id = any(me.available_bins)
      and (me.need_space_bag_counts ->> bt.bin_id) ~ '^[1-9][0-9]*$'
      and (pr.has_space_bag_counts ->> bt.bin_id)::integer
          = (me.need_space_bag_counts ->> bt.bin_id)::integer
  ),

  -- Split: two providers whose bag counts sum to the need count
  i_need_split as (
    select
      bt.bin_id,
      'split'::text                                           as match_type,
      me.user_id                                              as needer_id,
      null::text                                              as needer_name,
      (me.need_space_bag_counts ->> bt.bin_id)::integer      as needer_bag_count,
      pr_a.user_id                                            as provider_a_id,
      dn_a.display_name                                       as provider_a_name,
      (pr_a.has_space_bag_counts ->> bt.bin_id)::integer      as provider_a_bags,
      pr_a.dist_miles                                         as provider_a_dist_miles,
      pr_b.user_id                                            as provider_b_id,
      dn_b.display_name                                       as provider_b_name,
      (pr_b.has_space_bag_counts ->> bt.bin_id)::integer      as provider_b_bags,
      pr_b.dist_miles                                         as provider_b_dist_miles
    from me
    cross join bin_types bt
    join nearby_providers pr_a
      on bt.bin_id = any(pr_a.needs_space_bins)
      and (pr_a.has_space_bag_counts ->> bt.bin_id) ~ '^[1-9][0-9]*$'
    join nearby_providers pr_b
      on bt.bin_id = any(pr_b.needs_space_bins)
      and (pr_b.has_space_bag_counts ->> bt.bin_id) ~ '^[1-9][0-9]*$'
      and pr_b.user_id > pr_a.user_id  -- deduplicate pair ordering
    left join public.neighbor_display_names dn_a on dn_a.user_id = pr_a.user_id
    left join public.neighbor_display_names dn_b on dn_b.user_id = pr_b.user_id
    where
      bt.bin_id = any(me.available_bins)
      and (me.need_space_bag_counts ->> bt.bin_id) ~ '^[1-9][0-9]*$'
      and (pr_a.has_space_bag_counts ->> bt.bin_id)::integer
          + (pr_b.has_space_bag_counts ->> bt.bin_id)::integer
          = (me.need_space_bag_counts ->> bt.bin_id)::integer
      -- exclude pairs already covered by an exact match
      and not exists (
        select 1 from i_need_exact e
        where e.bin_id = bt.bin_id
      )
  ),

  -- ── CASE 2: calling user is a PROVIDER ──────────────────────────────────
  -- Exact: a needer wants exactly as many bags as I have
  i_provide_exact as (
    select
      bt.bin_id,
      'exact'::text                                           as match_type,
      nd.user_id                                              as needer_id,
      dn_nd.display_name                                      as needer_name,
      (nd.need_space_bag_counts ->> bt.bin_id)::integer      as needer_bag_count,
      me.user_id                                              as provider_a_id,
      null::text                                              as provider_a_name,
      (me.has_space_bag_counts ->> bt.bin_id)::integer        as provider_a_bags,
      nd.dist_miles                                           as provider_a_dist_miles,
      null::uuid                                              as provider_b_id,
      null::text                                              as provider_b_name,
      null::integer                                           as provider_b_bags,
      null::double precision                                  as provider_b_dist_miles
    from me
    cross join bin_types bt
    join nearby_needers nd
      on bt.bin_id = any(nd.available_bins)
      and (nd.need_space_bag_counts ->> bt.bin_id) ~ '^[1-9][0-9]*$'
    left join public.neighbor_display_names dn_nd on dn_nd.user_id = nd.user_id
    where
      bt.bin_id = any(me.needs_space_bins)
      and (me.has_space_bag_counts ->> bt.bin_id) ~ '^[1-9][0-9]*$'
      and (nd.need_space_bag_counts ->> bt.bin_id)::integer
          = (me.has_space_bag_counts ->> bt.bin_id)::integer
  ),

  -- Split: I am provider_a; a second provider fills the remainder
  i_provide_split as (
    select
      bt.bin_id,
      'split'::text                                           as match_type,
      nd.user_id                                              as needer_id,
      dn_nd.display_name                                      as needer_name,
      (nd.need_space_bag_counts ->> bt.bin_id)::integer      as needer_bag_count,
      me.user_id                                              as provider_a_id,
      null::text                                              as provider_a_name,
      (me.has_space_bag_counts ->> bt.bin_id)::integer        as provider_a_bags,
      nd.dist_miles                                           as provider_a_dist_miles,
      pr_b.user_id                                            as provider_b_id,
      dn_b.display_name                                       as provider_b_name,
      (pr_b.has_space_bag_counts ->> bt.bin_id)::integer      as provider_b_bags,
      pr_b.dist_miles                                         as provider_b_dist_miles
    from me
    cross join bin_types bt
    join nearby_needers nd
      on bt.bin_id = any(nd.available_bins)
      and (nd.need_space_bag_counts ->> bt.bin_id) ~ '^[1-9][0-9]*$'
    join nearby_providers pr_b
      on bt.bin_id = any(pr_b.needs_space_bins)
      and pr_b.user_id <> me.user_id
      and (pr_b.has_space_bag_counts ->> bt.bin_id) ~ '^[1-9][0-9]*$'
    left join public.neighbor_display_names dn_nd on dn_nd.user_id = nd.user_id
    left join public.neighbor_display_names dn_b  on dn_b.user_id  = pr_b.user_id
    where
      bt.bin_id = any(me.needs_space_bins)
      and (me.has_space_bag_counts ->> bt.bin_id) ~ '^[1-9][0-9]*$'
      and (me.has_space_bag_counts ->> bt.bin_id)::integer
          + (pr_b.has_space_bag_counts ->> bt.bin_id)::integer
          = (nd.need_space_bag_counts ->> bt.bin_id)::integer
      -- exclude pairs already covered by an exact match
      and not exists (
        select 1 from i_provide_exact e
        where e.bin_id = bt.bin_id and e.needer_id = nd.user_id
      )
  ),

  all_matches as (
    select *, 1 as priority from i_need_exact
    union all
    select *, 2 as priority from i_need_split
    union all
    select *, 1 as priority from i_provide_exact
    union all
    select *, 2 as priority from i_provide_split
  )

  select
    bin_id,
    match_type,
    needer_id,
    needer_name,
    needer_bag_count,
    provider_a_id,
    provider_a_name,
    provider_a_bags,
    provider_a_dist_miles,
    provider_b_id,
    provider_b_name,
    provider_b_bags,
    provider_b_dist_miles
  from all_matches
  order by
    bin_id,
    priority,
    provider_a_dist_miles;
$$;

revoke all on function public.match_bin_space() from public, anon;
grant execute on function public.match_bin_space() to authenticated;
