-- is_owner() only needs the caller's own admins row, which own_row_read already exposes, so it
-- runs with the caller's rights (clears the SECURITY DEFINER advisor warning).
create or replace function public.is_owner()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.admins
     where user_id = auth.uid() and active and role::text in ('owner', 'tester'));
$$;
