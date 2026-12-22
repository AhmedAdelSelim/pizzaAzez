-- 005 — columns the admin menu screens write but the table never had.
--
-- Without them, adding a menu item, editing one, and hiding one all fail with
-- "Could not find the '…' column of 'menu_items' in the schema cache".
--
-- Additive, and safe to run more than once. Existing items stay visible.

alter table public.menu_items add column if not exists calories         integer;
alter table public.menu_items add column if not exists preparation_time text;
alter table public.menu_items add column if not exists is_available     boolean not null default true;

-- Make the API see the new columns immediately.
notify pgrst, 'reload schema';
