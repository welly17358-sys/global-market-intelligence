-- Additive schema; execute only after historical source validation.
create table if not exists public.gmi_institutional_daily (
 market text not null check (market in ('TWSE','TPEx')),
 ticker text not null check (ticker ~ '^[0-9]{4}$'),
 trade_date date not null,
 foreign_net bigint not null,
 trust_net bigint not null,
 dealer_net bigint not null,
 total_net bigint generated always as (foreign_net + trust_net + dealer_net) stored,
 primary key (market,ticker,trade_date)
);
alter table public.gmi_institutional_daily enable row level security;
revoke all on public.gmi_institutional_daily from anon, authenticated;
grant select on public.gmi_institutional_daily to anon, authenticated;
grant select,insert,update on public.gmi_institutional_daily to service_role;
drop policy if exists gmi_institutional_read on public.gmi_institutional_daily;
create policy gmi_institutional_read on public.gmi_institutional_daily for select to anon, authenticated using (true);
