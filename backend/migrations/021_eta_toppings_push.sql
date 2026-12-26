-- 021 — delivery time per area, admin-edited toppings, push notifications.

-- How long delivery takes to each area, in minutes ("30–45 دقيقة").
alter table public.delivery_zones add column if not exists eta_min integer;
alter table public.delivery_zones add column if not exists eta_max integer;

-- The estimate the customer was shown when they ordered, kept with the order.
alter table public.orders add column if not exists estimated_time text;

-- Toppings and their prices, edited from the admin panel. NULL means the
-- built-in list the code ships with.
alter table public.app_settings add column if not exists toppings jsonb;

-- Browsers that agreed to get notifications (order updates for customers,
-- new orders for admins). One row per browser; a person can have several.
create table if not exists public.push_subscriptions (
    endpoint text primary key,
    user_id text not null references public.users(id) on delete cascade,
    keys jsonb not null,
    created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

-- Only the API (service key) may touch it, like every other table (see 004).
alter table public.push_subscriptions enable row level security;
