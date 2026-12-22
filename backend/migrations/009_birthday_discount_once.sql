-- 009 — the birthday discount is used once per birthday
--
-- Until now the discount was granted on every order placed on the customer's
-- birthday. The API now records the year it was used and refuses it again
-- until the next birthday.
alter table public.users
    add column if not exists birthday_discount_year integer;

notify pgrst, 'reload schema';
