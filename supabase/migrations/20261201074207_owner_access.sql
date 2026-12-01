-- Phase 3: signed-in kitchen admins may READ what the dashboard shows. All writes stay server-side
-- (service role, after requireOwner()). Anonymous visitors still read nothing.

-- Test-only role so integration tests never collide with the single real owner (admins_single_owner).
alter type public.admin_role add value if not exists 'tester';

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins
     where user_id = auth.uid() and active and role::text in ('owner', 'tester'));
$$;
revoke execute on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

create policy owner_read on public.orders         for select to authenticated using (public.is_owner());
create policy owner_read on public.order_items    for select to authenticated using (public.is_owner());
create policy owner_read on public.order_events   for select to authenticated using (public.is_owner());
create policy owner_read on public.payments       for select to authenticated using (public.is_owner());
create policy owner_read on public.refunds        for select to authenticated using (public.is_owner());
create policy owner_read on public.deliveries     for select to authenticated using (public.is_owner());
create policy owner_read on public.menu_items     for select to authenticated using (public.is_owner());
create policy owner_read on public.store_settings for select to authenticated using (public.is_owner());
create policy owner_read on public.jobs           for select to authenticated using (public.is_owner());
create policy own_row_read on public.admins       for select to authenticated using (user_id = auth.uid());

-- Live board: changes to orders stream to the signed-in owner (RLS still applies).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders') then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;

-- Menu photos: public read (shown on the site); only the server role uploads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-photos', 'menu-photos', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
