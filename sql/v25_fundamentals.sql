begin;
create table if not exists public.gmi_fundamentals(ticker text not null references public.companies(ticker), kind text not null, period text not null, payload jsonb not null, source text not null, fetched_at timestamptz not null default now(), primary key(ticker,kind,period));
alter table public.gmi_fundamentals enable row level security;
revoke all on public.gmi_fundamentals from anon,authenticated;
grant select on public.gmi_fundamentals to anon,authenticated;
grant select,insert,update on public.gmi_fundamentals to service_role;
do $$ begin if not exists(select 1 from pg_policies where schemaname='public' and tablename='gmi_fundamentals' and policyname='fundamentals read') then create policy "fundamentals read" on public.gmi_fundamentals for select to anon,authenticated using(true); end if; end $$;
create index if not exists gmi_disclosure_ticker_time on public.mops_disclosures(ticker,published_at desc);
commit;
