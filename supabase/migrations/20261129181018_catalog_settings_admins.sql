-- Catalog, store settings and admins (spec §7)
create extension if not exists pgcrypto;

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create type admin_role as enum ('owner');

create table menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  price_kobo bigint not null check (price_kobo > 0),
  image_path text,
  image_alt text,
  seo_title text,
  seo_description text,
  is_available boolean not null default true,
  is_featured boolean not null default false,
  badge text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger menu_items_updated before update on menu_items for each row execute function set_updated_at();

create table store_settings (
  id boolean primary key default true check (id),
  accepting_orders boolean not null default true,
  open_time time not null default '09:00',
  close_time time not null default '17:00',
  timezone text not null default 'Africa/Lagos',
  pickup_enabled boolean not null default true,
  delivery_enabled boolean not null default true,
  delivery_mode text not null default 'provider' check (delivery_mode in ('provider','manual')),
  delivery_radius_km numeric(5,2) not null default 10,
  delivery_reconfirm_threshold_kobo bigint not null default 50000,
  prep_buffer_min int not null default 15 check (prep_buffer_min between 0 and 240),
  max_qty_per_item int not null default 20 check (max_qty_per_item > 0),
  max_items_per_order int not null default 50 check (max_items_per_order > 0),
  manual_delivery_bands jsonb not null default '[]',
  kitchen_address text not null,
  kitchen_lat double precision,
  kitchen_lng double precision,
  kitchen_phone text not null,
  updated_at timestamptz not null default now(),
  constraint store_hours_valid check (open_time < close_time)
);
create trigger store_settings_updated before update on store_settings for each row execute function set_updated_at();

create table admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role admin_role not null default 'owner',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index admins_single_owner on admins (role) where role = 'owner';

alter table menu_items enable row level security;
alter table store_settings enable row level security;
alter table admins enable row level security;
