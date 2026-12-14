const base=process.env.SUPABASE_URL?.replace(/\/$/,'');
const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
const headers={apikey:key,'Content-Type':'application/json'};
async function api(path,opts={}){const r=await fetch(`${base}/rest/v1/${path}`,{headers,...opts,signal:AbortSignal.timeout(30000)});const t=await r.text();if(!r.ok)throw Error(`${r.status}: ${t}`);return t?JSON.parse(t):null;}
async function all(path){let out=[];for(let offset=0;;offset+=500){const a=await api(`${path}&limit=500&offset=${offset}`);out.push(...a);if(a.length<500)return out;}}
// Curated thematic exposure, not a verified customer/supplier relationship.
export const themes=[
 ['資訊服務與系統整合',/系統整合|企業IT|資訊服務|數位轉型|凌群|訊達|敦陽科/i,['2453','6140','2480','6214','3029']],
 ['資安與雲端服務',/資安|網路安全|雲端服務|cybersecurity/i,['2453','2480','7765','6690','3029','2472']],
 ['工業電腦與Edge AI',/工業電腦|邊緣運算|Edge AI|宸曜/i,['6922','2395','6414','6166','6579','2397','8050','3088','6245']],
 ['航太零組件',/航太|航空扣件|航空零組件|豐達科/i,['3004','2634','4572','2618','4541','8222']],
 ['運動用品與高爾夫',/高爾夫|球具|自行車|運動用品|復盛應用/i,['6670','8924','8932','9921','9914']],
 ['低軌衛星',/低軌衛星|低軌道衛星|Starlink|Kuiper|LEO衛星|衛星通訊/i,['2313','3491','6285','2314','3380']],
 ['太空資料中心',/太空資料中心|軌道資料中心|space data center|orbital data center/i,[]],
 ['AI伺服器',/AI伺服器|人工智慧伺服器|資料中心|AI server|data center/i,['2317','2382','3231','6669','2308','3017','3324','2345','2356','2376','2377','8210','3515','3533']],
 ['先進製程與封裝',/先進製程|先進封裝|CoWoS|晶圓代工/i,['2330','3711','2449','3131','3680','3661','3443','3035']],
 ['記憶體',/記憶體|DRAM|NAND|HBM/i,['2408','2344','2337','8299','3260','3006','5351']],
 ['散熱',/液冷|水冷|散熱|冷卻系統/i,['3017','3324','3653','2421','8996','3338']],
 ['網通',/交換器|光通訊|光收發|網通|800G|1\.6T/i,['2345','6285','5388','3081','4979','2419','3380','2332','3163','4908','2472']],
 ['CCL 銅箔基板',/銅箔基板|覆銅板|\bCCL\b|台光電|台燿|聯茂|\bM[89]\b|低介電材料|高速傳輸材料/i,['2383','6274','6213','6672','1303']],
 ['PCB 製造',/印刷電路板|PCB|HDI|金像電|華通/i,['2368','2313','4958','3044','2316','4927','5469']],
 ['IC 載板',/ABF|BT載板|IC載板|欣興|南電|景碩/i,['3037','8046','3189']],
 ['玻纖布與銅箔',/玻纖布|玻璃纖維布|銅箔(?!基板)|富喬|金居/i,['1802','1815','8358','1303']],
 ['矽光子與CPO',/矽光子|CPO|COUPE|光學引擎/i,['2330','3081','3363','4979','3450','3163','4908']],
 ['機器人',/機器人|減速機|伺服馬達/i,['2049','1590','4576','1536','4583','2233','4571','4540']],
 ['航運',/航運|貨櫃運價|散裝航運/i,['2603','2609','2615','2606','2637','2605']],
 ['金融',/銀行|金控|保險|證券/i,['2881','2882','2891','2886','2880','2883','2884','2885','2887','2890','2892','2801','2834','5876','5880','2889']],
 ['鋼鐵',/鋼鐵|鋼價|鋼材/i,['2002','2014','2027','2006','2023','2031','2015']],
 ['儲能與電源',/儲能|BBU|HVDC|UPS/i,['2308','6781','3211','6121','3323']],
 ['PCB與材料',/銅箔基板|PCB|CCL|載板/i,['2383','3037','8046','2368','6274']],
 ['車用電子',/車用電子|電動車|自駕|ADAS|車載/i,['2317','2308','2355','3665','2231','1536','2241','2497','3552','2252','7788','3717','1568']],
 ['電力與電網',/電網|重電|變壓器|電力設備/i,['1513','1519','1503','1504','2308','2371','1514']],
 ['生技醫療',/新藥|臨床試驗|生技/i,['6446','6472','1795','4123','4743','4142','4162']],
 ['消費電子',/智慧手機|iPhone|手機市場|筆電/i,['2317','2382','2357','4938','3008','2353','2356','2376','2377','2352','2354']],
];
export const aliases={'1303':'南亞塑膠','1503':'士電','1504':'東元','1513':'中興電','1514':'亞力','1519':'華城','1536':'和大','1568':'倉佑','1590':'亞德客','1795':'美時','1802':'台玻','1815':'富喬','2002':'中鋼','2014':'中鴻','2015':'豐興','2023':'燁輝','2027':'大成鋼','2031':'新光鋼','2049':'上銀','2231':'為升','2233':'宇隆','2241':'艾姆勒','2252':'為昇科','2308':'台達電|Delta Electronics','2313':'華通','2314':'台揚','2316':'楠梓電','2317':'鴻海|Foxconn','2327':'國巨','2330':'台積電|臺積電|TSMC','2332':'友訊','2337':'旺宏','2344':'華邦電','2345':'智邦','2352':'佳世達','2354':'鴻準','2355':'敬鵬','2356':'英業達','2357':'華碩','2368':'金像電','2376':'技嘉','2377':'微星','2382':'廣達|Quanta','2383':'台光電|Elite Material','2395':'研華','2397':'友通','2408':'南亞科','2419':'仲琦','2421':'建準','2449':'京元電','2453':'凌群','2454':'聯發科','2472':'立隆電','2480':'敦陽科','2497':'怡利電','2605':'新興','2606':'裕民','2609':'陽明','2615':'萬海','2618':'長榮航太','2634':'漢翔','2637':'慧洋','2801':'彰銀','2834':'台企銀','2880':'華南金','2881':'富邦金','2882':'國泰金','2883':'凱基金','2884':'玉山金','2885':'元大金','2886':'兆豐金','2887':'台新金','2889':'國票金','2890':'永豐金','2891':'中信金','2892':'第一金','3004':'豐達科','3006':'晶豪科','3008':'大立光','3017':'奇鋐','3029':'零壹','3035':'智原','3037':'欣興','3044':'健鼎','3081':'聯亞','3131':'弘塑','3163':'波若威','3189':'景碩','3211':'順達','3231':'緯創','3260':'威剛','3323':'加百裕','3324':'雙鴻','3338':'泰碩','3380':'明泰','3443':'創意','3450':'聯鈞','3491':'昇達科','3515':'華擎','3533':'嘉澤','3552':'同致','3653':'健策','3661':'世芯','3680':'家登','3711':'日月光投控','3717':'聯嘉','4123':'晟德','4142':'國光生','4162':'智擎','4540':'全球傳動','4541':'晟田','4571':'鈞興','4572':'駐龍','4576':'大銀微','4583':'台灣精銳','4743':'合一','4908':'前鼎','4938':'和碩','4958':'臻鼎','4979':'華星光','5351':'鈺創','5388':'中磊','5469':'瀚宇博','5876':'上海商銀','5880':'合庫金','6121':'新普','6140':'訊達','6166':'凌華','6213':'聯茂','6214':'精誠','6245':'立端','6274':'台燿','6285':'啟碁','6414':'樺漢','6446':'藥華藥','6472':'保瑞','6579':'研揚','6669':'緯穎','6670':'復盛','6672':'騰輝','6690':'安碁','6922':'宸曜','7788':'松川','8046':'南電','8050':'廣積','8210':'勤誠','8222':'寶一','8299':'群聯','8358':'金居','8924':'大田','8996':'高力','9914':'美利達','9921':'巨大'};
const norm=s=>s.toLowerCase().replace(/臺/g,'台').replace(/[\s\p{P}\p{S}]/gu,'');
export const articleText=a=>[a.title,a.summary].filter(Boolean).join(' ');
export function match(title,companies,summary=''){const text=title+' '+summary;const found=new Map();for(const c of companies){const short=c.name.replace(/股份有限公司$|有限公司$/,'');const variants=[short];if(/國際$/.test(short)&&short.length-2>=3)variants.push(short.slice(0,-2));const names=[...variants,...(aliases[c.ticker]||'').split('|')].filter(n=>n.length>=2);const named=names.some(n=>norm(text).includes(norm(n)));const coded=new RegExp('(?:股票代號|股號|代號)\\s*[:：]?\\s*'+c.ticker+'(?!\\d)|[（(]'+c.ticker+'[）)]').test(text);if(named||coded)found.set(c.ticker,{ticker:c.ticker,name:c.name,market:c.market,relation:'direct',reasons:['標題或摘要提及公司名稱、別名或明確股票代號']});}for(const [label,re,tickers] of themes){if(!re.test(text))continue;for(const ticker of tickers){const c=companies.find(x=>x.ticker===ticker);if(!c)continue;const v=found.get(ticker)||{ticker,name:c.name,market:c.market,relation:'thematic',reasons:[]};v.reasons.push(label+'：候選產業關聯，未驗證供應關係');found.set(ticker,v);}}return [...found.values()].sort((a,b)=>Number(b.relation==='direct')-Number(a.relation==='direct')||a.ticker.localeCompare(b.ticker));}
export function direction(title){const pos=/需求成長|需求強勁|擴產|擴大投資|資本支出增加|營收成長|上修|訂單增加/;const neg=/需求疲弱|需求下滑|下修|停產|禁令|出口管制|裁員|供應中斷|虧損/;return pos.test(title)&&!neg.test(title)?'正向線索':neg.test(title)&&!pos.test(title)?'負向線索':'不確定';}
async function main(){if(!base||!key)throw Error('Missing Supabase secrets');const companies=await all('companies?select=ticker,name,market&active_common=eq.true&order=ticker');if(!companies.length)throw Error('No active companies');const since=new Date(Date.now()-30*86400000).toISOString();const articles=await all(`news_articles?select=id,title,url,source_id,published_at,summary&published_at=gte.${encodeURIComponent(since)}&order=published_at.desc,id.asc`);const seen=new Set(),events=[];for(const a of articles){if(!a.title||!a.url)continue;const n=norm(a.title);if(seen.has(n))continue;seen.add(n);const links=match(a.title,companies,a.summary);if(!links.length)continue;const {summary,...meta}=a;events.push({...meta,direction:direction(a.title),links});}const payload={generated_at:new Date().toISOString(),scanned:articles.length,oldest:articles.at(-1)?.published_at||null,sources:Object.fromEntries([...new Set(articles.map(a=>a.source_id))].map(k=>[k,articles.filter(a=>a.source_id===k).length])),events};await api('gmi_event_snapshot?on_conflict=id',{method:'POST',headers:{...headers,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id:1,payload})});console.log(`Events: scanned=${articles.length}, matched=${events.length}, links=${events.reduce((n,x)=>n+x.links.length,0)}`);}
if(process.argv.includes('--test')){const c=[{ticker:'2330',name:'台灣積體電路製造股份有限公司',market:'TWSE'},{ticker:'2317',name:'鴻海精密工業股份有限公司',market:'TWSE'}];if(match('台積電先進製程',c)[0]?.relation!=='direct'||match('AI伺服器需求成長',c)[0]?.ticker!=='2317'||direction('需求成長但下修')!=='不確定')throw Error('test failed');console.log('rule tests passed');}else if(process.argv[1]?.endsWith('/events.mjs')) await main();
