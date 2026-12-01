-- Review fixes: environment tagging (C2, I3) and single payment start (C1).

-- Which deployment created the row. Each environment only reconciles, expires and runs its own,
-- so a developer machine or preview (sharing this database) never touches production orders/jobs,
-- and the owner's board shows only production orders.
alter table public.orders add column if not exists env text not null default 'production'
  check (env in ('local', 'preview', 'production'));
alter table public.jobs add column if not exists env text not null default 'production'
  check (env in ('local', 'preview', 'production'));
create index if not exists orders_env_status_idx on public.orders (env, status, created_at);

-- Who is starting Paystack for this payment: set when the order is created; a retry may take
-- over only once a start has gone stale (failed or timed out).
alter table public.payments add column if not exists init_started_at timestamptz;

create or replace function public.create_order(p_order jsonb, p_items jsonb, p_payment jsonb)
returns table(order_id uuid, public_ref text, created boolean, authorization_url text)
language plpgsql
set search_path = ''
as $$
declare new_id uuid;
begin
  insert into public.orders (
    public_ref, tracking_token_hash, idempotency_key, customer_name, customer_phone, customer_email,
    fulfillment, delivery_address, delivery_lat, delivery_lng, delivery_notes, quote_id,
    subtotal_kobo, delivery_fee_kobo, processing_fee_kobo, total_kobo, expires_at, env
  ) values (
    p_order->>'public_ref', p_order->>'tracking_token_hash', p_order->>'idempotency_key',
    p_order->>'customer_name', p_order->>'customer_phone', nullif(p_order->>'customer_email', ''),
    (p_order->>'fulfillment')::public.fulfillment_type, p_order->>'delivery_address',
    (p_order->>'delivery_lat')::double precision, (p_order->>'delivery_lng')::double precision,
    p_order->>'delivery_notes', (p_order->>'quote_id')::uuid,
    (p_order->>'subtotal_kobo')::bigint, (p_order->>'delivery_fee_kobo')::bigint,
    (p_order->>'processing_fee_kobo')::bigint, (p_order->>'total_kobo')::bigint,
    (p_order->>'expires_at')::timestamptz, coalesce(p_order->>'env', 'production')
  )
  on conflict (idempotency_key) do nothing
  returning id into new_id;

  if new_id is null then
    return query
      select o.id, o.public_ref, false, p.authorization_url
        from public.orders o
        left join public.payments p on p.order_id = o.id and p.kind = 'order'
       where o.idempotency_key = p_order->>'idempotency_key';
    return;
  end if;

  insert into public.order_items (order_id, menu_item_id, name_snapshot, unit_price_kobo, quantity, line_total_kobo)
  select new_id, (i->>'menu_item_id')::uuid, i->>'name_snapshot', (i->>'unit_price_kobo')::bigint,
         (i->>'quantity')::int, (i->>'line_total_kobo')::bigint
    from jsonb_array_elements(p_items) i;

  insert into public.payments (order_id, kind, reference, amount_kobo, status, init_started_at)
  values (new_id, 'order', p_payment->>'reference', (p_payment->>'amount_kobo')::bigint, 'initialized', now());

  insert into public.order_events (order_id, from_status, to_status, actor)
  values (new_id, null, 'pending_payment', 'customer');

  return query select new_id, p_order->>'public_ref', true, null::text;
end $$;

-- Environment-aware job claiming (claim_jobs is kept for compatibility; the runner uses this).
create or replace function public.claim_jobs_env(p_limit int, p_lock_sec int, p_types text[], p_env text)
returns setof public.jobs
language sql
set search_path = ''
as $$
  update public.jobs j
     set status = 'running',
         locked_until = now() + make_interval(secs => p_lock_sec),
         attempts = j.attempts + 1
   where j.id in (
     select id from public.jobs
      where ((status = 'queued' and run_at <= now()) or (status = 'running' and locked_until < now()))
        and (p_types is null or type = any(p_types))
        and env = p_env
      order by run_at
      limit p_limit
      for update skip locked)
  returning j.*;
$$;
revoke execute on function public.claim_jobs_env(int, int, text[], text) from public, anon, authenticated;
grant execute on function public.claim_jobs_env(int, int, text[], text) to service_role;

-- A retry takes over starting Paystack only if nobody started it in the last p_stale_sec seconds.
create or replace function public.claim_payment_start(p_payment_id uuid, p_stale_sec int)
returns boolean
language sql
set search_path = ''
as $$
  with c as (
    update public.payments set init_started_at = now()
     where id = p_payment_id and authorization_url is null
       and (init_started_at is null or init_started_at < now() - make_interval(secs => p_stale_sec))
    returning 1)
  select exists (select 1 from c);
$$;
revoke execute on function public.claim_payment_start(uuid, int) from public, anon, authenticated;
grant execute on function public.claim_payment_start(uuid, int) to service_role;
