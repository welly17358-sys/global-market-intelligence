begin;
create table if not exists public.gmi_rank_history (
 signal_date date primary key, captured_at timestamptz not null, payload jsonb not null
);
create table if not exists public.gmi_tracking_snapshot (id integer primary key check(id=1), payload jsonb not null);
alter table public.gmi_rank_history enable row level security;
alter table public.gmi_tracking_snapshot enable row level security;
revoke all on public.gmi_rank_history, public.gmi_tracking_snapshot from anon,authenticated;
grant select,insert on public.gmi_rank_history to service_role;
grant select,insert,update on public.gmi_tracking_snapshot to service_role;
grant select on public.gmi_tracking_snapshot to anon,authenticated;
do $$ begin if not exists(select 1 from pg_policies where schemaname='public' and tablename='gmi_tracking_snapshot' and policyname='tracking_read') then create policy tracking_read on public.gmi_tracking_snapshot for select to anon,authenticated using(true); end if; end $$;
commit;
