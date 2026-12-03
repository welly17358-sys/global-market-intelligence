-- Additive migration; no existing tables or records removed.
begin;
create table if not exists public.gmi_event_snapshot (
 id integer primary key check (id=1),
 payload jsonb not null
);
alter table public.gmi_event_snapshot enable row level security;
revoke all on public.gmi_event_snapshot from anon, authenticated;
grant select on public.gmi_event_snapshot to anon, authenticated;
grant select,insert,update on public.gmi_event_snapshot to service_role;
create policy "gmi event snapshot read" on public.gmi_event_snapshot for select to anon, authenticated using (true);
commit;
