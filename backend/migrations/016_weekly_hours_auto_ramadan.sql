-- 016 — opening hours per weekday, Ramadan hours, automatic Ramadan theme
--
-- weekly_hours  : {"0".."6": {"closed": true} | {"opens": "HH:MM", "closes": "HH:MM"}}
--                 keyed by weekday in Cairo (0 = Sunday). A day not listed
--                 uses the normal opens_at / closes_at.
-- ramadan_hours : {"opens": "HH:MM", "closes": "HH:MM"} used every day of
--                 Ramadan (Hijri month 9), or null to keep the normal rules.
-- auto_ramadan  : show the Ramadan theme through Ramadan and the three days
--                 of Eid al-Fitr, then go back to `theme`.
alter table public.app_settings add column if not exists weekly_hours jsonb not null default '{}'::jsonb;
alter table public.app_settings add column if not exists ramadan_hours jsonb;
alter table public.app_settings add column if not exists auto_ramadan boolean not null default false;

notify pgrst, 'reload schema';
