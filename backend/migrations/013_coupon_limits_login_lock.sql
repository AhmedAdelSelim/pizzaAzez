-- 013 — coupon usage limits and login lockout
--
-- coupons.max_uses        : total orders the code may be used on; null = no cap.
-- coupons.per_user_limit  : orders per customer; null = no cap. Existing and new
--                           coupons default to once per customer.
-- users.failed_logins     : wrong passwords in a row, reset on a good login.
-- users.login_locked_until: after 5 wrong passwords the account refuses logins
--                           until this time (15 minutes).
alter table public.coupons
    add column if not exists max_uses integer,
    add column if not exists per_user_limit integer default 1;

update public.coupons set per_user_limit = 1 where per_user_limit is null;

alter table public.users
    add column if not exists failed_logins integer not null default 0,
    add column if not exists login_locked_until timestamptz;

notify pgrst, 'reload schema';
