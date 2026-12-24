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

revoke all on function public.sum_nearby_bin_bag_totals() from public, anon;
grant execute on function public.sum_nearby_bin_bag_totals() to authenticated;
