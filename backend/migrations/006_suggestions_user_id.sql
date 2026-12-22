-- 006 — let customers actually send suggestions.
--
-- suggestions.user_id was a uuid referencing Supabase's auth.users, but this app
-- keeps its own accounts in public.users with text ids ("user_…"). Every
-- POST /api/suggestions therefore failed with
--   invalid input syntax for type uuid: "user_…"
-- and no suggestion was ever stored.
--
-- Re-points the column at public.users. Run while the table is empty (it was
-- when this was written); a uuid value would not match any public.users id.
-- Safe to run more than once.

alter table public.suggestions drop constraint if exists suggestions_user_id_fkey;
alter table public.suggestions alter column user_id type text using user_id::text;
alter table public.suggestions
    add constraint suggestions_user_id_fkey
    foreign key (user_id) references public.users(id) on delete cascade;

notify pgrst, 'reload schema';
