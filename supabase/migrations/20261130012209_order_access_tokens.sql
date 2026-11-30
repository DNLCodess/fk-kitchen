-- Extra tracking links issued by "Find your order" (spec FR-35). Issuing one never revokes the
-- customer's original link, so a guessed lookup cannot lock the real customer out.
create table public.order_access_tokens (
  token_hash text primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index order_access_tokens_order_idx on public.order_access_tokens (order_id);
alter table public.order_access_tokens enable row level security;
