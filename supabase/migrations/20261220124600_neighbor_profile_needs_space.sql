alter table public.neighbor_profiles
  add column needs_space_bins text[] not null default '{}'::text[]
    check (
      needs_space_bins <@
      array['trash', 'yard_waste', 'recycling']::text[]
    );
