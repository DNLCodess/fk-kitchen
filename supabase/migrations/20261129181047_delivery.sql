-- Delivery quotes and deliveries (spec §7, §9.3, §11)
create type delivery_status as enum ('requested','booked','rider_assigned','picked_up','delivered','failed','cancelled');

create table delivery_quotes (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_quote_id text,
  dropoff_address text not null,
  dropoff_lat double precision not null,
  dropoff_lng double precision not null,
  fee_kobo bigint not null check (fee_kobo >= 0),
  eta_min int,
  expires_at timestamptz not null,
  raw jsonb,
  created_at timestamptz not null default now()
);
create index delivery_quotes_expiry_idx on delivery_quotes (expires_at);

alter table orders add constraint orders_quote_fk foreign key (quote_id) references delivery_quotes(id);
create unique index orders_quote_once on orders (quote_id) where quote_id is not null;

create table deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  provider text not null,
  provider_ref text,
  status delivery_status not null default 'requested',
  status_rank int not null default 0,
  quoted_fee_kobo bigint not null,
  booked_fee_kobo bigint,
  actual_cost_kobo bigint,
  cancellation_fee_kobo bigint,
  pickup_at timestamptz,
  tracking_url text,
  rider_name text,
  rider_phone text,
  eta timestamptz,
  last_polled_at timestamptz,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index deliveries_one_active on deliveries (order_id) where status not in ('failed','cancelled');
create trigger deliveries_updated before update on deliveries for each row execute function set_updated_at();

alter table delivery_quotes enable row level security;
alter table deliveries enable row level security;
