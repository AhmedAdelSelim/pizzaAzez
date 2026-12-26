-- A customer who signs up with a friend's code now gets their 500 points
-- with their first delivered order (like the friend), not at sign-up, so
-- throwaway accounts made with a code earn nothing.
-- Existing referred customers were already paid at sign-up: they stay false.
alter table users add column if not exists referral_bonus_pending boolean not null default false;
