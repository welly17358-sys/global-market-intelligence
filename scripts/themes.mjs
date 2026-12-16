import {industryName} from './industry.mjs';
import {themes, direction, articleText, aliases} from './events.mjs';
const base=process.env.SUPABASE_URL?.replace(/\/$/,'');
const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
const headers={apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'};
async function api(path,opts={}){const r=await fetch(`${base}/rest/v1/${path}`,{...opts,headers:{...headers,...opts.headers},signal:AbortSignal.timeout(30000)});const t=await r.text();if(!r.ok)throw Error(`${r.status}: ${t}`);return t?JSON.parse(t):null;}
async function all(path){const out=[];for(let offset=0;;offset+=500){const a=await api(`${path}&limit=500&offset=${offset}`);out.push(...a);if(a.length<500)return out;}}
const day=t=>new Date(t+8*3600000).toISOString().slice(0,10);
const norm=s=>s.toLowerCase().replace(/臺/g,'台').replace(/[\s\p{P}\p{S}]/gu,'');
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const num=x=>x==null?null:Number(x);
const clamp=x=>Math.max(0,Math.min(100,x));
export function build(articles,companies,stocks,now,old={},marketDate=null){
 const seen=new Set();const news=articles.filter(a=>a.title&&a.url&&Number.isFinite(Date.parse(a.published_at))&&Date.parse(a.published_at)<=now).sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at)).filter(a=>{const n=norm(a.title);if(seen.has(n))return false;seen.add(n);return true;});
 const defs=themes.map(([name,re,tickers])=>({name,re,tickers:[...tickers]}));
 // Official industry groups provide broad coverage, not verified fine-grained exposure.
 const groups=new Map();for(const c of companies){const n=industryName(c.industry_code);if(n){if(!groups.has(n))groups.set(n,[]);groups.get(n).push(c.ticker);}}
 for(const [n,tickers] of groups)defs.push({name:'產業：'+n,re:new RegExp(n),tickers,industry:true});
 // Reverse discovery: direct company mention plus topic in title is a candidate only.
 for(const d of defs.filter(x=>!x.industry)){const known=new Set(d.tickers);for(const a of news){if(now-Date.parse(a.published_at)>7*86400000||!d.re.test(a.title))continue;for(const c of companies){const b=c.name.replace(/股份有限公司$|有限公司$/,'');const vs=[b,...(aliases[c.ticker]||'').split('|')];if(/國際$/.test(b)&&b.length-2>=3)vs.push(b.slice(0,-2));if(vs.some(v=>{const n=norm(v);return n.length>=3&&norm(a.title).includes(n);}))known.add(c.ticker);}}d.candidates=[...known].filter(t=>!d.tickers.includes(t));}

 // Emerging candidates: repeated distinctive English technical terms, not arbitrary Chinese segmentation.
 const terms=new Map();for(const a of news){if(now-Date.parse(a.published_at)>7*86400000)continue;for(const term of new Set(a.title.match(/\b[A-Z][A-Z0-9-]{2,15}\b/g)||[])){if(/^(CEO|CFO|USD|NTD|EPS|ETF|GDP|CPI|AMD|TSMC|AI|PCB|DRAM|NAND|HBM|ADAS|LEO|CCL|RSS|API|GPU|CPU|USB|IPO|MOPS|TWSE|TPEx)$/.test(term))continue;terms.set(term,(terms.get(term)||0)+1);}}
 for(const [term,count] of [...terms].sort((a,b)=>b[1]-a[1]).slice(0,20)){if(count<3||defs.some(d=>d.re.test(term)))continue;const re=new RegExp(`\\b${term}\\b`);const recent=news.filter(a=>now-Date.parse(a.published_at)<=86400000&&re.test(a.title)).length;const prior=news.filter(a=>now-Date.parse(a.published_at)>86400000&&now-Date.parse(a.published_at)<=7*86400000&&re.test(a.title)).length;if(recent>=2&&recent>prior/6*2)defs.push({name:`新興候選：${term}`,re,tickers:[],emerging:true});}
 const cm=new Map(companies.map(c=>[c.ticker,c]));const sm=new Map(stocks.map(s=>[s.ticker,s]));const windows={};
 for(const days of [1,3,7,30,90]){const start=Date.parse(day(now-(days-1)*86400000)+'T00:00:00+08:00');const subset=news.filter(a=>Date.parse(a.published_at)>=start);const rows=[];
 for(const d of defs){const hits=subset.filter(a=>d.re.test(articleText(a)));const members=d.tickers.filter(t=>cm.has(t)).map(t=>({...cm.get(t),stock:sm.get(t)||null,reason:'預設題材候選，非已證實供應關係'}));const valid=members.map(m=>m.stock).filter(Boolean);const field=days===1?'return1':days===3?'return3':days===7?'return5':'return20';const ret=valid.map(s=>num(s[field])).filter(Number.isFinite);const vol=valid.map(s=>num(s.volume_ratio)).filter(Number.isFinite);const benchmark=mean(stocks.map(s=>num(s[field])).filter(Number.isFinite));const breadth=ret.length?ret.filter(x=>x>0).length/ret.length:null;const relative=benchmark==null||!ret.length?null:mean(ret)-benchmark;const market=ret.length>=2&&ret.length>=members.length*.6&&vol.length>=2&&relative!=null?clamp(50+relative*8)*.45+clamp((mean(vol)-.5)*50)*.35+breadth*20:null;
 const weighted=hits.reduce((sum,a)=>sum+Math.pow(.5,(now-Date.parse(a.published_at))/(48*3600000))*(/禁令|出口管制|重大投資|訂單|發射|量產|財報|擴產/.test(a.title)?1.5:1),0);const newsScore=100*(1-Math.exp(-weighted/4));const recent=hits.filter(a=>now-Date.parse(a.published_at)<=86400000).length;const prior=hits.filter(a=>now-Date.parse(a.published_at)>86400000).length;const acceleration=clamp(50+(recent-prior/Math.max(1,days-1))*15);const major=clamp(hits.filter(a=>/禁令|出口管制|重大投資|訂單|發射|量產|財報|擴產/.test(a.title)).length*20);const score=market==null?newsScore*.25+acceleration*.1+major*.1:clamp(50+relative*8)*.30+clamp((mean(vol)-.5)*50)*.25+newsScore*.25+acceleration*.1+major*.1;rows.push({name:d.name,industry:!!d.industry,candidates:d.candidates||[],emerging:!!d.emerging,score:Math.round(score*10)/10,newsScore,market,relative,returnField:field,meanReturn:mean(ret),meanVolume:mean(vol),up:ret.filter(x=>x>0).length,down:ret.filter(x=>x<0).length,count:hits.length,members,articles:hits.slice(0,15).map(({summary,...a})=>({...a,direction:direction(a.title)}))});}
 rows.sort((a,b)=>b.score-a.score||b.count-a.count||a.name.localeCompare(b.name));const previous=new Map((old.windows?.[days]?.rows||[]).map(r=>[r.name,r.rank]));rows.forEach((r,i)=>{r.rank=i+1;r.change=previous.has(r.name)?previous.get(r.name)-r.rank:null;});windows[days]={rows,start:new Date(start).toISOString(),count:subset.length,insufficient:!news.length||Date.parse(news.at(-1).published_at)>start};}
 return {generated_at:new Date(now).toISOString(),marketDate,oldest:news.at(-1)?.published_at||null,windows};
}
// V2.23.0 加權指數：證交所官方 OpenAPI FMTQIK（當月每日），失敗保留舊值、不拖垮 themes
export function parseIndex(rows,oldIndex=null){
 const list=(rows||[]).map(r=>{
  const d=String(r?.Date||'').trim();
  const m=d.match(/^(\d{3})(\d{2})(\d{2})$/);
  const close=num(r?.TAIEX),change=num(r?.Change);
  if(!m||close==null||!Number.isFinite(close))return null;
  return {date:`${Number(m[1])+1911}-${m[2]}-${m[3]}`,close,change:Number.isFinite(change)?change:null,tradeValue:num(r?.TradeValue)};
 }).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
 if(!list.length)return oldIndex||null;
 const last=list[list.length-1];
 const prev=last.change==null?null:last.close-last.change;
 return {date:last.date,close:last.close,change:last.change,changePct:prev?last.change/prev*100:null,tradeValue:last.tradeValue,series:list.slice(-20).map(x=>({date:x.date,close:x.close}))};
}
async function fetchIndex(oldIndex){
 try{
  const r=await fetch('https://openapi.twse.com.tw/v1/exchangeReport/FMTQIK',{headers:{Accept:'application/json'},signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error('FMTQIK '+r.status);
  return parseIndex(await r.json(),oldIndex);
 }catch(e){console.log('Index fetch failed, keep previous:',e.message);return oldIndex||null;}
}

// V2.25.0 法人官方金額：上市證交所 BFI82U＋上櫃櫃買三大法人買賣金額彙總，單位億元；失敗保留舊值、不拖垮 themes
const amtNum=v=>{const s=String(v??'').replaceAll(',','').replace(/元$/,'').trim();if(!/^[-+]?\d+(\.\d+)?$/.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null;};
const toYi=v=>v==null?null:Math.round(v/1e6)/100; // 元 -> 億元，兩位小數
function sumUnits(rows){
 // rows: [單位名稱, 買賣差額(元)]；自營=自行+避險，外資不含外資自營商，合計優先官方合計列
 let foreign=null,trust=null,dealerSelf=null,dealerHedge=null,dealer=null,total=null;
 for(const [nameRaw,netRaw] of rows){
  const name=String(nameRaw||'').replace(/[\s　]/g,'');
  const net=amtNum(netRaw);if(net==null)continue;
  if(name.startsWith('外資自營商'))continue;
  else if(name.includes('外資')||name.includes('外陸資'))foreign=net;
  else if(name.includes('投信'))trust=net;
  else if(name.includes('自營商')&&name.includes('自行'))dealerSelf=net;
  else if(name.includes('自營商')&&name.includes('避險'))dealerHedge=net;
  else if(name.includes('自營商'))dealer=net;
  else if(name.includes('合計'))total=net;
 }
 if(dealer==null&&(dealerSelf!=null||dealerHedge!=null))dealer=(dealerSelf||0)+(dealerHedge||0);
 if(foreign==null||trust==null||dealer==null)return null;
 if(total==null)total=foreign+trust+dealer;
 return {foreign:toYi(foreign),trust:toYi(trust),dealer:toYi(dealer),total:toYi(total)};
}
export function parseBfi82u(j,day){
 if(!j||j.stat!=='OK'||!Array.isArray(j.data))return null;
 const d=String(j.date||'');const iso=d.length===8?`${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6,8)}`:null;
 if(day&&iso&&iso!==day)return null;
 return sumUnits(j.data.map(r=>[r?.[0],r?.[3]]));
}
export function parseTpexSummary(j,day){
 if(!j)return null;
 // www/zh-tw/insti/summary 形狀（tables/fields/data）與舊版彙總表皆以單位名稱列解析；日期不符不採用
 const tables=Array.isArray(j.tables)?j.tables:[j];
 for(const t of tables){
  if(!Array.isArray(t?.data))continue;
  const d=String(t.date||j.date||'').replaceAll('/','-');
  const m=d.match(/^(\d{3})-(\d{2})-(\d{2})$/);
  const iso=m?`${Number(m[1])+1911}-${m[2]}-${m[3]}`:(/^\d{4}-\d{2}-\d{2}$/.test(d)?d:null);
  if(day&&iso&&iso!==day)continue;
  const fields=(t.fields||[]).map(f=>String(f).replace(/[\s　]/g,''));
  let netIx=fields.findIndex(f=>f.includes('買賣超')||f.includes('買賣差額'));
  if(netIx<0)netIx=3;
  const parsed=sumUnits(t.data.map(r=>Array.isArray(r)?[r[0],r[netIx]]:[r?.['單位名稱']||r?.Unit||r?.Name,r?.['買賣超']??r?.['買賣差額']??r?.Net]));
  if(parsed)return parsed;
 }
 // OpenAPI 陣列形狀（欄位名未實測，僅在可辨識單位名稱與買賣超欄位時採用）
 if(Array.isArray(j)){
  const parsed=sumUnits(j.map(r=>{
   if(!r||typeof r!=='object')return [null,null];
   const name=r['單位名稱']||r.Unit||r.Name||Object.values(r).find(v=>typeof v==='string'&&/外資|投信|自營|合計/.test(v));
   const net=r['買賣超']??r['買賣差額']??r.Net??r.Difference;
   return [name,net];
  }));
  if(parsed)return parsed;
 }
 return null;
}
const addAmt=(a,b)=>a&&b?{foreign:Math.round((a.foreign+b.foreign)*100)/100,trust:Math.round((a.trust+b.trust)*100)/100,dealer:Math.round((a.dealer+b.dealer)*100)/100,total:Math.round((a.total+b.total)*100)/100}:a||b||null;
async function fetchJson(url){const r=await fetch(url,{headers:{Accept:'application/json','User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error(url.split('?')[0]+' '+r.status);return r.json();}
export async function fetchInstAmount(oldAmount,index,marketDate,fetchImpl=fetchJson){
 try{
  let dates=(index?.series||[]).map(x=>x.date).filter(Boolean).slice(-5);
  if(dates.length<5){
   const base=marketDate||index?.date||day(Date.now());
   const out=[];let cur=Date.parse(base+'T00:00:00Z');
   while(out.length<5){const dow=new Date(cur).getUTCDay();if(dow!==0&&dow!==6)out.push(new Date(cur).toISOString().slice(0,10));cur-=86400000;}
   dates=[...new Set([...out.reverse(),...dates])].sort().slice(-5);
  }
  const series=[];
  for(const d of dates){
   const ymd=d.replaceAll('-',''),slash=d.replaceAll('-','/');
   const [twse,tpex]=await Promise.all([
    fetchImpl(`https://www.twse.com.tw/rwd/zh/fund/BFI82U?response=json&dayDate=${ymd}&type=day`).then(j=>parseBfi82u(j,d)).catch(e=>{console.log('BFI82U failed',d,e.message);return null;}),
    fetchImpl(`https://www.tpex.org.tw/www/zh-tw/insti/summary?date=${encodeURIComponent(slash)}&response=json`).then(j=>parseTpexSummary(j,d)).catch(e=>{console.log('TPEx summary failed',d,e.message);return null;})
   ]);
   if(twse||tpex)series.push({date:d,twse:twse||null,tpex:tpex||null,combined:addAmt(twse,tpex)});
  }
  if(!series.length)return oldAmount||null;
  // 與舊 series 合併（新值優先），保留近5日；抓取失敗的日期沿用舊值
  const byDate=new Map([...(oldAmount?.series||[]),...series].map(x=>[x.date,x]));
  const merged=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-5);
  const last=merged[merged.length-1];
  return {date:last.date,unit:'億元',scope:last.tpex?'TWSE+TPEx':'TWSE',twse:last.twse,tpex:last.tpex,combined:last.combined,series:merged};
 }catch(e){console.log('Inst amount fetch failed, keep previous:',e.message);return oldAmount||null;}
}
async function main(){if(!base||!key)throw Error('Missing Supabase secrets');const now=Date.now();const [articles,companies,stocks,latest,old]=await Promise.all([all(`news_articles?select=id,title,url,source_id,published_at,summary&published_at=gte.${encodeURIComponent(new Date(now-91*86400000).toISOString())}&order=published_at.desc,id.asc`),all('companies?select=ticker,name,market,industry_code&active_common=eq.true&order=ticker'),all('gmi_screen_snapshot?select=ticker,trade_date,generated_at,close,return1,return3,return5,return20,volume_ratio,turnover_proxy&order=ticker'),api('stock_prices?select=trade_date&order=trade_date.desc&limit=1'),api('gmi_theme_snapshot?select=payload&id=eq.1')]);const md=latest[0]?.trade_date;const fresh=stocks.length&&stocks.every(s=>s.trade_date===md&&s.generated_at===stocks[0].generated_at);const payload=build(articles,companies,fresh?stocks:[],now,old[0]?.payload,fresh?md:null);payload.index=await fetchIndex(old[0]?.payload?.index||null);payload.instAmount=await fetchInstAmount(old[0]?.payload?.instAmount||null,payload.index,md);await api('gmi_theme_snapshot?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id:1,payload})});console.log(`Themes: scanned=${articles.length}, ranked=${payload.windows[7].rows.length}, market=${payload.marketDate||'unavailable'}`);}
if(process.argv[1]?.endsWith('/themes.mjs'))await main();
