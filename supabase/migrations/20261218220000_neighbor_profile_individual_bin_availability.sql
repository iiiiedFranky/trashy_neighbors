alter table public.neighbor_profiles
  add column available_bins text[] not null default '{}'::text[]
    check (
      available_bins <@
      array['trash', 'yard_waste', 'recycling']::text[]
    );

update public.neighbor_profiles
set available_bins = array['trash', 'yard_waste', 'recycling']::text[]
where bins_available;
