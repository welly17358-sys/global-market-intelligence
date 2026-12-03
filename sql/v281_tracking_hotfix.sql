begin;
create or replace function public.gmi_capture_rank_v281(p_day date,p_captured timestamptz,p_payload jsonb)
returns text language plpgsql security definer set search_path=pg_catalog,public as $$
declare old_capture timestamptz;
begin
 if p_day <> (now() at time zone 'Asia/Taipei')::date or p_captured > now() or (p_captured at time zone 'Asia/Taipei')::date <> p_day then return 'skipped: not same-day'; end if;
 if jsonb_typeof(p_payload->'rows') is distinct from 'array' then raise exception 'Invalid rows'; end if;
 if jsonb_array_length(p_payload->'rows') not between 1 and 10 then raise exception 'Invalid Top 10'; end if;
 perform pg_advisory_xact_lock(28101);
 select captured_at into old_capture from public.gmi_rank_history where signal_date=p_day for update;
 if exists(select 1 from public.stock_prices where trade_date>p_day) then return 'locked: later market data'; end if;
 if exists(select 1 from public.gmi_tracking_snapshot t cross join lateral jsonb_array_elements(t.payload->'rows') r cross join lateral jsonb_each(r->'results') z where r->>'signal_date'=p_day::text and z.value->>'status'='ok') then return 'locked: realized result'; end if;
 if old_capture is not null and old_capture>=p_captured then return 'unchanged'; end if;
 insert into public.gmi_rank_history(signal_date,captured_at,payload) values(p_day,p_captured,p_payload)
 on conflict(signal_date) do update set captured_at=excluded.captured_at,payload=excluded.payload;
 return case when old_capture is null then 'inserted' else 'updated' end;
end; $$;
revoke all on function public.gmi_capture_rank_v281(date,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.gmi_capture_rank_v281(date,timestamptz,jsonb) to service_role;
commit;
