import {all,run} from './institutional-import.mjs';
import {iso, today} from './market.mjs';
const end=(process.env.END_DATE||'').trim()||today(); // blank = today (Taipei time)
const offset=Number(process.env.BATCH_OFFSET||0);
const dry=process.env.DRY_RUN!=='false';
if(iso(end)!==end||!Number.isInteger(offset)||offset<0||offset>=90||offset%10)throw Error('Invalid end date or batch offset');
if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Missing Supabase secrets');
// Use observed trading dates from both markets, never weekday guesses.
const coverage=await all(`market_coverage?select=market,trade_date,received,status&trade_date=lte.${end}&order=trade_date.desc,market.asc`);
const byDate=new Map();
for(const r of coverage){if(!['TWSE','TPEx'].includes(r.market)||!['success','partial'].includes(r.status)||Number(r.received)<500||iso(r.trade_date)!==r.trade_date)continue;const set=byDate.get(r.trade_date)||new Set();set.add(r.market);byDate.set(r.trade_date,set);}
const dates=[...byDate].filter(([,s])=>s.size===2).map(([d])=>d).sort().reverse().slice(0,90);
console.log('Observed common trading dates:',dates.length,'anchor:',end);
if(!dates.length)throw Error('No verified common trading dates in market_coverage');
if(dates.length<90)console.warn('Coverage shortfall:',90-dates.length,'days; using verified dates only');
if(offset>=dates.length)throw Error('Batch offset exceeds available verified dates');
const batch=dates.slice(offset,offset+10);
console.log('BATCH',offset,batch.join(','),'dry',dry);
await run(batch,dry,10);
console.log('BATCH COMPLETE',offset,'NEXT_OFFSET',offset+10<dates.length?offset+10:'DONE');
