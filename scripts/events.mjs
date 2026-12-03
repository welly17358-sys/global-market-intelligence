const base=process.env.SUPABASE_URL?.replace(/\/$/,'');
const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
const headers={apikey:key,'Content-Type':'application/json'};
async function api(path,opts={}){const r=await fetch(`${base}/rest/v1/${path}`,{headers,...opts,signal:AbortSignal.timeout(30000)});const t=await r.text();if(!r.ok)throw Error(`${r.status}: ${t}`);return t?JSON.parse(t):null;}
async function all(path){let out=[];for(let offset=0;;offset+=500){const a=await api(`${path}&limit=500&offset=${offset}`);out.push(...a);if(a.length<500)return out;}}
// Curated thematic exposure, not a verified customer/supplier relationship.
export const themes=[
 ['資訊服務與系統整合',/系統整合|企業IT|資訊服務|數位轉型|凌群|訊達|敦陽科/i,['2453','6140','2480']],
 ['資安與雲端服務',/資安|網路安全|雲端服務|cybersecurity/i,['2453','2480']],
 ['工業電腦與Edge AI',/工業電腦|邊緣運算|Edge AI|宸曜/i,['6922','2395','6414','6166']],
 ['航太零組件',/航太|航空扣件|航空零組件|豐達科/i,['3004','2634','4572']],
 ['運動用品與高爾夫',/高爾夫|球具|復盛應用/i,['6670','8924']],
 ['低軌衛星',/低軌衛星|低軌道衛星|Starlink|Kuiper|LEO衛星|衛星通訊/i,['2313','3491','6285','2314']],
 ['太空資料中心',/太空資料中心|軌道資料中心|space data center|orbital data center/i,[]],
 ['AI伺服器',/AI伺服器|人工智慧伺服器|資料中心|AI server|data center/i,['2317','2382','3231','6669','2308','3017','3324','2345']],
 ['先進製程與封裝',/先進製程|先進封裝|CoWoS|晶圓代工/i,['2330','3711','2449','3131','3680']],
 ['記憶體',/記憶體|DRAM|NAND|HBM/i,['2408','2344','2337','8299','3260']],
 ['散熱',/液冷|水冷|散熱|冷卻系統/i,['3017','3324','3653','2421']],
 ['網通',/交換器|光通訊|光收發|網通|800G|1\.6T/i,['2345','6285','5388','3081','4979']],
 ['CCL 銅箔基板',/銅箔基板|覆銅板|\bCCL\b|台光電|台燿|聯茂|\bM[89]\b|低介電材料|高速傳輸材料/i,['2383','6274','6213','6672']],
 ['PCB 製造',/印刷電路板|PCB|HDI|金像電|華通/i,['2368','2313','4958','3044']],
 ['IC 載板',/ABF|BT載板|IC載板|欣興|南電|景碩/i,['3037','8046','3189']],
 ['玻纖布與銅箔',/玻纖布|玻璃纖維布|銅箔(?!基板)|富喬|金居/i,['1802','1815','8358','1303']],
 ['矽光子與CPO',/矽光子|CPO|COUPE|光學引擎/i,['2330','3081','3363','4979']],
 ['機器人',/機器人|減速機|伺服馬達/i,['2049','1590','4576']],
 ['航運',/航運|貨櫃運價|散裝航運/i,['2603','2609','2615','2606']],
 ['金融',/銀行|金控|保險|證券/i,['2881','2882','2891','2886']],
 ['鋼鐵',/鋼鐵|鋼價|鋼材/i,['2002','2014','2027']],
 ['儲能與電源',/儲能|BBU|HVDC|UPS/i,['2308','6781','3211']],
 ['PCB與材料',/銅箔基板|PCB|CCL|載板/i,['2383','3037','8046','2368','6274']],
 ['車用電子',/車用電子|電動車|自駕|ADAS|車載/i,['2317','2308','2355','3665','2231']],
 ['電力與電網',/電網|重電|變壓器|電力設備/i,['1513','1519','1503','1504','2308']],
 ['生技醫療',/新藥|臨床試驗|生技/i,['6446','6472','1795','4123']],
 ['消費電子',/智慧手機|iPhone|手機市場|筆電/i,['2317','2382','2357','4938','3008']]
];
const aliases={'6274':'台燿','6213':'聯茂','2368':'金像電','8046':'南電','3189':'景碩','2313':'華通','2330':'台積電|臺積電|TSMC','2317':'鴻海|Foxconn','2308':'台達電|Delta Electronics','2382':'廣達|Quanta','3231':'緯創','6669':'緯穎','3017':'奇鋐','3324':'雙鴻','2345':'智邦','2383':'台光電|Elite Material','3711':'日月光投控','2408':'南亞科','2344':'華邦電','2454':'聯發科','2327':'國巨','3037':'欣興','3008':'大立光'};
const norm=s=>s.toLowerCase().replace(/臺/g,'台').replace(/[\s\p{P}\p{S}]/gu,'');
export const articleText=a=>[a.title,a.summary].filter(Boolean).join(' ');
export function match(title,companies,summary=''){const text=title+' '+summary;const found=new Map();for(const c of companies){const names=[c.name.replace(/股份有限公司$|有限公司$/,''),...(aliases[c.ticker]||'').split('|')].filter(n=>n.length>=2);const named=names.some(n=>norm(text).includes(norm(n)));const coded=new RegExp('(?:股票代號|股號|代號)\\s*[:：]?\\s*'+c.ticker+'(?!\\d)|[（(]'+c.ticker+'[）)]').test(text);if(named||coded)found.set(c.ticker,{ticker:c.ticker,name:c.name,market:c.market,relation:'direct',reasons:['標題或摘要提及公司名稱、別名或明確股票代號']});}for(const [label,re,tickers] of themes){if(!re.test(text))continue;for(const ticker of tickers){const c=companies.find(x=>x.ticker===ticker);if(!c)continue;const v=found.get(ticker)||{ticker,name:c.name,market:c.market,relation:'thematic',reasons:[]};v.reasons.push(label+'：候選產業關聯，未驗證供應關係');found.set(ticker,v);}}return [...found.values()].sort((a,b)=>Number(b.relation==='direct')-Number(a.relation==='direct')||a.ticker.localeCompare(b.ticker));}
export function direction(title){const pos=/需求成長|需求強勁|擴產|擴大投資|資本支出增加|營收成長|上修|訂單增加/;const neg=/需求疲弱|需求下滑|下修|停產|禁令|出口管制|裁員|供應中斷|虧損/;return pos.test(title)&&!neg.test(title)?'正向線索':neg.test(title)&&!pos.test(title)?'負向線索':'不確定';}
async function main(){if(!base||!key)throw Error('Missing Supabase secrets');const companies=await all('companies?select=ticker,name,market&active_common=eq.true&order=ticker');if(!companies.length)throw Error('No active companies');const since=new Date(Date.now()-30*86400000).toISOString();const articles=await all(`news_articles?select=id,title,url,source_id,published_at,summary&published_at=gte.${encodeURIComponent(since)}&order=published_at.desc,id.asc`);const seen=new Set(),events=[];for(const a of articles){if(!a.title||!a.url)continue;const n=norm(a.title);if(seen.has(n))continue;seen.add(n);const links=match(a.title,companies,a.summary);if(!links.length)continue;const {summary,...meta}=a;events.push({...meta,direction:direction(a.title),links});}const payload={generated_at:new Date().toISOString(),scanned:articles.length,oldest:articles.at(-1)?.published_at||null,sources:Object.fromEntries([...new Set(articles.map(a=>a.source_id))].map(k=>[k,articles.filter(a=>a.source_id===k).length])),events};await api('gmi_event_snapshot?on_conflict=id',{method:'POST',headers:{...headers,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id:1,payload})});console.log(`Events: scanned=${articles.length}, matched=${events.length}, links=${events.reduce((n,x)=>n+x.links.length,0)}`);}
if(process.argv.includes('--test')){const c=[{ticker:'2330',name:'台灣積體電路製造股份有限公司',market:'TWSE'},{ticker:'2317',name:'鴻海精密工業股份有限公司',market:'TWSE'}];if(match('台積電先進製程',c)[0]?.relation!=='direct'||match('AI伺服器需求成長',c)[0]?.ticker!=='2317'||direction('需求成長但下修')!=='不確定')throw Error('test failed');console.log('rule tests passed');}else if(process.argv[1]?.endsWith('/events.mjs')) await main();
