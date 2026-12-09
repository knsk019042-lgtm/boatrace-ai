-- SOL BOAT AI: private, account-scoped history backups.
-- Apply in the intended Supabase project only after owner confirms connection.
begin;
create table if not exists public.sol_history_backups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  payload jsonb not null,
  constraint sol_history_payload_object check (jsonb_typeof(payload) = 'object'),
  constraint sol_history_payload_limit check (octet_length(payload::text) <= 5000000)
);
alter table public.sol_history_backups enable row level security;
revoke all on public.sol_history_backups from anon, authenticated;
grant select, insert, delete on public.sol_history_backups to authenticated;
drop policy if exists sol_history_read on public.sol_history_backups;
create policy sol_history_read on public.sol_history_backups for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists sol_history_insert on public.sol_history_backups;
create policy sol_history_insert on public.sol_history_backups for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists sol_history_delete on public.sol_history_backups;
create policy sol_history_delete on public.sol_history_backups for delete to authenticated using ((select auth.uid()) = user_id);
create index if not exists sol_history_owner_created_idx on public.sol_history_backups(user_id, created_at desc);
commit;
