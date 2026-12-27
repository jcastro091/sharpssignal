-- One study, separate from alert subscriptions, acquisition and email preferences.
create table public.discovery_interview_consent (
  user_id uuid primary key references auth.users(id) on delete cascade,
  version text not null check (version = 'sports-interview-v1'),
  address_sha256 text not null check (address_sha256 ~ '^[0-9a-f]{64}$'),
  consented_at timestamptz not null default now(),
  withdrawn_at timestamptz check (withdrawn_at >= consented_at)
);
alter table public.discovery_interview_consent enable row level security;
revoke all on table public.discovery_interview_consent from public, anon, authenticated, service_role;
grant select, insert on public.discovery_interview_consent to service_role;
grant update (withdrawn_at) on public.discovery_interview_consent to service_role;
