import {api,upsert,capacity,sleep,iso} from './market.mjs';
import {createHash} from 'node:crypto';
const pick=(x,...keys)=>{for(const k of keys){const v=Object.entries(x).find(([a])=>a.replace(/\s/g,'')===k)?.[1];if(v!=null&&String(v).trim()!=='')return String(v).trim()}return ''};
const n=(x,...k)=>{const s=pick(x,...k).replaceAll(',','').replace(/%$/,'');return s&&Number.isFinite(Number(s))?Number(s):null};
const ticker=x=>pick(x,'公司代號','公司代碼','SecuritiesCompanyCode','Code','股票代號','證券代號');
const month=s=>/^\d{5}$/.test(s)?`${+s.slice(0,3)+1911}-${s.slice(3)}`:/^\d{6}$/.test(s)?`${s.slice(0,4)}-${s.slice(4)}`:null;
async function get(url){for(let i=0;i<3;i++){try{const r=await fetch(url,{signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error(`HTTP ${r.status}`);const j=await r.json();if(!Array.isArray(j))throw Error('Expected array');return j}catch(e){if(i===2)throw e;await sleep(2000)}}}
await capacity();let errors=0;
for(const market of ['TWSE','TPEx']){
 const tw=market==='TWSE',base=tw?'https://openapi.twse.com.tw/v1/':'https://www.tpex.org.tw/openapi/v1/';
 const prefix=tw?'opendata/t187ap':'mopsfin_t187ap',suffix=tw?'_L':'_O';
 const allowed=new Set();for(let i=0;;i+=500){const a=await api(`companies?select=ticker&market=eq.${market}&active_common=eq.true&order=ticker&offset=${i}&limit=500`);a.forEach(x=>allowed.add(x.ticker));if(a.length<500)break;}
 for(const [kind,path] of [['revenue',prefix+'05'+suffix],['valuation',tw?'exchangeReport/BWIBBU_ALL':'tpex_mainboard_peratio_analysis'],['financial',prefix+'06'+suffix+'_ci'],['disclosure',prefix+'04'+suffix]]){
  const url=base+path;try{const raw=await get(url), rows=new Map();for(const x of raw){const t=ticker(x);if(!allowed.has(t))continue;let period,payload;
   if(kind==='revenue'){period=month(pick(x,'資料年月','RevenueMonth'));payload={revenue:n(x,'營業收入-當月營收','當月營收'),yoy:n(x,'營業收入-去年同月增減(%)','去年同月增減(%)'),mom:n(x,'營業收入-上月比較增減(%)','上月比較增減(%)'),cumulative:n(x,'累計營業收入-當月累計營收','當月累計營收'),cumulative_yoy:n(x,'累計營業收入-前期比較增減(%)','前期比較增減(%)')};}
   if(kind==='valuation'){period=iso(pick(x,'Date','日期','交易日期'));payload={pe:n(x,'PEratio','PriceEarningRatio','本益比'),pb:n(x,'PBratio','PriceBookRatio','股價淨值比'),yield:n(x,'DividendYield','YieldRatio','殖利率(%)','殖利率')};}
   if(kind==='financial'){const y=Number(pick(x,'年度','Year')),q=Number(pick(x,'季別','Quarter','Season'));period=y&&q>=1&&q<=4?`${y<1911?y+1911:y}-Q${q}`:null;payload={reported_eps:n(x,'基本每股盈餘（元）','基本每股盈餘(元)','基本每股盈餘'),revenue:n(x,'營業收入'),gross_profit:n(x,'營業毛利（毛損）','營業毛利(毛損)'),operating_profit:n(x,'營業利益（損失）','營業利益(損失)')};}
   if(kind==='disclosure'){const d=iso(pick(x,'發言日期','Date')),time=pick(x,'發言時間','Time').replaceAll(':','').padStart(6,'0'),title=pick(x,'主旨','Subject');if(!d||!title||!/^\d{6}$/.test(time))continue;const stamp=new Date(`${d}T${time.slice(0,2)}:${time.slice(2,4)}:${time.slice(4)}+08:00`);if(!Number.isFinite(+stamp))continue;const id=createHash('sha256').update(t+stamp.toISOString()+title).digest('hex');rows.set(id,{id,ticker:t,title,published_at:stamp.toISOString(),url:'https://mops.twse.com.tw/mops/#/web/home',disclosure_type:'重大訊息'});continue;}
   if(!period||!Object.values(payload).some(v=>v!==null))continue;rows.set(t+period,{ticker:t,kind,period,payload,source:url,fetched_at:new Date().toISOString()});}
   if(!rows.size&&kind!=='disclosure')throw Error('No usable rows; fields='+Object.keys(raw[0]||{}).join('|'));if(raw.length&&!rows.size&&kind==='disclosure')throw Error('No matched disclosure rows; fields='+Object.keys(raw[0]||{}).join('|'));
   await upsert(kind==='disclosure'?'mops_disclosures':'gmi_fundamentals',[...rows.values()],kind==='disclosure'?'id':'ticker,kind,period');console.log(`${market} ${kind}: ${rows.size}/${raw.length}`);
  }catch(e){errors++;console.error(`${market} ${kind}: ${e.message}`)}await sleep(1200);
 }
}if(errors)process.exitCode=1;
