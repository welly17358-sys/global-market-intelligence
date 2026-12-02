-- Additive migration. No changes to existing tables or RPCs.
create table if not exists public.gmi_screen_snapshot (
 ticker text primary key, name text not null, market text not null, trade_date date not null,
 close numeric, volume numeric, return1 numeric, return3 numeric, return5 numeric, return10 numeric, return20 numeric, return60 numeric,
 ma5 numeric, ma10 numeric, ma20 numeric, ma60 numeric, avg_volume5 numeric, avg_volume20 numeric, volume_ratio numeric,
 turnover_proxy numeric, rsi numeric, dif numeric, signal numeric, cross20 boolean, cross60 boolean, bull boolean, rebound boolean, macd_cross boolean, macd_down boolean, high20 boolean, high60 boolean, score integer, risk text, generated_at timestamptz not null default now()
);
alter table public.gmi_screen_snapshot enable row level security;
revoke all on public.gmi_screen_snapshot from anon, authenticated;
grant select on public.gmi_screen_snapshot to anon, authenticated;
grant select,insert,update,delete on public.gmi_screen_snapshot to service_role;
drop policy if exists screen_read on public.gmi_screen_snapshot;
create policy screen_read on public.gmi_screen_snapshot for select to anon,authenticated using (true);
create or replace function public.gmi_build_screen() returns integer language plpgsql security invoker set search_path=public,pg_temp as $$
declare s record; d date; dates date[]; p numeric[]; v numeric[]; n integer; i integer; j integer; k integer; x numeric; g numeric; l numeric; delta numeric; e12 numeric; e26 numeric; sig numeric; dif0 numeric; sig0 numeric; r0 numeric; rr numeric; a5 numeric; a10 numeric; a20 numeric; a60 numeric; av5 numeric; av20 numeric; ratio numeric; ret numeric[]; c20 boolean; c60 boolean; b boolean; mc boolean; md boolean; rb boolean; h20 boolean; h60 boolean; points integer; total integer:=0;
begin
 perform pg_advisory_xact_lock(230023);
 select max(trade_date) into d from stock_prices;
 if d is null then raise exception 'No prices'; end if;
 select array_agg(t order by t) into dates from (select distinct trade_date t from stock_prices order by t desc limit 120) q;
 n:=cardinality(dates);
 delete from gmi_screen_snapshot;
 for s in select c.ticker,c.name,c.market from companies c join stock_prices z on z.ticker=c.ticker and z.trade_date=d where c.active_common is true and c.market in ('TWSE','TPEx') and z.close>0 and z.volume>0 loop
 select array_agg(case when z.close>0 then z.close end order by t),array_agg(case when z.close>0 and z.volume>=0 then z.volume::numeric end order by t) into p,v from unnest(dates) t left join stock_prices z on z.ticker=s.ticker and z.trade_date=t;
 x:=p[n]; ret:=array[]::numeric[];
 foreach k in array array[1,3,5,10,20,60] loop
 if n>k and array_position(p[n-k:n],null) is null then ret:=array_append(ret,100*(x/p[n-k]-1)); else ret:=array_append(ret,null::numeric); end if;
 end loop;
 a5:=null;a10:=null;a20:=null;a60:=null;av5:=null;av20:=null;ratio:=null;c20:=null;c60:=null;h20:=null;h60:=null;
 if n>=5 and array_position(p[n-4:n],null) is null then select avg(a) into a5 from unnest(p[n-4:n]) a; end if;
 if n>=10 and array_position(p[n-9:n],null) is null then select avg(a) into a10 from unnest(p[n-9:n]) a; end if;
 if n>=20 and array_position(p[n-19:n],null) is null then select avg(a) into a20 from unnest(p[n-19:n]) a; end if;
 if n>=60 and array_position(p[n-59:n],null) is null then select avg(a) into a60 from unnest(p[n-59:n]) a; end if;
 if n>=5 and array_position(v[n-4:n],null) is null then select avg(a) into av5 from unnest(v[n-4:n]) a; end if;
 if n>=20 and array_position(v[n-19:n],null) is null then select avg(a) into av20 from unnest(v[n-19:n]) a; end if;
 ratio:=v[n]/nullif(av20,0);
 if n>20 and array_position(p[n-20:n],null) is null then select p[n-1]<=avg(a) and x>a20,x>max(a) into c20,h20 from unnest(p[n-20:n-1]) a; end if;
 if n>60 and array_position(p[n-60:n],null) is null then select p[n-1]<=avg(a) and x>a60,x>max(a) into c60,h60 from unnest(p[n-60:n-1]) a; end if;
 b:=a5>a10 and a10>a20 and a20>a60;
 j:=n; while j>1 and p[j-1] is not null loop j:=j-1; end loop;
 e12:=p[j];e26:=p[j];sig:=0;g:=0;l:=0;rr:=null;r0:=null;dif0:=null;sig0:=null;
 for i in j+1..n loop
 if i=n then dif0:=e12-e26;sig0:=sig;r0:=rr; end if;
 delta:=p[i]-p[i-1];e12:=e12+(p[i]-e12)*2/13;e26:=e26+(p[i]-e26)*2/27;sig:=sig+(e12-e26-sig)*2/10;
 if i-j<=14 then g:=g+greatest(delta,0)/14;l:=l+greatest(-delta,0)/14;else g:=(g*13+greatest(delta,0))/14;l:=(l*13+greatest(-delta,0))/14;end if;
 if i-j>=14 then rr:=case when l=0 then case when g=0 then 50 else 100 end else 100-100/(1+g/l) end;end if;
 end loop;
 mc:=null;md:=null; if n-j>=35 then mc:=dif0<=sig0 and e12-e26>sig;md:=dif0>=sig0 and e12-e26<sig;else e12:=null;e26:=null;sig:=null;end if;
 rb:=r0<=30 and rr>30;
 points:=null; if ret[3] is not null and ret[5] is not null and ratio is not null and a60 is not null and a20 is not null and a10 is not null and a5 is not null and sig is not null and rr is not null then
 points:=(case when ret[3]>0 then 10 else 0 end)+(case when ret[5]>0 then 15 else 0 end)+(case when ratio>=2 then 25 when ratio>=1.5 then 18 when ratio>=1 then 10 else 0 end)+(case when x>a20 then 10 else 0 end)+(case when x>a60 then 5 else 0 end)+(case when b then 10 else 0 end)+(case when mc then 15 when e12-e26>sig then 10 else 0 end)+(case when rr between 50 and 70 then 10 when rr between 40 and 80 then 5 else 0 end);end if;
 insert into gmi_screen_snapshot(ticker,name,market,trade_date,close,volume,return1,return3,return5,return10,return20,return60,ma5,ma10,ma20,ma60,avg_volume5,avg_volume20,volume_ratio,turnover_proxy,rsi,dif,signal,cross20,cross60,bull,rebound,macd_cross,macd_down,high20,high60,score,risk) values(s.ticker,s.name,s.market,d,x,v[n],ret[1],ret[2],ret[3],ret[4],ret[5],ret[6],a5,a10,a20,a60,av5,av20,ratio,x*v[n],rr,e12-e26,sig,c20,c60,b,rb,mc,md,h20,h60,points,concat_ws('；',case when rr>70 then 'RSI偏高' end,case when ret[3]>15 then '短期急漲' end,case when x>1.15*a20 then '偏離MA20' end,case when points is null then '歷史不足或缺日' end));
 total:=total+1;
 end loop;
 if total=0 then raise exception 'No eligible stocks'; end if;
 return total;
end $$;
revoke all on function public.gmi_build_screen() from public,anon,authenticated;
grant execute on function public.gmi_build_screen() to service_role;
