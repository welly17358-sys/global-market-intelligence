import {rank} from './rank-engine.mjs';
const base=process.env.SUPABASE_URL?.replace(/\/$/,'');const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!base||!key)throw Error('Missing Supabase secrets');
async function api(path,opts={}){const r=await fetch(`${base}/rest/v1/${path}`,{...opts,headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json',...opts.headers},signal:AbortSignal.timeout(60000)});const t=await r.text();if(!r.ok)throw Error(`${r.status}: ${t}`);return t?JSON.parse(t):null;}
async function all(path){const rows=[];for(let offset=0;;offset+=500){const a=await api(`${path}&limit=500&offset=${offset}`);rows.push(...a);if(a.length<500)return rows;}}
const [stocks,fund,ev,th,bt,latest]=await Promise.all([all('gmi_screen_snapshot?select=*&order=ticker'),all('gmi_fundamentals?select=ticker,kind,period,payload&kind=in.(revenue,valuation,financial)&order=ticker,kind,period'),api('gmi_event_snapshot?select=payload&id=eq.1'),api('gmi_theme_snapshot?select=payload&id=eq.1'),api('gmi_backtest_snapshot?select=payload&id=eq.1'),api('stock_prices?select=trade_date&order=trade_date.desc&limit=1')]);
const day=latest[0]?.trade_date;if(!day||!stocks.length||stocks.some(s=>s.trade_date!==day||s.generated_at!==stocks[0].generated_at))throw Error('Stale or mixed screener snapshot');
const now=Date.now(),fresh=p=>p&&now-Date.parse(p.generated_at)>=0&&now-Date.parse(p.generated_at)<86400000?p:null;
const evFresh=fresh(ev[0]?.payload),thFresh=fresh(th[0]?.payload);
console.log('Ranking debug: day=',day,'screened=',stocks.length,'events_fresh=',!!evFresh,'events_generated_at=',ev[0]?.payload?.generated_at||null,'themes_fresh=',!!thFresh,'themes_generated_at=',th[0]?.payload?.generated_at||null,'themes_marketDate=',th[0]?.payload?.marketDate||null);
const allRows=rank(stocks,fund,evFresh,thFresh,bt[0]?.payload,now);const rows=allRows.filter(s=>!s.excluded.length);
if(!rows.length){
  const count=(label)=>allRows.filter(s=>s.excluded.includes(label)).length;
  console.log('Ranking debug: total=',allRows.length,'eligible=',rows.length,'no_tech=',count('技術資料不足'),'low_coverage=',count('完整度低於70%'),'low_turnover=',count('成交額不足3000萬元'));
  console.log('Ranking debug: sample=',JSON.stringify(allRows.slice(0,5).map(s=>({ticker:s.ticker,coverage:s.coverage,score:s.score,turnover:stocks.find(x=>x.ticker===s.ticker)?.turnover_proxy,excluded:s.excluded,parts:s.parts}))));
  throw Error('No eligible ranking rows');
}
await api('gmi_rank_snapshot?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id:1,payload:{trade_date:day,generated_at:new Date(now).toISOString(),eligible:rows.length,screened:stocks.length,version:"2.8.2",rows:rows.slice(0,100),lookup:allRows.map(({ticker,name,score,parts,coverage,penalty,excluded,details})=>({ticker,name,score,parts,coverage,penalty,excluded,details:{financialCoverage:details.financialCoverage}}))}})});console.log(`Ranking: ${rows.length} eligible; date=${day}`);
