create table if not exists public.gmi_backtest_snapshot(id integer primary key check(id=1), payload jsonb not null, generated_at timestamptz not null default now());
alter table public.gmi_backtest_snapshot enable row level security;
grant select on public.gmi_backtest_snapshot to anon, authenticated;
grant select,insert,update on public.gmi_backtest_snapshot to service_role;
create policy gmi_backtest_read on public.gmi_backtest_snapshot for select to anon, authenticated using (true);
