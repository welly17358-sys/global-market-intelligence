import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
import {api,upsert,capacity,sleep,iso,today,days} from './market.mjs';
const norm=s=>String(s).replace(/<[^>]*>/g,'').replace(/\s/g,'');
const num=v=>{const s=String(v??'').replaceAll(',','').trim();if(!/^[-+]?\d+$/.test(s)||!Number.isSafeInteger(Number(s)))throw Error('Invalid numeric field');return Number(s)};
export function parse(j,market,day){
 let t,ix;
 if(market==='TWSE'){
  if(j.stat!=='OK'&&/\u6c92\u6709\u7b26\u5408\u689d\u4ef6\u7684\u8cc7\u6599/.test(String(j.stat??''))){const e=Error('TWSE no data for '+day);e.code='NO_DATA';throw e;}
  if(j.stat!=='OK'||iso(j.date)!==day)throw Error('TWSE date/status mismatch');t=j;
  const f=t.fields.map(norm);ix=[f.indexOf('證券代號'),f.findIndex(x=>x.includes('外陸資買賣超')&&x.includes('不含')),f.indexOf('投信買賣超股數'),f.indexOf('自營商買賣超股數'),f.indexOf('三大法人買賣超股數')];
 }else{
  t=(j.tables??[j]).find(t=>Array.isArray(t.fields)&&t.fields.some(f=>/法人.*超/.test(norm(f))));
  if(!t||iso(t.date??j.date)!==day)throw Error('TPEx date/table mismatch');
  const expected=['代號','名稱',...Array.from({length:7},()=>['買進股數','賣出股數','買賣超股數']).flat(),'三大法人買賣超股數合計'];
  if(!isDeepStrictEqual(t.fields.map(norm),expected))throw Error('TPEx schema changed');ix=[0,10,13,22,23];
 }
 if(ix.some(i=>i<0)||!Array.isArray(t.data))throw Error('Unrecognized fields');
 const rows=new Map();for(const r of t.data){const ticker=String(r[ix[0]]).trim();if(!/^[1-9]\d{3}$/.test(ticker))continue;
 if(market==='TPEx'){if(r.length!==24)throw Error('Row length '+ticker);const n=r.map((v,i)=>i<2?v:num(v));for(const i of [4,7,10,13,16,19,22])if(n[i-2]-n[i-1]!==n[i])throw Error('Buy/sell mismatch '+ticker);for(const i of [8,9,10,20,21,22])if(n[i]!==n[i-6]+n[i-3])throw Error('Subtotal mismatch '+ticker);if(n[4]!==n[10])throw Error('Foreign definition differs from latest snapshot; review before import '+ticker);}
 const [foreign_net,trust_net,dealer_net,total]=ix.slice(1).map(i=>num(r[i]));if(rows.has(ticker)||foreign_net+trust_net+dealer_net!==total)throw Error('Duplicate/total mismatch '+ticker);
 rows.set(ticker,{market,ticker,trade_date:day,foreign_net,trust_net,dealer_net});}
 if(rows.size<500)throw Error('Too few source rows '+rows.size);return rows;
}
async function get(market,day){const url=market==='TWSE'?`https://www.twse.com.tw/rwd/zh/fund/T86?response=json&date=${day.replaceAll('-','')}&selectType=ALLBUT0999`:`https://www.tpex.org.tw/www/zh-tw/insti/dailyTrade?${new URLSearchParams({type:'Daily',sect:'EW',date:day.replaceAll('-','/'),id:'',response:'json'})}`;const r=await fetch(url,{signal:AbortSignal.timeout(30000),headers:{Accept:'application/json'}});if(!r.ok)throw Error('HTTP '+r.status);return r.json()}
export async function all(path){const out=[];for(let offset=0;;offset+=500){const page=await api(`${path}&limit=500&offset=${offset}`);if(!Array.isArray(page))throw Error('Invalid DB response');out.push(...page);if(page.length<500)return out;}}
const defaultDates=()=>{const raw=(process.env.IMPORT_DATES||'').trim();return raw?raw.split(',').map(x=>x.trim()).filter(Boolean):[today()]};
export const isNoDataError=e=>e?.code==='NO_DATA';
// V2.26.0 自動補漏：排程觸發（ALLOW_NO_DATA=true 且未指定日期）時，先檢查最近
// 8 個平日哪些交易日法人資料是空的，一併補齊，不再需要手動補跑。
// 判斷缺漏的純函式：已有法人資料的日子跳過；過去的日子若連股價都沒有，
// 視為休市跳過；今天永遠嘗試（休市由 NO_DATA 跳過處理）。
export function pickMissingDays(candidates,instPresent,pricePresent,todayStr,cap=5){
 const missing=candidates.filter(d=>!instPresent.has(d)&&(d===todayStr||pricePresent.has(d))).sort();
 return missing.slice(0,cap);
}
async function hasRows(table,day,threshold=500){
 const rows=await api(`${table}?select=ticker&trade_date=eq.${day}&limit=${threshold}`);
 if(!Array.isArray(rows))throw Error('Invalid DB response');
 return rows.length>=threshold;
}
async function expandDates(){
 const candidates=days(8),instPresent=new Set(),pricePresent=new Set();
 for(const day of candidates){
  if(await hasRows('gmi_institutional_daily',day))instPresent.add(day);
  else if(day!==today()&&await hasRows('stock_prices',day))pricePresent.add(day);
 }
 const picked=pickMissingDays(candidates,instPresent,pricePresent,today());
 console.log('AUTO BACKFILL: candidates',candidates.join(','),'missing',picked.join(',')||'(none)');
 return picked;
}
async function fetchSource(market,day){
 let last;
 for(let attempt=1;attempt<=3;attempt++){
  try{return parse(await get(market,day),market,day);}
  catch(e){if(isNoDataError(e))throw e;last=e;console.warn(`Fetch retry ${attempt}: ${market} ${day}: ${e.message}`);if(attempt<3)await sleep(8000*attempt);}
 }
 throw last;
}
export async function run(dates=defaultDates(),dry=process.env.DRY_RUN!=='false',maxDates=3,allowNoData=process.env.ALLOW_NO_DATA==='true'){
 if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Missing Supabase secrets');
 const autoBackfill=allowNoData&&!(process.env.IMPORT_DATES||'').trim();
 if(autoBackfill){dates=await expandDates();maxDates=Math.max(maxDates,5);
  if(!dates.length){console.log('AUTO BACKFILL: nothing missing; done');return;}}
 if(!dates.length||dates.length>maxDates||new Set(dates).size!==dates.length||dates.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||iso(d)!==d))throw Error('Invalid date batch');
 const universes={};
 for(const market of ['TWSE','TPEx']){
  const companies=await all(`companies?select=ticker&market=eq.${market}&active_common=eq.true&order=ticker`);
  universes[market]=new Set(companies.map(x=>x.ticker));
  if(universes[market].size<500)throw Error('Company universe too small');
 }
 // 逐日處理：某一天失敗不擋其他天，已補好的先寫入，最後才整體報錯。
 const failures=[];let validated=0;
 for(const day of [...dates].sort()){
  try{
   const batches=[];
   for(const market of ['TWSE','TPEx']){
    const source=await fetchSource(market,day);
    const universe=universes[market];
    const rows=[...source.values()].filter(r=>universe.has(r.ticker));
    if(rows.length<500||rows.length/universe.size<0.7)throw Error('Low coverage '+market+' '+day);
    const missing=[...universe].filter(t=>!source.has(t));
    console.log(market,day,`source=${source.size} matched=${rows.length}/${universe.size} missing=${missing.length}`,'sample',rows.find(r=>r.ticker===(market==='TWSE'?'2330':'6488')));
    batches.push({market,day,rows});await sleep(3500);
   }
   validated+=batches.reduce((n,b)=>n+b.rows.length,0);
   if(dry)continue;
   for(const {market,rows} of batches){
    await capacity(true);
    await upsert('gmi_institutional_daily',rows,'market,ticker,trade_date');
    const saved=await all(`gmi_institutional_daily?select=ticker,foreign_net,trust_net,dealer_net,total_net&market=eq.${market}&trade_date=eq.${day}&order=ticker`);
    const map=new Map(saved.map(r=>[r.ticker,r]));
    for(const r of rows){const s=map.get(r.ticker);if(!s||['foreign_net','trust_net','dealer_net'].some(k=>Number(s[k])!==r[k])||Number(s.total_net)!==r.foreign_net+r.trust_net+r.dealer_net)throw Error('Readback mismatch '+r.ticker);}
    console.log('WRITE VERIFIED',market,day,rows.length);
   }
  }catch(e){
   if(allowNoData&&isNoDataError(e)){console.log('SKIP: no institutional data for',day,'(market closed?); continuing with other dates');continue;}
   console.error('FAILED',day,e.message);failures.push(day);
  }
 }
 if(dry)console.log('DRY RUN: validated',validated,'rows; no writes');
 if(failures.length)throw Error('Institutional import failed for: '+failures.join(','));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run();
