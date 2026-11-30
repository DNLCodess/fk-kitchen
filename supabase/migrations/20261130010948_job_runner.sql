-- Job outbox runner support (spec §12).

-- Claim due jobs exclusively: FOR UPDATE SKIP LOCKED means concurrent runners never take the same job.
-- A job stuck in 'running' past its lock (runner crashed) becomes claimable again.
create or replace function public.claim_jobs(p_limit int, p_lock_sec int, p_types text[] default null)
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
      order by run_at
      limit p_limit
      for update skip locked)
  returning j.*;
$$;

create or replace function public.complete_job(p_id bigint)
returns void
language sql
set search_path = ''
as $$
  update public.jobs set status = 'done', locked_until = null, last_error = null where id = p_id;
$$;

-- p_retry_at null means no more retries: the job is dead (and surfaces on the health panel).
create or replace function public.fail_job(p_id bigint, p_error text, p_retry_at timestamptz)
returns void
language sql
set search_path = ''
as $$
  update public.jobs
     set status = case when p_retry_at is null then 'dead'::public.job_status else 'queued'::public.job_status end,
         run_at = coalesce(p_retry_at, run_at),
         locked_until = null,
         last_error = left(p_error, 2000)
   where id = p_id;
$$;

-- Deploy-time only (plan D3): once the site has a public URL, run
--   create extension if not exists pg_cron; create extension if not exists pg_net;
--   select public.schedule_job_runner('https://<site>/api/jobs/run', '<JOBS_SECRET>');
create or replace function public.schedule_job_runner(p_url text, p_secret text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform cron.schedule(
    'fk-jobs-runner',
    '* * * * *',
    format(
      'select net.http_post(url := %L, headers := jsonb_build_object(''x-jobs-secret'', %L, ''content-type'', ''application/json''), body := ''{}''::jsonb)',
      p_url, p_secret));
end $$;

revoke execute on function public.claim_jobs(int, int, text[]) from public, anon, authenticated;
revoke execute on function public.complete_job(bigint) from public, anon, authenticated;
revoke execute on function public.fail_job(bigint, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.schedule_job_runner(text, text) from public, anon, authenticated;
grant execute on function public.claim_jobs(int, int, text[]) to service_role;
grant execute on function public.complete_job(bigint) to service_role;
grant execute on function public.fail_job(bigint, text, timestamptz) to service_role;
