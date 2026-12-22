-- 008 — when an order was placed, to the second.
--
-- Orders only carried `date` (YYYY-MM-DD), so every order from the same day
-- compared equal and the lists could not be sorted newest first. New rows get
-- the time from the default; existing rows, whose time was never recorded, get
-- the start of their day so day-to-day order is still right.
--
-- Additive, and safe to run more than once.

alter table public.orders
    add column if not exists created_at timestamptz not null default now();

-- Backfill: only rows stamped by the line above on a later day than the order.
update public.orders
   set created_at = (date::date)::timestamptz
 where date is not null
   and created_at::date > date::date;

create index if not exists orders_created_at_idx on public.orders (created_at desc);

notify pgrst, 'reload schema';
