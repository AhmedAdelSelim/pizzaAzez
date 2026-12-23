-- 011 — redeemed loyalty points become credit on the account
--
-- Redeeming points used to hand the browser a discount figure that the order
-- then reported back; the server could not check it, and points redeemed for
-- an order that was never placed were lost. Now redeeming moves the value into
-- points_credit (EGP), and the API spends that credit on the next order.
alter table public.users
    add column if not exists points_credit numeric not null default 0;

notify pgrst, 'reload schema';
