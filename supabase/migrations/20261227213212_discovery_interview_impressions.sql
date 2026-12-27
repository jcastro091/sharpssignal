create table public.discovery_interview_impressions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  version text not null check (version='sports-interview-v1'),
  shown_at timestamptz not null default now()
);
alter table public.discovery_interview_impressions enable row level security;
revoke all on table public.discovery_interview_impressions from public, anon, authenticated, service_role;
grant select, insert on public.discovery_interview_impressions to service_role;
