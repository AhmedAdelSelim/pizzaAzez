-- 017 — the restaurant's printers
--
-- printers: [{ id, name, paper: '58'|'80'|'a4', ticket: 'kitchen'|'receipt',
--              copies: 1..3, preselected: bool }]
-- Shared by every admin device, so the shop sets them up once. The browser's
-- print dialog still picks the physical printer; the name is shown in the
-- dialog's title so the admin knows which one to choose.
alter table public.app_settings add column if not exists printers jsonb not null default '[]'::jsonb;

notify pgrst, 'reload schema';
