import * as marketApi from './market.mjs';
import {pathToFileURL} from 'node:url';

export async function run(deps=marketApi, env=process.env) {
  const n=Number(env.BACKFILL_DAYS||90), batch=Number(env.BACKFILL_BATCH||10);
  const mode=env.BACKFILL_MODE||'advance';
  if(!Number.isInteger(n)||n<1||n>260||!Number.isInteger(batch)||batch<1||batch>30||!['advance','retry'].includes(mode)) throw Error('Invalid backfill settings');
  const dates=deps.days(n+1).filter(d=>d<deps.today()).slice(0,n);
  let errors=0;
  for(const market of ['TWSE','TPEx']) {
    try {
      await deps.capacity(true);
      const u=await deps.universe(market);
      const records=await deps.api(`market_coverage?select=trade_date,status,checked_at&market=eq.${market}&trade_date=gte.${dates.at(-1)}&trade_date=lte.${dates[0]}&limit=300`);
      const seen=new Map(records.map(x=>[x.trade_date,x]));
      const pending=dates.filter(d=>!seen.has(d));
      // Fix 2026-12-11: retry newest first (was: oldest checked_at first).
      // Almost every day is 'partial' (1-3 suspended tickers missing), so
      // unresolved was 86 days and 2026-12-09 / 2026-12-04 were at the end
      // of the queue. Recent gaps break the 60-day screener score; old
      // partial days do not, so newest first reaches Dec first.
      const retry=dates.filter(d=>seen.has(d)&&seen.get(d).status!=='success').sort((a,b)=>b.localeCompare(a));
      const targets=(mode==='advance'?pending:retry).slice(0,batch);
      console.log(`${market}: mode=${mode}; unattempted=${pending.length}; unresolved=${retry.length}; targets=${targets.join(',')||'none'}`);
      let saved=0,partial=0,noData=0,failed=0;
      for(const day of targets) {
        await deps.capacity(true);
        try {
          const result=await deps.daily(market,day,u);
          saved++; if(result.status==='partial')partial++;
        } catch(e) {
          const empty=/^No verified daily table for .*: .*沒有符合條件的資料|^No quote rows$/.test(e.message);
          // Preserve existing coverage and quotes on retry failure. Only record new unresolved dates.
          const previous=seen.get(day);
          if(!previous) await deps.upsert('market_coverage',[{market,trade_date:day,expected:u.size,received:0,missing:[...u.keys()],status:empty?'no_data_unverified':'error',checked_at:new Date().toISOString()}],'market,trade_date');
          else await deps.api(`market_coverage?market=eq.${market}&trade_date=eq.${day}`,{method:'PATCH',body:JSON.stringify({checked_at:new Date().toISOString()})});
          if(empty){noData++;console.warn(`${market} ${day}: no_data_unverified; ${e.message}`)}
          else {errors++;failed++;console.error(`${market} ${day}: ${e.message}`)}
        }
        await deps.sleep(1800);
      }
      console.log(`${market} summary: saved=${saved}, partial=${partial}, no_data_unverified=${noData}, errors=${failed}, unattempted_remaining=${mode==='advance'?pending.length-targets.length:pending.length}`);
    } catch(e){errors++;console.error(`${market}: ${e.message}`)}
  }
  return errors;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  if(await run())process.exitCode=1;
}
