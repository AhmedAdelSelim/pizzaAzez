-- 007 — why the restaurant rejected or cancelled an order.
--
-- The admin must give a reason whenever an order moves to `cancelled`; the
-- customer is shown it live, in the push notification, and in their history.
--
-- Additive, and safe to run more than once.

alter table public.orders add column if not exists rejection_reason text;

notify pgrst, 'reload schema';
