alter table public.neighbor_profiles
  add column dropoff_schedule jsonb not null
    default '{"days":[],"startMinute":480,"endMinute":1200}'::jsonb
    check (
      jsonb_typeof(dropoff_schedule) = 'object'
      and jsonb_typeof(dropoff_schedule -> 'days') = 'array'
      and (dropoff_schedule -> 'days') <@
        '["monday","tuesday","wednesday","thursday","friday","saturday","sunday"]'::jsonb
      and jsonb_typeof(dropoff_schedule -> 'startMinute') = 'number'
      and jsonb_typeof(dropoff_schedule -> 'endMinute') = 'number'
      and case
        when (dropoff_schedule ->> 'startMinute') ~ '^[0-9]{1,4}$'
          then (dropoff_schedule ->> 'startMinute')::integer
            between 0 and 1425
          else false
      end
      and case
        when (dropoff_schedule ->> 'endMinute') ~ '^[0-9]{1,4}$'
          then (dropoff_schedule ->> 'endMinute')::integer
            between 15 and 1440
          else false
      end
      and case
        when (dropoff_schedule ->> 'startMinute') ~ '^[0-9]{1,4}$'
          and (dropoff_schedule ->> 'endMinute') ~ '^[0-9]{1,4}$'
          then
            (dropoff_schedule ->> 'startMinute')::integer % 15 = 0
            and (dropoff_schedule ->> 'endMinute')::integer % 15 = 0
            and (dropoff_schedule ->> 'startMinute')::integer
              < (dropoff_schedule ->> 'endMinute')::integer
          else false
      end
    );

create or replace function public.list_nearby_dropoff_availability()
returns table (
  day text,
  start_minute integer,
  end_minute integer,
  neighbor_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with current_profile as (
    select
      profile.user_id,
      profile.search_radius_miles,
      location.latitude,
      location.longitude
    from public.neighbor_profiles as profile
    join public.account_locations as location
      on location.user_id = profile.user_id
    where profile.user_id = (select auth.uid())
  ),
  nearby_schedules as (
    select
      nearby_profile.user_id,
      schedule_days.day,
      (nearby_profile.dropoff_schedule ->> 'startMinute')::integer
        as start_minute,
      (nearby_profile.dropoff_schedule ->> 'endMinute')::integer
        as end_minute
    from current_profile
    join public.neighbor_profiles as nearby_profile
      on nearby_profile.user_id <> current_profile.user_id
      and cardinality(nearby_profile.needs_space_bins) > 0
    join public.account_locations as nearby_location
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
    cross join lateral jsonb_array_elements_text(
      nearby_profile.dropoff_schedule -> 'days'
    ) as schedule_days(day)
  )
  select
    nearby_schedules.day,
    nearby_schedules.start_minute,
    nearby_schedules.end_minute,
    count(distinct nearby_schedules.user_id) as neighbor_count
  from nearby_schedules
  group by
    nearby_schedules.day,
    nearby_schedules.start_minute,
    nearby_schedules.end_minute
  order by
    case nearby_schedules.day
      when 'monday' then 1
      when 'tuesday' then 2
      when 'wednesday' then 3
      when 'thursday' then 4
      when 'friday' then 5
      when 'saturday' then 6
      when 'sunday' then 7
    end,
    nearby_schedules.start_minute,
    nearby_schedules.end_minute;
$$;

revoke all on function public.list_nearby_dropoff_availability()
  from public, anon;
grant execute on function public.list_nearby_dropoff_availability()
  to authenticated;
