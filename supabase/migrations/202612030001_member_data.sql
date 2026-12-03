create table public.member_data (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  collection text not null check (collection in ('watchlist', 'opportunities', 'academy')),
  payload jsonb not null check (jsonb_typeof(payload) = 'array' and jsonb_array_length(payload) <= 30 and octet_length(payload::text) <= 96000),
  revision integer not null default 1 check (revision > 0),
  primary key (user_id, collection)
);

alter table public.member_data enable row level security;
revoke all on public.member_data from public, anon, authenticated;
grant select, insert (user_id, collection, payload), update (payload, revision) on public.member_data to authenticated;

create policy "Members read their own data" on public.member_data
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Members insert their own data" on public.member_data
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Members update their own data" on public.member_data
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
