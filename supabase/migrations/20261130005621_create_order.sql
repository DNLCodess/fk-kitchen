-- Atomic, idempotent order creation (spec FR-10, E4) and Paystack session columns.
alter table public.payments
  add column if not exists authorization_url text,
  add column if not exists access_code text,
  add column if not exists last_verified_at timestamptz,
  add column if not exists verify_count int not null default 0;

create or replace function public.create_order(p_order jsonb, p_items jsonb, p_payment jsonb)
returns table(order_id uuid, public_ref text, created boolean, authorization_url text)
language plpgsql
set search_path = ''
as $$
declare new_id uuid;
begin
  -- ON CONFLICT waits for a concurrent insert with the same key, so exactly one caller creates.
  insert into public.orders (
    public_ref, tracking_token_hash, idempotency_key, customer_name, customer_phone, customer_email,
    fulfillment, delivery_address, delivery_lat, delivery_lng, delivery_notes, quote_id,
    subtotal_kobo, delivery_fee_kobo, processing_fee_kobo, total_kobo, expires_at
  ) values (
    p_order->>'public_ref', p_order->>'tracking_token_hash', p_order->>'idempotency_key',
    p_order->>'customer_name', p_order->>'customer_phone', nullif(p_order->>'customer_email', ''),
    (p_order->>'fulfillment')::public.fulfillment_type, p_order->>'delivery_address',
    (p_order->>'delivery_lat')::double precision, (p_order->>'delivery_lng')::double precision,
    p_order->>'delivery_notes', (p_order->>'quote_id')::uuid,
    (p_order->>'subtotal_kobo')::bigint, (p_order->>'delivery_fee_kobo')::bigint,
    (p_order->>'processing_fee_kobo')::bigint, (p_order->>'total_kobo')::bigint,
    (p_order->>'expires_at')::timestamptz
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

  insert into public.payments (order_id, kind, reference, amount_kobo, status)
  values (new_id, 'order', p_payment->>'reference', (p_payment->>'amount_kobo')::bigint, 'initialized');

  insert into public.order_events (order_id, from_status, to_status, actor)
  values (new_id, null, 'pending_payment', 'customer');

  return query select new_id, p_order->>'public_ref', true, null::text;
end $$;

revoke execute on function public.create_order(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.create_order(jsonb, jsonb, jsonb) to service_role;
