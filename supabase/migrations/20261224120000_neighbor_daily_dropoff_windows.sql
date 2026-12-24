create or replace function public.is_valid_dropoff_schedule(schedule jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  schedule_entry jsonb;
  day_name text;
  seen_days text[] := array[]::text[];
  start_value text;
  end_value text;
  start_minute integer;
  end_minute integer;
begin
  if jsonb_typeof(schedule) is distinct from 'array' then
    return false;
  end if;

  for schedule_entry in
    select entry.value
    from jsonb_array_elements(schedule) as entry(value)
  loop
    if jsonb_typeof(schedule_entry) is distinct from 'object'
      or jsonb_typeof(schedule_entry -> 'day') is distinct from 'string'
      or jsonb_typeof(schedule_entry -> 'startMinute') is distinct from 'number'
      or jsonb_typeof(schedule_entry -> 'endMinute') is distinct from 'number'
    then
      return false;
    end if;

    day_name := schedule_entry ->> 'day';
    if day_name not in (
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
      'sunday'
    ) or day_name = any(seen_days) then
      return false;
    end if;

    start_value := schedule_entry ->> 'startMinute';
    end_value := schedule_entry ->> 'endMinute';
    if start_value !~ '^[0-9]{1,4}$' or end_value !~ '^[0-9]{1,4}$' then
      return false;
    end if;

    start_minute := start_value::integer;
    end_minute := end_value::integer;
    if start_minute < 0
      or start_minute > 1425
      or start_minute % 15 <> 0
      or end_minute < 15
      or end_minute > 1440
      or end_minute % 15 <> 0
      or start_minute >= end_minute
    then
      return false;
    end if;

    seen_days := array_append(seen_days, day_name);
  end loop;

  return true;
end;
$$;

revoke all on function public.is_valid_dropoff_schedule(jsonb)
  from public, anon;
grant execute on function public.is_valid_dropoff_schedule(jsonb)
  to authenticated, service_role;

alter table public.neighbor_profiles
  drop constraint neighbor_profiles_dropoff_schedule_check;

update public.neighbor_profiles as profile
set dropoff_schedule = (
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'day',
        schedule_days.day,
        'startMinute',
        (profile.dropoff_schedule ->> 'startMinute')::integer,
        'endMinute',
        (profile.dropoff_schedule ->> 'endMinute')::integer
      )
      order by array_position(
        array[
          'monday',
          'tuesday',
          'wednesday',
          'thursday',
          'friday',
          'saturday',
          'sunday'
        ]::text[],
        schedule_days.day
      )
    ),
    '[]'::jsonb
  )
  from (
    select distinct schedule_days.day
    from jsonb_array_elements_text(
      profile.dropoff_schedule -> 'days'
    ) as schedule_days(day)
  ) as schedule_days
);

alter table public.neighbor_profiles
  alter column dropoff_schedule set default '[]'::jsonb;

alter table public.neighbor_profiles
  add constraint neighbor_profiles_dropoff_schedule_valid_check
  check (public.is_valid_dropoff_schedule(dropoff_schedule));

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
      schedule_window.value ->> 'day' as day,
      (schedule_window.value ->> 'startMinute')::integer as start_minute,
      (schedule_window.value ->> 'endMinute')::integer as end_minute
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
    cross join lateral jsonb_array_elements(
      nearby_profile.dropoff_schedule
    ) as schedule_window(value)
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
