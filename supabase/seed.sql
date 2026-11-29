-- Safe to re-run against the live database: existing rows are never overwritten.
insert into store_settings (id, kitchen_address, kitchen_phone)
values (true, 'E9/341 Olaogun, Old Ife Road, Ibadan', '+2349059445993')
on conflict (id) do nothing;

insert into menu_items (name, slug, description, price_kobo, is_featured, badge, sort_order) values
  ('Egg & Fish', 'egg-and-fish', 'Both fillings in one wrap', 90000, true, 'Best Seller', 0),
  ('Fish', 'fish', 'Moinmoin with flaked fish', 50000, false, null, 1),
  ('Egg', 'egg', 'Moinmoin with boiled egg', 60000, false, null, 2),
  ('Beef', 'beef', 'Moinmoin with beef', 60000, false, null, 3),
  ('Liver', 'liver', 'Moinmoin with liver', 70000, false, null, 4),
  ('Gizzard', 'gizzard', 'Moinmoin with gizzard', 80000, false, null, 5),
  ('Chicken', 'chicken', 'Moinmoin with chicken', 100000, false, null, 6)
on conflict (slug) do nothing;
