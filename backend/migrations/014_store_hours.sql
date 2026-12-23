-- 014 — opening hours
--
-- One row of shop-wide settings, edited from the admin dashboard.
-- opens_at / closes_at : 'HH:MM' in Cairo time; both null = open all day.
--                        closes_at earlier than opens_at means past midnight
--                        (e.g. 12:00 → 02:00).
-- force_closed         : the admin's "stop taking orders now" switch.
create table if not exists public.app_settings (
    id integer primary key default 1 check (id = 1),
    opens_at text,
    closes_at text,
    force_closed boolean not null default false,
    updated_at timestamptz not null default now()
);

insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- Only the API (service key) reads or writes it, like every other table.
alter table public.app_settings enable row level security;

notify pgrst, 'reload schema';
