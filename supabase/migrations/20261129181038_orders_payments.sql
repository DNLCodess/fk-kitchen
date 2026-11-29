-- Orders, items, events, payments, refunds (spec §7, §8)
create type order_status as enum ('pending_payment','paid','preparing','ready','out_for_delivery','delivered','picked_up','cancelled','expired');
create type fulfillment_type as enum ('delivery','pickup');
create type attention_reason as enum ('late_payment','amount_mismatch','possible_duplicate','delivery_booking_failed','delivery_price_changed','delivery_failed','rider_cancelled','dispute','refund_failed');
create type payment_status as enum ('initialized','pending','success','failed','abandoned');
create type payment_kind as enum ('order','top_up');
create type refund_status as enum ('pending','processed','failed');
create type refund_fault as enum ('customer','kitchen','provider');

create table orders (
  id uuid primary key default gen_random_uuid(),
  public_ref text not null unique,
  tracking_token_hash text not null unique,
  idempotency_key text not null unique,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  fulfillment fulfillment_type not null,
  delivery_address text,
  delivery_lat double precision,
  delivery_lng double precision,
  delivery_notes text,
  quote_id uuid,
  subtotal_kobo bigint not null check (subtotal_kobo >= 0),
  delivery_fee_kobo bigint not null default 0 check (delivery_fee_kobo >= 0),
  processing_fee_kobo bigint not null default 0 check (processing_fee_kobo >= 0),
  total_kobo bigint not null,
  status order_status not null default 'pending_payment',
  attention attention_reason,
  attention_note text,
  version int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  expires_at timestamptz not null,
  constraint orders_total_matches check (total_kobo = subtotal_kobo + delivery_fee_kobo + processing_fee_kobo),
  constraint orders_delivery_has_address check (fulfillment = 'pickup' or delivery_address is not null)
);
create index orders_status_paid_idx on orders (status, paid_at);
create index orders_phone_idx on orders (customer_phone, created_at);
create trigger orders_updated before update on orders for each row execute function set_updated_at();

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  menu_item_id uuid references menu_items(id) on delete set null,
  name_snapshot text not null,
  unit_price_kobo bigint not null check (unit_price_kobo > 0),
  quantity int not null check (quantity > 0),
  line_total_kobo bigint not null,
  constraint order_items_line_total check (line_total_kobo = unit_price_kobo * quantity)
);
create index order_items_order_idx on order_items (order_id);

create table order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references orders(id) on delete cascade,
  from_status order_status,
  to_status order_status not null,
  actor text not null,
  reason text,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index order_events_order_idx on order_events (order_id, created_at);

create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  kind payment_kind not null default 'order',
  reference text not null unique,
  amount_kobo bigint not null check (amount_kobo > 0),
  status payment_status not null default 'initialized',
  channel text,
  fee_kobo bigint,
  paid_at timestamptz,
  verified_via text check (verified_via in ('webhook','verify','reconcile')),
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_order_idx on payments (order_id);
create trigger payments_updated before update on payments for each row execute function set_updated_at();

create table refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments(id) on delete cascade,
  amount_kobo bigint not null check (amount_kobo > 0),
  fault refund_fault not null,
  reason text not null,
  status refund_status not null default 'pending',
  provider_ref text,
  requested_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger refunds_updated before update on refunds for each row execute function set_updated_at();

create or replace function public.refunds_within_payment() returns trigger language plpgsql set search_path = '' as $$
declare paid bigint; refunded bigint;
begin
  select amount_kobo into paid from public.payments where id = new.payment_id;
  select coalesce(sum(amount_kobo),0) into refunded from public.refunds
    where payment_id = new.payment_id and status <> 'failed' and id <> new.id;
  if refunded + new.amount_kobo > paid then
    raise exception 'REFUND_EXCEEDS_PAYMENT' using errcode = 'P0422';
  end if;
  return new;
end $$;
create trigger refunds_cap before insert or update on refunds for each row execute function refunds_within_payment();

alter table orders enable row level security;
alter table order_items enable row level security;
alter table order_events enable row level security;
alter table payments enable row level security;
alter table refunds enable row level security;
revoke update, delete on order_events from anon, authenticated;
