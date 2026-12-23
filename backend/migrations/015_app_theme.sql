-- 015 — customer-site colour theme, picked by the admin.
-- Ids are listed in backend/src/services/storeHoursService.js (THEME_IDS) and
-- web/lib/themes.js; the API refuses anything else.
alter table public.app_settings add column if not exists theme text not null default 'classic';

notify pgrst, 'reload schema';
