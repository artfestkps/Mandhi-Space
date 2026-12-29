-- Run once in the Supabase SQL editor. Only the server's secret key may access this table.
create table if not exists public.mandhi_accounts (
  account_id text primary key,
  account_data jsonb not null
);
alter table public.mandhi_accounts enable row level security;
revoke all on table public.mandhi_accounts from anon, authenticated;
grant select, insert, update on table public.mandhi_accounts to service_role;
