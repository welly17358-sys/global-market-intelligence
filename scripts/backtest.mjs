import {calculate} from './backtest-engine.mjs';
const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!base||!key)throw Error('Missing Supabase secrets');
const headers={apikey:key,Authorization:`Bearer ${key}`};
async function request(path,opts={}){const r=await fetch(`${base}/rest/v1/${path}`,{...opts,headers:{...headers,...opts.headers}});if(!r.ok)throw Error(`${r.status}: ${await r.text()}`);const body=await r.text();return body?JSON.parse(body):null}
async function pages(path){let all=[];for(let offset=0;;offset+=500){const a=await request(`${path}&limit=500&offset=${offset}`);all.push(...a);if(a.length<500)return all;}}
const companies=new Map((await pages('companies?select=ticker,market&active_common=eq.true&market=in.(TWSE,TPEx)&order=ticker')).map(c=>[c.ticker,c]));
const latest=(await request('stock_prices?select=trade_date&order=trade_date.desc&limit=1'))[0]?.trade_date;if(!latest)throw Error('No prices');const start=new Date(`${latest}T00:00:00Z`);start.setUTCDate(start.getUTCDate()-180);
const rows=await pages(`stock_prices?select=ticker,trade_date,close,volume&trade_date=gte.${start.toISOString().slice(0,10)}&trade_date=lte.${latest}&order=trade_date,ticker`);
const inst=await pages(`gmi_institutional_daily?select=ticker,trade_date,total_net,foreign_net,trust_net&trade_date=gte.${start.toISOString().slice(0,10)}&trade_date=lte.${latest}&order=trade_date,ticker`);
const payload=calculate(rows,companies,inst);if(!payload.rows.length)throw Error('No signals');await request('gmi_backtest_snapshot?on_conflict=id',{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id:1,payload,generated_at:new Date().toISOString()})});console.log(`Backtest: ${rows.length} prices, ${inst.length} institutional rows, ${payload.days} dates, ${payload.rows.length} statistics`);
