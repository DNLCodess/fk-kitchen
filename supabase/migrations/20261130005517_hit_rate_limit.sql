-- Atomic fixed-window rate limiting (spec NFR-S3).
create or replace function public.hit_rate_limit(p_key text, p_window_sec int, p_limit int)
returns table(allowed boolean, retry_after_sec int)
language plpgsql
set search_path = ''
as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_sec) * p_window_sec);
  n int;
begin
  insert into public.rate_limits as r (key, window_start, count)
  values (p_key, w, 1)
  on conflict (key, window_start) do update set count = r.count + 1
  returning r.count into n;

  allowed := n <= p_limit;
  retry_after_sec := case when allowed then 0
    else greatest(1, ceil(extract(epoch from (w + make_interval(secs => p_window_sec) - now())))::int) end;
  return next;
end $$;

revoke execute on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;
