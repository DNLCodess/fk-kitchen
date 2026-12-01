-- Phase 4: delivery operations (spec §7, §11, §12, E24, E28). Additive only.
alter type public.attention_reason add value if not exists 'delivery_stale';

alter table public.deliveries
  add column pending_fee_kobo bigint check (pending_fee_kobo is null or pending_fee_kobo >= 0),
  add column pending_quote_id uuid references public.delivery_quotes(id),
  add column last_status_at timestamptz,
  add column rebooked boolean not null default false,
  add column external_ref text not null,
  add column price_difference_kobo bigint;

create index deliveries_provider_ref_idx on public.deliveries (provider, provider_ref);

create policy owner_read on public.delivery_quotes for select to authenticated using (public.is_owner());

alter publication supabase_realtime add table public.deliveries;
