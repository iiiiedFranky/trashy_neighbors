alter table public.neighbor_profiles
  add column bin_colors jsonb not null
    default '{"trash":"#59645B","yard_waste":"#48704E","recycling":"#477DA2"}'::jsonb
    check (jsonb_typeof(bin_colors) = 'object');
