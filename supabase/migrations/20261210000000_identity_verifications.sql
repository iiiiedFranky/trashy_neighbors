create table public.identity_verifications (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_session_id text unique,
  identity_status text not null default 'not_started'
    check (identity_status in ('not_started', 'pending', 'verified', 'needs_retry')),
  residence_status text not null default 'not_verified'
    check (residence_status in ('not_verified', 'pending', 'verified')),
  session_created_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.identity_verifications enable row level security;

revoke all on table public.identity_verifications from anon, authenticated;
grant select (identity_status, residence_status, updated_at)
  on table public.identity_verifications to authenticated;
grant all on table public.identity_verifications to service_role;

create policy "Users can read their own verification status"
  on public.identity_verifications
  for select
  to authenticated
  using ((select auth.uid()) = user_id);
