alter table public.neighbor_profiles
  add column pickup_schedule jsonb not null default '[]'::jsonb
    check (jsonb_typeof(pickup_schedule) = 'array');
