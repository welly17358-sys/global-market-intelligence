import {universe,daily,capacity,days,api,sleep} from './market.mjs';
const n=Number(process.env.BACKFILL_DAYS||90), batch=Number(process.env.BACKFILL_BATCH||10);
if(!Number.isInteger(n)||n<1||n>260||!Number.isInteger(batch)||batch<1||batch>30)throw Error('Invalid backfill bounds');
let errors=0;
for(const market of ['TWSE','TPEx']){try{await capacity(true);const u=await universe(market);const done=await api(`market_coverage?select=trade_date&market=eq.${market}&status=eq.success&limit=300`);const seen=new Set(done.map(x=>x.trade_date));let attempted=0;for(const day of days(n)){if(seen.has(day))continue;if(attempted++>=batch)break;await capacity(true);try{await daily(market,day,u)}catch(e){errors++;console.warn(`${market} ${day}: ${e.message}`)}await sleep(1800)}}catch(e){errors++;console.error(`${market}: ${e.message}`)}}
if(errors)process.exitCode=1;
