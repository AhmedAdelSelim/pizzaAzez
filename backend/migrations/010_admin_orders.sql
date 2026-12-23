-- 010 — orders an admin takes from the dashboard (phone and walk-in orders)
--
-- customer_name : the name the admin typed, for a customer with no account.
-- placed_by     : the admin who entered the order; null for orders customers
--                 placed themselves.
alter table public.orders
    add column if not exists customer_name text,
    add column if not exists placed_by text;

notify pgrst, 'reload schema';
