-- E36: the owner's own message while ordering is switched off (e.g. a public holiday).
alter table public.store_settings add column if not exists closed_message text check (char_length(closed_message) <= 160);
