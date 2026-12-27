-- 022 — store every account's phone in one form, 01XXXXXXXXX.
--
-- The API now accepts Egyptian mobiles only and saves them as 01…, however
-- they were typed. A few older accounts were saved with the country code
-- (20… or +20…); rewrite those so one number can't exist in two spellings.
-- Skips any row whose 01… form is already taken (none at the time of writing),
-- so it can never break the unique phone index. Signing in works either way.
update users u
set phone = n.norm
from (
    select id,
        case
            when phone ~ '^\+20[0-9]{10}$' then '0' || substring(phone from 4)
            when phone ~ '^0020[0-9]{10}$' then '0' || substring(phone from 5)
            when phone ~ '^20[0-9]{10}$' then '0' || substring(phone from 3)
        end as norm
    from users
) n
where u.id = n.id
  and n.norm is not null
  and n.norm ~ '^01[0125][0-9]{8}$'
  and not exists (select 1 from users x where x.phone = n.norm);
