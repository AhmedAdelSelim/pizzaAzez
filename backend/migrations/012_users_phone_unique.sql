-- 012 — one account per phone number, enforced by the database
--
-- The API already refuses a phone that is registered, but two sign-ups sent at
-- the same moment could both pass that check. This index is the real guard.
-- (Checked before adding: no duplicate phones existed on 23 Dec 2026.)
create unique index if not exists users_phone_key on public.users (phone);

notify pgrst, 'reload schema';
