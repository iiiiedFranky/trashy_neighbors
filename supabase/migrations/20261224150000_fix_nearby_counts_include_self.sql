-- Restore self-exclusion from both nearby aggregate functions.
-- The previous migration removed user_id <> current_profile.user_id intending
-- to include the active user in their own totals, but this caused the count
-- to be 1 too high on the active user's device. The correct behaviour is to
-- exclude the active user from the DB aggregate on all devices, and not add
-- their count back on the client either.

create or replace function public.sum_nearby_bin_bag_totals()
returns table (bin_id text, total_bags numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with bin_types(bin_id) as (
    values ('trash'::text), ('yard_waste'::text), ('recycling'::text)
  ),
  current_profile as (
    select
      profile.user_id,
      profile.search_radius_miles,
      location.latitude,
      location.longitude
    from public.neighbor_profiles as profile
    join public.account_locations as location
      on location.user_id = profile.user_id
    where profile.user_id = (select auth.uid())
  )
  select
    bin_types.bin_id,
    coalesce(
      sum(
        (nearby_profile.has_space_bag_counts ->> bin_types.bin_id)::numeric
      ) filter (where nearby_location.user_id is not null),
      0::numeric
    ) as total_bags
  from bin_types
  cross join current_profile
  left join public.neighbor_profiles as nearby_profile
    on nearby_profile.user_id <> current_profile.user_id
    and bin_types.bin_id = any(nearby_profile.needs_space_bins)
    and jsonb_typeof(
      nearby_profile.has_space_bag_counts -> bin_types.bin_id
    ) = 'number'
    and (nearby_profile.has_space_bag_counts ->> bin_types.bin_id)
      ~ '^[1-9][0-9]*$'
  left join public.account_locations as nearby_location
    on nearby_location.user_id = nearby_profile.user_id
    and acos(
      least(
        1.0::double precision,
        greatest(
          -1.0::double precision,
          sin(radians(current_profile.latitude))
            * sin(radians(nearby_location.latitude))
          + cos(radians(current_profile.latitude))
            * cos(radians(nearby_location.latitude))
            * cos(radians(
              nearby_location.longitude - current_profile.longitude
            ))
        )
      )
    ) * 3958.7613 <= current_profile.search_radius_miles
  group by bin_types.bin_id;
$$;

create or replace function public.count_nearby_available_bins()
returns table (bin_id text, available_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with bin_types(bin_id) as (
    values ('trash'::text), ('yard_waste'::text), ('recycling'::text)
  ),
  current_profile as (
    select
      profile.user_id,
      profile.search_radius_miles,
      location.latitude,
      location.longitude
    from public.neighbor_profiles as profile
    join public.account_locations as location
      on location.user_id = profile.user_id
    where profile.user_id = (select auth.uid())
  )
  select
    bin_types.bin_id,
    count(distinct nearby_location.user_id) as available_count
  from bin_types
  cross join current_profile
  left join public.neighbor_profiles as nearby_profile
    on nearby_profile.user_id <> current_profile.user_id
    and bin_types.bin_id = any(nearby_profile.needs_space_bins)
    and jsonb_typeof(
      nearby_profile.has_space_bag_counts -> bin_types.bin_id
    ) = 'number'
    and (nearby_profile.has_space_bag_counts ->> bin_types.bin_id)
      ~ '^[1-9][0-9]*$'
  left join public.account_locations as nearby_location
    on nearby_location.user_id = nearby_profile.user_id
    and acos(
      least(
        1.0::double precision,
        greatest(
          -1.0::double precision,
          sin(radians(current_profile.latitude))
            * sin(radians(nearby_location.latitude))
          + cos(radians(current_profile.latitude))
            * cos(radians(nearby_location.latitude))
            * cos(radians(
              nearby_location.longitude - current_profile.longitude
            ))
        )
      )
    ) * 3958.7613 <= current_profile.search_radius_miles
  group by bin_types.bin_id;
$$;


create or replace function public.sum_nearby_bin_bag_totals()
returns table (bin_id text, total_bags numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with bin_types(bin_id) as (
    values ('trash'::text), ('yard_waste'::text), ('recycling'::text)
  ),
  current_profile as (
    select
      profile.user_id,
      profile.search_radius_miles,
      location.latitude,
      location.longitude
    from public.neighbor_profiles as profile
    join public.account_locations as location
      on location.user_id = profile.user_id
    where profile.user_id = (select auth.uid())
  )
  select
    bin_types.bin_id,
    coalesce(
      sum(
        (nearby_profile.has_space_bag_counts ->> bin_types.bin_id)::numeric
      ) filter (where nearby_location.user_id is not null),
      0::numeric
    ) as total_bags
  from bin_types
  cross join current_profile
  left join public.neighbor_profiles as nearby_profile
    on bin_types.bin_id = any(nearby_profile.needs_space_bins)
    and jsonb_typeof(
      nearby_profile.has_space_bag_counts -> bin_types.bin_id
    ) = 'number'
    and (nearby_profile.has_space_bag_counts ->> bin_types.bin_id)
      ~ '^[1-9][0-9]*$'
  left join public.account_locations as nearby_location
    on nearby_location.user_id = nearby_profile.user_id
    and acos(
      least(
        1.0::double precision,
        greatest(
          -1.0::double precision,
          sin(radians(current_profile.latitude))
            * sin(radians(nearby_location.latitude))
          + cos(radians(current_profile.latitude))
            * cos(radians(nearby_location.latitude))
            * cos(radians(
              nearby_location.longitude - current_profile.longitude
            ))
        )
      )
    ) * 3958.7613 <= current_profile.search_radius_miles
  group by bin_types.bin_id;
$$;

create or replace function public.count_nearby_available_bins()
returns table (bin_id text, available_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with bin_types(bin_id) as (
    values ('trash'::text), ('yard_waste'::text), ('recycling'::text)
  ),
  current_profile as (
    select
      profile.user_id,
      profile.search_radius_miles,
      location.latitude,
      location.longitude
    from public.neighbor_profiles as profile
    join public.account_locations as location
      on location.user_id = profile.user_id
    where profile.user_id = (select auth.uid())
  )
  select
    bin_types.bin_id,
    count(distinct nearby_location.user_id) as available_count
  from bin_types
  cross join current_profile
  left join public.neighbor_profiles as nearby_profile
    on bin_types.bin_id = any(nearby_profile.needs_space_bins)
    and jsonb_typeof(
      nearby_profile.has_space_bag_counts -> bin_types.bin_id
    ) = 'number'
    and (nearby_profile.has_space_bag_counts ->> bin_types.bin_id)
      ~ '^[1-9][0-9]*$'
  left join public.account_locations as nearby_location
    on nearby_location.user_id = nearby_profile.user_id
    and acos(
      least(
        1.0::double precision,
        greatest(
          -1.0::double precision,
          sin(radians(current_profile.latitude))
            * sin(radians(nearby_location.latitude))
          + cos(radians(current_profile.latitude))
            * cos(radians(nearby_location.latitude))
            * cos(radians(
              nearby_location.longitude - current_profile.longitude
            ))
        )
      )
    ) * 3958.7613 <= current_profile.search_radius_miles
  group by bin_types.bin_id;
$$;
