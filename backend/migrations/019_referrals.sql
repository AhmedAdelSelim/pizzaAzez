-- 019 — referrals that can't be farmed
--
-- referral_code      each customer's own code (AZ + 6 characters), unique.
-- referred_by        the user whose code they signed up with; set once.
-- referral_rewarded  the referrer got their points (after this customer's
--                    first delivered order); set once.
alter table public.users add column if not exists referral_code text;
alter table public.users add column if not exists referred_by text references public.users(id) on delete set null;
alter table public.users add column if not exists referral_rewarded boolean not null default false;

-- Give every existing customer a code. Characters that read alike (0/O, 1/I)
-- are left out so a code read over the phone still works.
do $$
declare
    r record;
    alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    candidate text;
begin
    for r in select id from public.users where referral_code is null loop
        loop
            candidate := 'AZ' || (
                select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
                from generate_series(1, 6)
            );
            exit when not exists (select 1 from public.users where referral_code = candidate);
        end loop;
        update public.users set referral_code = candidate where id = r.id;
    end loop;
end $$;

create unique index if not exists users_referral_code_key on public.users (referral_code);

notify pgrst, 'reload schema';
