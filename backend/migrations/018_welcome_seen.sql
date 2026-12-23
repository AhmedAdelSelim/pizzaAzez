-- 018 — has the customer finished (or skipped) the welcome guide?
--
-- Existing accounts count as seen, so only people who sign up from now on get
-- the guide. It shows on any device until they close it, and closing it sets
-- this to true.
alter table public.users add column if not exists welcome_seen boolean not null default true;
alter table public.users alter column welcome_seen set default false;

notify pgrst, 'reload schema';
