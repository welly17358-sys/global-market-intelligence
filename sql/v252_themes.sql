-- Additive migration; no existing data removed.
create table if not exists public.gmi_theme_snapshot (
 id integer primary key check (id=1), payload jsonb not null
);
alter table public.gmi_theme_snapshot enable row level security;
revoke all on public.gmi_theme_snapshot from anon, authenticated;
grant select on public.gmi_theme_snapshot to anon, authenticated;
grant select, insert, update on public.gmi_theme_snapshot to service_role;
do $$ begin
 if not exists (select 1 from pg_policies where schemaname='public' and tablename='gmi_theme_snapshot' and policyname='theme_read') then
 create policy theme_read on public.gmi_theme_snapshot for select to anon, authenticated using (true);
 end if;
end $$;
