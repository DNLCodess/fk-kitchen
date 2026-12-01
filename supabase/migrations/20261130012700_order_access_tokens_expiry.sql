-- Lookup links expire after 7 days.
alter table public.order_access_tokens add column expires_at timestamptz not null default now() + interval '7 days';
