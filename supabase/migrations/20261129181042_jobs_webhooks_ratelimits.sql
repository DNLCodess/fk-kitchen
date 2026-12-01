-- Outbox jobs, webhook log, rate limits (spec §12, §14)
create type job_status as enum ('queued','running','done','dead');

create table jobs (
  id bigint generated always as identity primary key,
  type text not null,
  payload jsonb not null default '{}',
  status job_status not null default 'queued',
  attempts int not null default 0,
  max_attempts int not null default 5,
  run_at timestamptz not null default now(),
  locked_until timestamptz,
  last_error text,
  dedupe_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_due_idx on jobs (status, run_at);
create trigger jobs_updated before update on jobs for each row execute function set_updated_at();

create table webhook_events (
  id bigint generated always as identity primary key,
  source text not null,
  event_key text not null,
  signature_ok boolean not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text,
  unique (source, event_key)
);

create table rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, window_start)
);

alter table jobs enable row level security;
alter table webhook_events enable row level security;
alter table rate_limits enable row level security;
