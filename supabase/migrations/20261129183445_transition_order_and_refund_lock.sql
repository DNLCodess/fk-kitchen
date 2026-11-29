-- Compare-and-set order transitions (spec §8, plan Task 7) and a race-safe refund cap.

create or replace function public.transition_order(
  p_order_id uuid,
  p_from public.order_status,
  p_to public.order_status,
  p_expected_version int,
  p_actor text,
  p_reason text default null,
  p_data jsonb default '{}'
) returns int
language plpgsql
set search_path = ''
as $$
declare new_version int;
begin
  update public.orders
     set status = p_to,
         version = version + 1,
         paid_at = case when p_to = 'paid' then coalesce(paid_at, now()) else paid_at end
   where id = p_order_id and status = p_from and version = p_expected_version
  returning version into new_version;

  if new_version is null then
    raise exception 'ORDER_CONFLICT' using errcode = 'P0409';
  end if;

  insert into public.order_events (order_id, from_status, to_status, actor, reason, data)
  values (p_order_id, p_from, p_to, p_actor, p_reason, coalesce(p_data, '{}'));

  return new_version;
end $$;

-- Only the server (service role) may change order state.
revoke execute on function public.transition_order(uuid, public.order_status, public.order_status, int, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.transition_order(uuid, public.order_status, public.order_status, int, text, text, jsonb) to service_role;

-- Refund cap: lock the payment row so concurrent refunds are serialised, and only allow
-- refunds against a successful payment.
create or replace function public.refunds_within_payment() returns trigger language plpgsql set search_path = '' as $$
declare paid bigint; pay_status public.payment_status; refunded bigint;
begin
  select amount_kobo, status into paid, pay_status from public.payments where id = new.payment_id for update;
  if pay_status is distinct from 'success' then
    raise exception 'REFUND_PAYMENT_NOT_SUCCESSFUL' using errcode = 'P0422';
  end if;
  select coalesce(sum(amount_kobo),0) into refunded from public.refunds
    where payment_id = new.payment_id and status <> 'failed' and id <> new.id;
  if refunded + new.amount_kobo > paid then
    raise exception 'REFUND_EXCEEDS_PAYMENT' using errcode = 'P0422';
  end if;
  return new;
end $$;
