import {capturePlan,evaluate} from './tracking-engine.mjs';
const base=process.env.SUPABASE_URL?.replace(/\/$/,''),key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!base||!key)throw Error('Missing Supabase secrets');
async function api(path,opts={}){const r=await fetch(`${base}/rest/v1/${path}`,{...opts,headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json',...opts.headers},signal:AbortSignal.timeout(60000)});const t=await r.text();if(!r.ok)throw Error(`${r.status}: ${t}`);return t?JSON.parse(t):null;}
async function all(path){let out=[];for(let offset=0;;offset+=500){const a=await api(`${path}&limit=500&offset=${offset}`);out.push(...a);if(a.length<500)return out;}}
const p=(await api('gmi_rank_snapshot?select=payload&id=eq.1'))[0]?.payload;if(!p?.rows?.length)throw Error('No ranking');
// 舊 RPC gmi_capture_rank_v281 硬性要求同日且只接受前10名，與隔天同步及前50名需求不相容；
// gmi_rank_history 已授權 service_role select/insert，故先查 signal_date 再直接 insert，不改表、不覆蓋先到紀錄。
const existing=typeof p.trade_date==='string'?await api(`gmi_rank_history?select=signal_date&signal_date=eq.${encodeURIComponent(p.trade_date)}`):[];
const plan=capturePlan(p,(existing||[]).map(x=>x.signal_date));
if(plan.capture){
 await api('gmi_rank_history?on_conflict=signal_date',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({signal_date:p.trade_date,captured_at:p.generated_at,payload:{version:p.version||'2.8.0',rows:plan.rows}})});
 console.log(`Ranking capture: inserted ${p.trade_date} top ${plan.rows.length}`);
}else console.log(`Ranking capture skipped: ${plan.reason}; tracking existing history only`);
const history=await all('gmi_rank_history?select=*&order=signal_date.desc');
const previous=(await api('gmi_tracking_snapshot?select=payload&id=eq.1'))[0]?.payload?.rows||[];
const authoritative=new Map(history.map(h=>[h.signal_date,h]));
const old=new Map(previous.filter(r=>{const h=authoritative.get(r.signal_date);return h&&h.payload.rows.some(s=>s.ticker===r.ticker)&&(!r.captured_at||r.captured_at===h.captured_at);}).map(r=>[r.signal_date+'|'+r.ticker,r]));
// Rebuild metadata from authoritative history, including legacy rows.
for(const h of history)for(const [i,s] of h.payload.rows.entries()){const k=h.signal_date+'|'+s.ticker,r=old.get(k);if(r)old.set(k,{...r,rank:i+1,name:s.name,market:s.market,score:s.score,themes:s.themes||[],version:h.payload.version||'2.8.0',captured_at:h.captured_at});}
const cutoff=new Date(Date.now()-60*86400000).toISOString().slice(0,10);const pending=history.filter(h=>h.signal_date>=cutoff).filter(h=>h.payload.rows.some(s=>{const r=old.get(h.signal_date+'|'+s.ticker);return !r||Object.values(r.results).some(x=>x.status==='pending'||x.status==='missing');}));
if(pending.length){const start=pending.at(-1).signal_date;const [prices,companies]=await Promise.all([all(`stock_prices?select=ticker,trade_date,close,volume&trade_date=gt.${start}&order=trade_date,ticker`),all('companies?select=ticker,market&active_common=eq.true&order=ticker')]);for(const r of evaluate(pending,prices,companies)){const k=r.signal_date+'|'+r.ticker,prior=old.get(k);if(prior)for(const h of Object.keys(r.results))if(prior.results[h]?.status==='ok')r.results[h]=prior.results[h];const h=authoritative.get(r.signal_date);old.set(k,{...r,version:h.payload.version||'2.8.0',captured_at:h.captured_at});}}
const rows=[...old.values()].sort((a,b)=>b.signal_date.localeCompare(a.signal_date)||a.rank-b.rank);await api('gmi_tracking_snapshot?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id:1,payload:{generated_at:new Date().toISOString(),rows}})});console.log(`Tracking: ${history.length} dates, ${rows.length} observations`);
