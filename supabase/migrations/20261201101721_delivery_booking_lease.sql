-- Phase 4 review I10: one booking run per delivery at a time (lease, compare-and-set). Additive only.
alter table public.deliveries add column booking_lease_until timestamptz;
