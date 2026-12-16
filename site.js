import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const config=window.GMI_CONFIG||{};
const notice=document.getElementById('notice');
const rootContent=document.getElementById('content');
let content=rootContent;
let headerStats=null; // V2.20.0 頁首三卡移到資料更新頁，refresh 存值供該頁渲染
const configured=config.supabaseUrl?.startsWith('https://')&&!config.supabaseUrl.includes('YOUR-PROJECT')&&config.supabaseAnonKey&&!config.supabaseAnonKey.includes('YOUR-');
const db=configured?createClient(config.supabaseUrl,config.supabaseAnonKey):null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Date(v).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):'未提供';
const validUrl=u=>{try{const x=new URL(u);return ['https:','http:'].includes(x.protocol)?x.href:'#'}catch{return '#'}};
const fmt=n=>n==null?'—':Number(n).toLocaleString('zh-TW',{maximumFractionDigits:2});
const tone=n=>n==null?'':Number(n)>0?'pos':Number(n)<0?'neg':'flat';
const shortName=n=>String(n??'').replace(/股份有限公司$|有限公司$/,'');
// V2.9.7 本益比與同業中位數（簡化版）：不算歷史平均，只比當下本益比與同業中位數
function validPe(v){const n=Number(v);return Number.isFinite(n)&&n>0?n:null}
function medianOf(values){const a=(values||[]).map(Number).filter(x=>Number.isFinite(x)&&x>0).sort((x,y)=>x-y);if(!a.length)return null;const m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2}
// V2.9.8 個股對話框 MA 補算：快照缺值時用有效收盤價序列補算，不改圖表
function numOrNull(v){if(v==null||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null}
function avgLastNums(values,n){const a=(values||[]).map(Number).filter(x=>Number.isFinite(x));if(a.length<n)return null;return a.slice(-n).reduce((s,x)=>s+x,0)/n}
function avgLastCloses(rows,n){const a=(rows||[]).map(x=>Number(x?.close)).filter(x=>Number.isFinite(x)&&x>0);if(a.length<n)return null;return a.slice(-n).reduce((s,x)=>s+x,0)/n}
function avgLastVolumes(rows,n){const a=(rows||[]).map(x=>Number(x?.volume)).filter(x=>Number.isFinite(x)&&x>=0);if(a.length<n)return null;return a.slice(-n).reduce((s,x)=>s+x,0)/n}
function fallbackMa(stock,rows){const pick=(k,n,calc)=>{const v=numOrNull(stock?.[k]);return v!=null?v:calc(n)};return {ma5:pick('ma5',5,n=>avgLastCloses(rows,n)),ma10:pick('ma10',10,n=>avgLastCloses(rows,n)),ma20:pick('ma20',20,n=>avgLastCloses(rows,n)),ma60:pick('ma60',60,n=>avgLastCloses(rows,n)),avg_volume5:pick('avg_volume5',5,n=>avgLastVolumes(rows,n)),avg_volume20:pick('avg_volume20',20,n=>avgLastVolumes(rows,n))}}
// V2.9.9 K 線圖：紅漲綠跌，MA5/MA20 用完整有效收盤序列計算後再切顯示區間
const K_UP='#ff5a5a',K_DOWN='#2ee6a8',K_MA5='#fbbf24',K_MA20='#38bdf8';
function posNum(v){const n=numOrNull(v);return n!=null&&n>0?n:null}
function candleOf(row){const close=posNum(row?.close)??0;const open=posNum(row?.open)??close;const high=Math.max(posNum(row?.high)??close,open,close);const low=Math.min(posNum(row?.low)??close,open,close);return {open,high,low,close,up:close>=open}}
function maSeries(rows,n){const closes=(rows||[]).map(x=>posNum(x?.close));return closes.map((v,i)=>{if(i<n-1)return null;const w=closes.slice(i-n+1,i+1);return w.some(x=>x==null)?null:w.reduce((a,x)=>a+x,0)/n})}
function maSegments(values,X,Y){const segs=[];let cur=[];(values||[]).forEach((v,i)=>{if(v==null||!Number.isFinite(v)){if(cur.length)segs.push(cur);cur=[]}else cur.push([X(i),Y(v)])});if(cur.length)segs.push(cur);return segs}
function chartModel(rows,range){const all=rows||[];const start=range==='all'?0:Math.max(0,all.length-Number(range));const data=all.slice(start);const cs=data.map(candleOf);const hi=cs.length?Math.max(...cs.map(c=>c.high)):0;const lo=cs.length?Math.min(...cs.map(c=>c.low)):0;const span=hi-lo;const pad=span>0?span*0.05:Math.max(hi*0.02,0.01);const top=hi+pad,bottom=lo-pad;const maxVol=Math.max(1,...data.map(x=>Number(x.volume)||0));const X=i=>data.length<=1?400:45+i*710/(data.length-1);const Y=v=>25+(top-v)*150/(top-bottom);const step=data.length>1?710/(data.length-1):710;const bw=Math.max(1,Math.min(14,step*0.65));const candles=cs.map((c,i)=>{const vol=Number(data[i].volume);const volH=Number.isFinite(vol)&&vol>0?65*vol/maxVol:0;return {...c,cx:X(i),bw,bodyY:Math.min(Y(c.open),Y(c.close)),bodyH:Math.max(1,Math.abs(Y(c.open)-Y(c.close))),wickY1:Y(c.high),wickY2:Y(c.low),volY:270-volH,volH}});return {data,start,hi,lo,top,bottom,pad,maxVol,X,Y,candles,ma5Segs:maSegments(maSeries(all,5).slice(start),X,Y),ma20Segs:maSegments(maSeries(all,20).slice(start),X,Y)}}
function pickLatestValuation(rows){const map=new Map();for(const r of rows||[]){const pe=validPe(r?.payload?.pe);if(pe==null||!r?.period||!r?.ticker)continue;const cur=map.get(r.ticker);if(!cur||r.period>cur.period)map.set(r.ticker,{pe,period:r.period});}return map}
function peRatio(pe,median){const p=validPe(pe),m=validPe(median);return p==null||m==null?null:p/m}
function computePeerMedians(themePayload,valuationMap){const rows=themePayload?.windows?.[7]?.rows||[];const out=new Map();for(const r of rows){if(!r?.industry||!Array.isArray(r.members))continue;const pes=r.members.map(m=>validPe(valuationMap.get(m.ticker)?.pe)).filter(x=>x!=null);if(pes.length<5)continue;const med=medianOf(pes);if(med==null)continue;for(const m of r.members){const cur=out.get(m.ticker);if(!cur||pes.length>cur.n)out.set(m.ticker,{median:med,themeName:r.name,n:pes.length});}}return out}
function peCells(ticker,valuationMap,peerMap){const v=valuationMap.get(ticker);const peer=peerMap.get(ticker);const pe=v?.pe??null;const med=peer?.median??null;return {pe,med,ratio:peRatio(pe,med),period:v?.period??null,themeName:peer?.themeName??null,n:peer?.n??null}}
async function fetchValuationFor(tickers){const map=new Map();const list=[...new Set((tickers||[]).filter(Boolean))];for(let i=0;i<list.length;i+=100){const chunk=list.slice(i,i+100);for(let off=0;;off+=500){const r=await db.from('gmi_fundamentals').select('ticker,period,payload').eq('kind','valuation').in('ticker',chunk).order('period',{ascending:false}).range(off,off+499);if(r.error)throw r.error;const part=pickLatestValuation(r.data||[]);for(const [k,v] of part){const cur=map.get(k);if(!cur||v.period>cur.period)map.set(k,v);}if((r.data||[]).length<500)break;}}return map}
async function loadPePeerData(){try{const p=await themeData();if(!p)return {peerMap:new Map(),valuationMap:new Map(),valDate:null};const rows=p?.windows?.[7]?.rows||[];const memberTickers=[...new Set(rows.filter(r=>r?.industry&&Array.isArray(r.members)).flatMap(r=>r.members.map(m=>m.ticker)).filter(Boolean))];const valuationMap=await fetchValuationFor(memberTickers);const peerMap=computePeerMedians(p,valuationMap);const valDate=[...valuationMap.values()].reduce((a,x)=>!a||x.period>a?x.period:a,null);return {peerMap,valuationMap,valDate};}catch(e){return {peerMap:new Map(),valuationMap:new Map(),valDate:null};}}
let active='home';
async function query(table,select='*',limit=50,order){let q=db.from(table).select(select).limit(limit);if(order)q=q.order(order,{ascending:false});const r=await q;if(r.error)throw r.error;return r.data||[]}
async function count(table){const {count,error}=await db.from(table).select('*',{count:'exact',head:true});if(error)throw error;return count??0}
async function refresh(){
 if(!db){notice.textContent='尚未設定 Supabase：請確認 config.js 的公開金鑰。';content.textContent='請依 README 完成部署。';return}
 notice.textContent='正在讀取 Supabase 已儲存資料…';
 try{
  const [newsCount,stockCount,logs,twseLog,latestPrice]=await Promise.all([
   count('news_articles'),count('stock_prices'),query('sync_logs','source_id,status,finished_at',1,'finished_at'),
   db.from('sync_logs').select('status,detail,finished_at').eq('source_id','twse').order('finished_at',{ascending:false}).limit(1),
   db.from('stock_prices').select('trade_date').order('trade_date',{ascending:false}).limit(1)
  ]);
  if(twseLog.error)throw twseLog.error;
  if(latestPrice.error)throw latestPrice.error;
  headerStats={newsCount,stockCount,syncStatus:logs[0]?.status==='success'?'成功':logs[0]?.status==='error'?'失敗':logs[0]?.status==='partial'?'部分完成':logs[0]?.status==='stale'?'來源未更新':'尚無紀錄'};
  const setStat=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v};
  setStat('newsCount',fmt(newsCount));setStat('stockCount',fmt(stockCount));setStat('syncStatus',headerStats.syncStatus);
  const priceDay=latestPrice.data?.[0]?.trade_date??'無資料';
  const t=twseLog.data?.[0];
  const priceStatus='（資料庫最大日期，不代表全市場完整）';
  notice.textContent=`最新行情交易日：${priceDay}${priceStatus}｜最近同步：${date(logs[0]?.finished_at)}。重新讀取僅查詢 Supabase，不會觸發擷取。`;
  await show(active);
 }catch(e){notice.textContent='讀取失敗：'+e.message;content.textContent='請檢查 Supabase 網址、RLS 和資料表設定。'}
}
async function stockView(){
 content.innerHTML='<h2>台股行情與技術指標</h2><div id="coverage"></div><p class="subnote">僅現行普通股；以資料庫全市場日期對齊，缺值不估算。未驗證交易日曆，整市場缺日仍可能影響指標。均量含當日，價格未還原權息。</p><input id="tickerSearch" placeholder="輸入股票代號" maxlength="6"><div id="stockTable" class="tablewrap"></div><button id="prevPage">上一頁</button> <button id="nextPage">下一頁</button> <span id="pageInfo"></span>';
 const input=document.getElementById('tickerSearch'),target=document.getElementById('stockTable'),coverage=document.getElementById('coverage'),prev=document.getElementById('prevPage'),next=document.getElementById('nextPage'),info=document.getElementById('pageInfo');
 let page=0,seq=0,t;
 db.rpc('gmi_coverage',{p_days:1}).then(r=>{coverage.textContent=r.error?'完整度讀取失敗：'+r.error.message:(r.data||[]).map(x=>`${x.market} ${x.trade_date}：${x.received}/${x.expected} (${fmt(x.coverage_pct)}%)`).join(' ｜ ')});
 async function render(){const id=++seq,needle=input.value.trim();prev.disabled=next.disabled=true;if(!/^\d{0,6}$/.test(needle)){target.textContent='請輸入數字代號';return}target.textContent='讀取中…';try{const r=await db.rpc('gmi_metrics',{p_prefix:needle,p_offset:page*50,p_limit:51});if(id!==seq)return;if(r.error)throw r.error;const rows=r.data||[];const fields=['close','return1','return3','return5','return10','return20','return60','ma5','ma10','ma20','ma60','volume','avg_volume5','avg_volume20','volume_ratio'];const labels=['收盤','1日%','3日%','5日%','10日%','20日%','60日%','MA5','MA10','MA20','MA60','成交量','5日均量','20日均量','均量比'];target.innerHTML='<table><thead><tr><th>代號</th><th>名稱</th><th>最後有效日</th><th>狀態</th>'+labels.map(x=>`<th>${x}</th>`).join('')+'</tr></thead><tbody>'+rows.slice(0,50).map(x=>`<tr><td>${esc(x.ticker)}</td><td><button class="stocklink" data-ticker="${esc(x.ticker)}" title="${esc(x.name)}">${esc(shortName(x.name))}</button></td><td>${esc(x.trade_date||'—')}</td><td>${x.trade_date&&x.trade_date===x.market_date?'當日有價':'缺當日行情'}</td>${fields.map(k=>`<td class="${k.startsWith('return')?tone(x[k]):''}">${fmt(x[k])}${k.startsWith('return')&&x[k]!=null?'%':''}</td>`).join('')}</tr>`).join('')+'</tbody></table>';target.querySelectorAll('.stocklink').forEach(b=>b.onclick=()=>openStock(rows.find(x=>x.ticker===b.dataset.ticker)));info.textContent=`第 ${page+1} 頁`;prev.disabled=page===0;next.disabled=rows.length<=50;}catch(e){if(id===seq)target.textContent='讀取失敗：'+e.message}}
 input.addEventListener('input',()=>{clearTimeout(t);page=0;++seq;t=setTimeout(render,300)});prev.onclick=()=>{if(page>0){page--;render()}};next.onclick=()=>{page++;render()};await render();
}
// V2.20.0 分頁合併第2批：模式容器，原 view 內容原樣搬移，只換渲染容器
async function modeView(modes){
 rootContent.innerHTML='<nav class="tabs modetabs">'+modes.map(([k,label])=>`<button data-mode="${k}">${label}</button>`).join('')+'</nav><div id="modeBody">讀取中…</div>';
 const body=document.getElementById('modeBody');
 async function pick(key){
  rootContent.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===key));
  content=body;body.textContent='讀取中…';
  try{await modes.find(m=>m[0]===key)[2]()}catch(e){if(body.isConnected)body.textContent='讀取失敗：'+e.message}
 }
 rootContent.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>pick(b.dataset.mode));
 await pick(modes[0][0]);
}
async function newsBriefView(){
  const r=await db.from('market_briefs').select('brief_date,kind,category,title,summary,importance_score,source_urls,generated_at').order('brief_date',{ascending:false}).order('importance_score',{ascending:false}).limit(100);
  if(r.error)throw r.error;
  const all=r.data||[],day=all[0]?.brief_date,rows=all.filter(x=>x.brief_date===day);
  const section=(kind,heading)=>{const items=rows.filter(x=>x.kind===kind);return `<h3>${heading}（${items.length}）</h3>`+(items.length?items.map(x=>{const links=(Array.isArray(x.source_urls)?x.source_urls:[]).map(z=>`<a href="${esc(validUrl(z.url))}" target="_blank" rel="noopener noreferrer">${esc(z.source||'原始來源')}</a>`).join(' · ');return `<div class="item"><strong>${esc(x.title)}</strong><small>${esc(x.category)} · 重要性 ${esc(x.importance_score)}/100</small><p>${esc(x.summary)}</p><small>來源：${links||'未提供'}</small></div>`}).join(''):'本次沒有符合條件的事件。')};
  content.innerHTML='<h2>每日市場情報摘要</h2><p class="subnote">'+(day?'摘要日期：'+esc(day):'尚無摘要')+'｜規則式篩選與標題摘要，非 AI 全文分析；事件重要性不代表股價漲跌機率。新聞來源目前僅 TechNews。</p>'+(day?section('event','重大市場事件')+section('trend','產業與技術趨勢'):'請先在 Supabase 執行 sql/v20_briefs.sql，再到 GitHub Actions 執行 Market data sync 產生摘要。');
}
async function mopsView(){
  const rows=await query('mops_disclosures','ticker,title,url,published_at',60,'published_at');
  content.innerHTML='<h2>MOPS 重大訊息</h2><p class="muted">官方重大訊息同步；連結通往 MOPS 查詢入口。</p>'+(rows.length?rows.map(x=>`<div class="item"><a href="${esc(validUrl(x.url))}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a><small>${esc(x.ticker)} · ${esc(date(x.published_at))}</small></div>`).join(''):'目前無資料。');
}
async function statusView(){
 const stats=headerStats?`<div class="stats"><div class="stat">新聞筆數<strong id="newsCount">${fmt(headerStats.newsCount)}</strong></div><div class="stat">股票行情筆數<strong id="stockCount">${fmt(headerStats.stockCount)}</strong></div><div class="stat">最新同步狀態<strong id="syncStatus">${esc(headerStats.syncStatus)}</strong></div></div>`:'';
  const rows=await query('sync_logs','source_id,status,records_count,finished_at,detail',30,'finished_at');
  content.innerHTML='<h2>資料更新</h2>'+stats+'<h3>同步紀錄</h3><p class="muted">擷取新資料：GitHub → Actions → Manual market data sync → Run workflow。此頁的重新讀取按鈕只重新查詢 Supabase。</p>'+rows.map(x=>`<div class="item"><strong>${esc(x.source_id)} · ${esc(x.status)}</strong><small>${esc(date(x.finished_at))} · ${esc(x.records_count)} 筆 · ${esc(x.detail||'')}</small></div>`).join('');
}
async function show(tab){active=tab;content=rootContent;document.querySelectorAll('[data-tab]').forEach(b=>{const on=b.dataset.tab===tab;b.classList.toggle('active',on);if(on)b.scrollIntoView({block:'nearest',inline:'nearest'});});content.textContent='讀取中…';
 try{
 if(tab==='home')await homeView();
 else if(tab==='news')await modeView([['brief','情報摘要',newsBriefView],['events','新聞個股關聯',eventView],['mops','MOPS 公告',mopsView]]);
 else if(tab==='stocks')await stockView();
 else if(tab==='screen')await screenView();
 else if(tab==='themes')await themeView();
 else if(tab==='rank')await rankView();
 else if(tab==='flow')await modeView([['streak','連買連賣',instView],['divergence','背離',divView],['amount','金額排行',amtView]]);
 else if(tab==='combo')await modeView([['combo','組合篩選',comboView],['rev','只看營收動能',revView]]);
 else if(tab==='sent')await sentView();
 else if(tab==='verify')await modeView([['tracking','績效追蹤',trackingView],['backtest','歷史回測',backtestView]]);
 else await statusView();
 }catch(e){content.textContent='讀取失敗：'+e.message}
}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.tab)));
document.getElementById('reloadData').addEventListener('click',refresh);
refresh();

async function openStock(stock){
 const dialog=document.createElement('dialog');dialog.innerHTML=`<div class="detailhead"><h2>${esc(stock.ticker)} ${esc(shortName(stock.name))}</h2><button data-close>關閉</button></div><p class="muted">${esc(stock.name)}｜未還原權息；依有效行情序列繪圖，缺日不補值。</p><div class="detailstats">${[['收盤',stock.close],['MA5',stock.ma5],['MA10',stock.ma10],['MA20',stock.ma20],['MA60',stock.ma60]].map(([k,v])=>`<div>${k}<br><strong>${fmt(v)}</strong></div>`).join('')}</div><div><button data-range="20">20日</button> <button data-range="60">60日</button> <button data-range="all">全部</button></div><div class="chart">讀取中…</div>`;
 document.body.append(dialog);dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();const chart=dialog.querySelector('.chart');
 const tech=document.createElement('section');while(dialog.children.length>2)tech.append(dialog.children[2]);const tabs=document.createElement('nav');tabs.className='tabs';const extra=document.createElement('section');extra.hidden=true;dialog.append(tabs,tech,extra);for(const name of ['技術面','基本面','法人買賣','新聞與題材','重大公告']){const b=document.createElement('button');b.textContent=name;b.classList.toggle('active',name==='技術面');tabs.append(b);b.onclick=async()=>{tabs.querySelectorAll('button').forEach(z=>z.classList.toggle('active',z===b));tech.hidden=name!=='技術面';extra.hidden=name==='技術面';if(extra.hidden)return;const token=Symbol();extra.token=token;extra.textContent='讀取中…';try{const html=await stockExtra(stock.ticker,name);if(extra.token===token)extra.innerHTML=html}catch(e){if(extra.token===token)extra.textContent='讀取失敗：'+e.message}};}

 try{let rows=[];for(let offset=0;;offset+=500){const r=await db.from('stock_prices').select('trade_date,open,high,low,close,volume').eq('ticker',stock.ticker).order('trade_date',{ascending:false}).range(offset,offset+499);if(r.error)throw r.error;if(!dialog.isConnected)return;rows.push(...r.data);if(r.data.length<500)break;}rows=rows.reverse().filter(x=>x.close!=null&&Number(x.close)>0);if(!rows.length){chart.textContent='沒有有效行情';return}const fb=fallbackMa(stock,rows);const headStats=dialog.querySelector('.detailstats');if(headStats)headStats.innerHTML=[['收盤',stock.close],['MA5',fb.ma5],['MA10',fb.ma10],['MA20',fb.ma20],['MA60',fb.ma60]].map(([k,v])=>`<div>${k}<br><strong>${fmt(v)}</strong></div>`).join('');
 const prices=rows.map(x=>Number(x.close));const ema=(a,n)=>{let v;return a.map(x=>v=v===undefined?x:v+(x-v)*2/(n+1))};const e12=ema(prices,12),e26=ema(prices,26),dif=e12.map((v,i)=>v-e26[i]),signal=ema(dif,9);let gain=0,loss=0,rsi=null;for(let i=1;i<prices.length;i++){const d=prices[i]-prices[i-1];if(i<=14){gain+=Math.max(d,0)/14;loss+=Math.max(-d,0)/14}else{gain=(gain*13+Math.max(d,0))/14;loss=(loss*13+Math.max(-d,0))/14}if(i>=14)rsi=loss===0?(gain===0?50:100):100-100/(1+gain/loss)}
 function draw(range){if(!dialog.isConnected)return;const m=chartModel(rows,range);const data=m.data;const maLine=(segs,color)=>segs.map(seg=>seg.length===1?`<circle cx="${seg[0][0]}" cy="${seg[0][1]}" r="2" fill="${color}"/>`:`<polyline points="${seg.map(pt=>pt.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="1.5"/>`).join('');chart.innerHTML=`<p>有效行情 ${data.length} 筆｜${esc(data[0].trade_date)} ～ ${esc(data.at(-1).trade_date)}</p><svg viewBox="0 0 800 290" role="img" aria-label="K線圖，紅漲綠跌，含MA5與MA20均線及成交量"><text x="45" y="15" font-size="12">最高 ${fmt(m.hi)}</text><line x1="600" y1="11" x2="622" y2="11" stroke="${K_MA5}" stroke-width="2"/><text x="626" y="15" font-size="12" fill="${K_MA5}">MA5</text><line x1="672" y1="11" x2="694" y2="11" stroke="${K_MA20}" stroke-width="2"/><text x="698" y="15" font-size="12" fill="${K_MA20}">MA20</text><line x1="45" y1="180" x2="755" y2="180" stroke="#1e3a5c"/><defs><clipPath id="kclip"><rect x="45" y="20" width="710" height="160"/></clipPath></defs><g clip-path="url(#kclip)">${m.candles.map((c,i)=>`<line x1="${c.cx}" y1="${c.wickY1}" x2="${c.cx}" y2="${c.wickY2}" stroke="${c.up?K_UP:K_DOWN}"/><rect x="${c.cx-c.bw/2}" y="${c.bodyY}" width="${c.bw}" height="${c.bodyH}" fill="${c.up?K_UP:K_DOWN}"><title>${esc(data[i].trade_date)} 開${fmt(c.open)} 高${fmt(c.high)} 低${fmt(c.low)} 收${fmt(c.close)}</title></rect>`).join('')}${maLine(m.ma5Segs,K_MA5)}${maLine(m.ma20Segs,K_MA20)}</g><text x="45" y="195" font-size="12">最低 ${fmt(m.lo)}｜成交量</text>${m.candles.map(c=>c.volH>0?`<rect x="${c.cx-c.bw/2}" y="${c.volY}" width="${c.bw}" height="${c.volH}" fill="${c.up?K_UP:K_DOWN}" opacity="0.55"/>`:'').join('')}<text x="45" y="286" font-size="11">${esc(data[0].trade_date)}</text><text x="755" y="286" font-size="11" text-anchor="end">${esc(data.at(-1).trade_date)}</text></svg><div class="detailstats"><div>RSI14<br><strong>${fmt(rsi)}</strong></div><div>MACD DIF<br><strong>${fmt(rows.length>=35?dif.at(-1):null)}</strong></div><div>Signal<br><strong>${fmt(rows.length>=35?signal.at(-1):null)}</strong></div><div>5日均量<br><strong>${fmt(fb.avg_volume5)}</strong></div><div>20日均量<br><strong>${fmt(fb.avg_volume20)}</strong></div></div><p class="muted">K線紅漲綠跌，MA5、MA20 依完整有效收盤序列計算。RSI、MACD 依有效收盤序列計算，MACD 使用首筆價格初始化 EMA；歷史不足或缺日可能造成差異。MA 與均量依有效收盤價計算；快照有值時以快照為準，缺值時以有效收盤價補算。最後有效日：${esc(stock.trade_date||'—')}｜${stock.trade_date===stock.market_date?'當日有價':'缺當日行情'}</p>`;dialog.querySelectorAll('[data-range]').forEach(b=>b.classList.toggle('active',b.dataset.range===range));}
 dialog.querySelectorAll('[data-range]').forEach(b=>b.onclick=()=>draw(b.dataset.range));draw('60');
 }catch(e){chart.textContent='歷史行情讀取失敗：'+e.message}
}

async function screenView(){
 content.innerHTML=`<h2>全市場股票篩選器</h2><p class="subnote">僅最新資料庫交易日有價且有成交的現行普通股。未還原權息，交易日曆未驗證。成交金額為收盤價×成交股數估算；均量含當日。評分為未回測規則，非上漲機率。</p><div id="screenDate"></div><div class="screenfilters"><label>快速策略<select id="strategy"><option value="custom">自訂條件</option><option value="volume">成交量異常 ≥2倍</option><option value="momentum">5日漲幅 ≥5%</option><option value="cross20">突破MA20</option><option value="bull">多頭排列</option><option value="rebound">RSI低檔反彈</option><option value="macd_cross">MACD黃金交叉</option><option value="macd_down">MACD死亡交叉</option><option value="high20">20日新高</option><option value="high60">60日新高</option></select></label><label>市場<select id="screenMarket"><option value="all">全部</option><option>TWSE</option><option>TPEx</option></select></label><label>漲幅期間<select id="screenPeriod">${[1,3,5,10,20,60].map(n=>`<option ${n===5?'selected':''}>${n}</option>`).join('')}</select></label><label>最低漲幅 %<input id="screenGain" type="number" placeholder="不限"></label><label>最低量比<input id="screenVolume" type="number" min="0" step="0.1" placeholder="不限"></label><label>最低估算成交金額（萬元）<input id="screenMoney" type="number" min="0" value="3000"></label><label>排行榜／排序<select id="screenSort"><option value="score">技術評分</option><option value="return1">今日強勢</option><option value="return5">5日強勢</option><option value="return20">20日強勢</option><option value="volume_ratio">成交量異常</option><option value="turnover_proxy">資金活躍</option><option value="cross20">均線突破</option><option value="macd_cross">MACD黃金交叉</option><option value="weak">5日弱勢</option></select></label></div><div class="screenchecks"><label><input type="checkbox" id="screenAbove">站上MA20</label><label><input type="checkbox" id="screenMacd">MACD黃金交叉</label><label><input type="checkbox" id="screenRsi">RSI 50～70</label></div><p><button id="screenApply">套用篩選</button> <button id="screenReset">清除條件</button></p><div id="screenResults" class="tablewrap">讀取中…</div><button id="screenPrev">上一頁</button> <button id="screenNext">下一頁</button> <span id="screenPage"></span>`;
 const el=id=>document.getElementById(id),target=el('screenResults');let rows=[],page=0,filtered=[];
 const num=(x)=>x==null?null:Number(x),ge=(x,y)=>x!=null&&Number(x)>=y;
 function draw(){const subset=filtered.slice(page*20,page*20+20);target.innerHTML=`<p>符合 ${filtered.length} 檔｜每頁20檔</p><table><thead><tr>${['代號','名稱','評分','收盤','1日%','5日%','20日%','量比','估算成交額(萬)','RSI','DIF','Signal','風險'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${subset.map(x=>`<tr><td>${esc(x.ticker)}</td><td><button class="stocklink" data-ticker="${esc(x.ticker)}">${esc(shortName(x.name))}</button></td><td>${fmt(x.score)}</td><td>${fmt(x.close)}</td>${['return1','return5','return20'].map(k=>`<td class="${tone(x[k])}">${fmt(x[k])}</td>`).join('')}<td>${fmt(x.volume_ratio)}</td><td>${fmt(Number(x.turnover_proxy)/10000)}</td><td>${fmt(x.rsi)}</td><td>${fmt(x.dif)}</td><td>${fmt(x.signal)}</td><td>${esc(x.risk||'—')}</td></tr>`).join('')}</tbody></table>`;target.querySelectorAll('.stocklink').forEach(b=>b.onclick=()=>openStock({...subset.find(x=>x.ticker===b.dataset.ticker),market_date:subset.find(x=>x.ticker===b.dataset.ticker).trade_date}));el('screenPrev').disabled=page===0;el('screenNext').disabled=(page+1)*20>=filtered.length;el('screenPage').textContent=`第 ${page+1} 頁`;}
 function apply(){page=0;const st=el('strategy').value,m=el('screenMarket').value,period=el('screenPeriod').value,sort=el('screenSort').value;const pass=(x,id)=>el(id).value===''||ge(x,Number(el(id).value));filtered=rows.filter(x=>(m==='all'||x.market===m)&&pass(x['return'+period],'screenGain')&&pass(x.volume_ratio,'screenVolume')&&pass(Number(x.turnover_proxy)/10000,'screenMoney')&&(!el('screenAbove').checked||(x.ma20!=null&&Number(x.close)>Number(x.ma20)))&&(!el('screenMacd').checked||x.macd_cross===true)&&(!el('screenRsi').checked||(ge(x.rsi,50)&&Number(x.rsi)<=70))&&(st==='custom'||(st==='volume'?ge(x.volume_ratio,2):st==='momentum'?ge(x.return5,5):x[st]===true))&&(sort==='cross20'?(x.cross20===true||x.cross60===true):sort==='macd_cross'?x.macd_cross===true:x[sort==='weak'?'return5':sort]!=null));const key=sort==='weak'?'return5':(['cross20','macd_cross'].includes(sort)?'turnover_proxy':sort);filtered.sort((a,b)=>(sort==='weak'?1:-1)*(Number(a[key])-Number(b[key]))||a.ticker.localeCompare(b.ticker));draw();}
 try{for(let offset=0;;offset+=500){const r=await db.from('gmi_screen_snapshot').select('*').order('ticker').range(offset,offset+499);if(r.error)throw r.error;if(!target.isConnected)return;rows.push(...r.data);if(r.data.length<500)break;}const latest=await db.from('stock_prices').select('trade_date').order('trade_date',{ascending:false}).limit(1);if(latest.error)throw latest.error;if(!target.isConnected)return;if(!rows.length){target.textContent='尚無快照，請執行 Market data sync。';return}const day=rows[0].trade_date;if(rows.some(x=>x.trade_date!==day||x.generated_at!==rows[0].generated_at)||day!==latest.data?.[0]?.trade_date){target.textContent='快照過期或更新中，請重新同步後再讀取。';return}el('screenDate').textContent=`快照日期：${day}｜可篩選 ${rows.length} 檔｜計算時間：${date(rows[0].generated_at)}`;el('screenApply').onclick=apply;el('screenReset').onclick=()=>{el('strategy').value='custom';el('screenMarket').value='all';for(const id of ['screenGain','screenVolume','screenMoney'])el(id).value='';for(const id of ['screenAbove','screenMacd','screenRsi'])el(id).checked=false;apply()};el('screenPrev').onclick=()=>{if(page>0){page--;draw()}};el('screenNext').onclick=()=>{if((page+1)*20<filtered.length){page++;draw()}};apply();}catch(e){target.textContent='篩選器讀取失敗：'+e.message;}
}

async function eventView(){
 content.innerHTML='<h2>新聞事件與個股關聯</h2><p class="subnote">近30日新聞標題與摘要規則配對；產業關聯不是已確認供應鏈或訂單。方向為事件文字線索，不代表個股漲跌。僅合併正規化後相同標題，不保證跨媒體事件去重。</p><div id="eventMeta"></div><input id="eventSearch" placeholder="搜尋股票代號、名稱或新聞"><div id="eventResults">讀取中…</div><button id="eventPrev">上一頁</button> <button id="eventNext">下一頁</button>';
 const target=document.getElementById('eventResults'),meta=document.getElementById('eventMeta'),input=document.getElementById('eventSearch'),prev=document.getElementById('eventPrev'),next=document.getElementById('eventNext');
 try{const [r,latest]=await Promise.all([db.from('gmi_event_snapshot').select('payload').eq('id',1).maybeSingle(),db.from('stock_prices').select('trade_date').order('trade_date',{ascending:false}).limit(1)]);if(!target.isConnected)return;if(r.error)throw r.error;if(latest.error)throw latest.error;const data=r.data?.payload;if(!data){target.textContent='尚無事件快照，請執行 Market data sync。';prev.disabled=next.disabled=true;return;}
 const stocks=new Map();for(let offset=0;;offset+=500){const q=await db.from('gmi_screen_snapshot').select('*').order('ticker').range(offset,offset+499);if(q.error)throw q.error;if(!target.isConnected)return;for(const x of q.data)stocks.set(x.ticker,x);if(q.data.length<500)break;}
 const all=[...stocks.values()],fresh=all.length&&all.every(x=>x.trade_date===latest.data?.[0]?.trade_date&&x.generated_at===all[0].generated_at);if(!fresh)stocks.clear();
 meta.textContent=`分析時間：${date(data.generated_at)}｜掃描 ${data.scanned} 篇｜配對 ${data.events.length} 篇｜${fresh?'行情快照 '+all[0].trade_date:'行情快照未就緒'}`;
 let page=0;function draw(){const needle=input.value.trim().toLowerCase();const rows=data.events.filter(e=>!needle||e.title.toLowerCase().includes(needle)||e.links.some(l=>(l.ticker+' '+l.name+' '+shortName(l.name)).toLowerCase().includes(needle)));target.innerHTML=`<p>符合 ${rows.length} 篇｜第 ${page+1} 頁</p>`+rows.slice(page*10,page*10+10).map(e=>`<div class="item"><a href="${esc(validUrl(e.url))}" target="_blank" rel="noopener noreferrer">${esc(e.title)}</a><small>${esc(e.source_id)}｜${esc(date(e.published_at))}｜事件方向：${esc(e.direction)}</small><div class="tablewrap"><table><thead><tr>${['代號','公司','關聯','理由','收盤','5日%','量比','技術分','風險'].map(k=>`<th>${k}</th>`).join('')}</tr></thead><tbody>${e.links.map(l=>{const s=stocks.get(l.ticker);return `<tr><td>${esc(l.ticker)}</td><td>${s?`<button class="stocklink" data-ticker="${esc(l.ticker)}">${esc(shortName(l.name))}</button>`:esc(shortName(l.name))}</td><td>${l.relation==='direct'?'名稱提及':'產業關聯'}</td><td>${esc(l.reasons.join('；'))}</td><td>${fmt(s?.close)}</td><td class="${tone(s?.return5)}">${fmt(s?.return5)}</td><td>${fmt(s?.volume_ratio)}</td><td>${fmt(s?.score)}</td><td>${esc(s?.risk||'—')}</td></tr>`}).join('')}</tbody></table></div></div>`).join('');target.querySelectorAll('.stocklink').forEach(b=>b.onclick=()=>{const s=stocks.get(b.dataset.ticker);if(s)openStock({...s,market_date:s.trade_date});});prev.disabled=page===0;next.disabled=(page+1)*10>=rows.length;}
 input.oninput=()=>{page=0;draw()};prev.onclick=()=>{if(page>0){page--;draw()}};next.onclick=()=>{page++;draw()};draw();
 }catch(e){target.textContent='事件讀取失敗：'+e.message;prev.disabled=next.disabled=true;}
}

async function stockExtra(ticker,tab){
 if(tab==='法人買賣'){
  const r=await db.from('gmi_institutional_daily').select('trade_date,foreign_net,trust_net,dealer_net,total_net').eq('ticker',ticker).order('trade_date',{ascending:false}).limit(20);
  if(r.error)throw r.error;
  const rows=r.data||[];
  if(!rows.length)return '尚無法人資料，請先執行 Institutional history backfill (manual only) 或 Institutional data import (manual only) 補齊法人買賣資料。';
  const sum=(a,k)=>a.reduce((n,x)=>n+(Number(x[k])||0),0);
  const keys=['foreign_net','trust_net','dealer_net','total_net'];
  let streak=0,dir=0;
  for(const x of rows){const v=Number(x.total_net)||0;if(!v)break;const d=v>0?1:-1;if(!dir)dir=d;if(d!==dir)break;streak++;}
  const streakText=dir>0?`連續買超 ${streak} 天`:dir<0?`連續賣超 ${streak} 天`:'當日合計為 0，無連續買賣超';
  const sumRow=(a,label)=>`<tr><td>${label}</td>${keys.map(k=>`<td class="${tone(sum(a,k))}">${fmt(sum(a,k))}</td>`).join('')}</tr>`;
  return `<h3>法人買賣超（股數）</h3><p class="muted">資料來源：TWSE 三大法人買賣超、TPEx 法人買賣；合計 = 外資＋投信＋自營商。買超紅色、賣超綠色。缺日不補值，僅顯示資料庫已有日期。</p><p><strong>${esc(streakText)}</strong>｜最新日 ${esc(rows[0].trade_date)}｜共 ${rows.length} 個交易日</p><div class="tablewrap"><table><thead><tr><th>區間</th><th>外資</th><th>投信</th><th>自營商</th><th>合計</th></tr></thead><tbody>${sumRow(rows.slice(0,5),'近5日')}${sumRow(rows,'近20日')}</tbody></table></div><div class="tablewrap"><table><thead><tr><th>日期</th><th>外資</th><th>投信</th><th>自營商</th><th>合計</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.trade_date)}</td>${keys.map(k=>`<td class="${tone(x[k])}">${fmt(x[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 }
 if(tab==='新聞與題材'){const [p,r]=await Promise.all([themeData(),db.from('gmi_event_snapshot').select('payload').eq('id',1).maybeSingle()]);if(r.error)throw r.error;const e=r.data?.payload;const rows=(p?.windows?.[7]?.rows||[]).filter(x=>x.members.some(m=>m.ticker===ticker)||x.candidates?.includes(ticker));const map=new Map();for(const a of e?.events||[]){const l=a.links.find(l=>l.ticker===ticker);if(l)map.set(a.id,{...a,relation:l.relation,reasons:l.reasons});}for(const x of rows.filter(x=>!x.industry)){for(const a of x.articles||[]){if(!map.has(a.id))map.set(a.id,{...a,relation:"thematic",reasons:[x.name+"：題材新聞候選，非個股直接利多"]});}}const articles=[...map.values()].sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at));return `<h3>關聯題材</h3><p>${rows.map(x=>esc(x.name)+'（綜合 '+fmt(x.score)+' / 新聞 '+fmt(x.newsScore)+' / 市場 '+fmt(x.market)+'）').join(' ｜ ')||'尚無題材快照'}</p><p class="muted">候選關聯非供應鏈證明。新聞掃描 ${e?.scanned??0} 篇｜來源 ${esc(Object.entries(e?.sources||{}).map(([k,v])=>k+': '+v).join('、')||'未知')}｜最早 ${esc(e?.oldest?date(e.oldest):'未知')}</p><h3>近期新聞（近30日，去重）</h3>`+(articles.map(a=>`<div class="item"><a href="${esc(validUrl(a.url))}" target="_blank" rel="noopener noreferrer">${esc(a.title)}</a><small>${esc(date(a.published_at))}｜${esc(a.source_id)}｜${a.relation==='direct'?'直接提及':'產業相關'}｜${esc(a.reasons.join('；'))}</small></div>`).join('')||(!e?'尚未建立新聞快照':!e.scanned?'資料庫區間內無已擷取新聞':'已擷取新聞中未配對此股；不代表市場沒有相關新聞'));}
 if(tab==='重大公告'){const r=await db.from('mops_disclosures').select('title,published_at,url').eq('ticker',ticker).order('published_at',{ascending:false}).limit(30);if(r.error)throw r.error;return r.data.map(e=>`<div class="item"><strong>${esc(e.title)}</strong><small>${esc(date(e.published_at))}｜<a href="${esc(validUrl(e.url))}" target="_blank" rel="noopener noreferrer">MOPS 查詢入口</a></small></div>`).join('')||'尚無已同步公告';}
 const result=await Promise.all([...['revenue','valuation','financial'].map(kind=>db.from('gmi_fundamentals').select('period,payload,source,fetched_at').eq('ticker',ticker).eq('kind',kind).order('period',{ascending:false}).limit(kind==='revenue'?24:1)),themeData().catch(()=>null)]);for(const r of result.slice(0,3))if(r.error)throw r.error;const [rev,val,fin]=result.slice(0,3).map(r=>r.data);const themePayload=result[3];const a=rev[0]?.payload||{},v=val[0]?.payload||{},f=fin[0]?.payload||{};const themeRows=themePayload?.windows?.[7]?.rows||[];const peerTickers=[...new Set(themeRows.filter(r=>r?.industry&&Array.isArray(r.members)&&r.members.some(m=>m.ticker===ticker)).flatMap(r=>r.members.map(m=>m.ticker)).filter(Boolean))];let peerMap=new Map();if(peerTickers.length){const pv=await fetchValuationFor([...new Set([...peerTickers,ticker])]);peerMap=computePeerMedians(themePayload,pv);}const peer=peerMap.get(ticker);const peerRatio=peRatio(validPe(v.pe),peer?.median);const stats=(items)=>`<div class="detailstats">${items.map(([k,x])=>`<div>${esc(k)}<br><strong>${fmt(x)}</strong></div>`).join('')}</div>`;const source=r=>r?`<p class="muted">資料期別 ${esc(r.period)}｜<a href="${esc(validUrl(r.source))}" target="_blank" rel="noopener noreferrer">官方來源</a></p>`:'<p>尚無資料</p>';return '<h3>月營收（千元）</h3>'+source(rev[0])+stats([['當月營收',a.revenue],['YoY %',a.yoy],['MoM %',a.mom],['累計營收',a.cumulative],['累計 YoY %',a.cumulative_yoy]])+'<details><summary>歷史月營收明細（展開）</summary><div class="tablewrap"><table><tr><th>月份</th><th>營收（千元）</th><th>YoY %</th></tr>'+rev.map(r=>`<tr><td>${esc(r.period)}</td><td>${fmt(r.payload.revenue)}</td><td>${fmt(r.payload.yoy)}</td></tr>`).join('')+'</table></div></details><h3>估值</h3>'+source(val[0])+stats([['本益比',v.pe],['股價淨值比',v.pb],['殖利率 %',v.yield],['同業中位數',peer?.median??null],['本益比/同業',peerRatio]])+(peer?'<p class="muted">同業：'+esc(peer.themeName)+'（'+peer.n+' 檔）｜比值低於 1 代表比同業便宜，高於 1 代表比同業貴，僅供比較，不代表低估或高估。</p>':'<p class="muted">尚無同業中位數（未歸入產業族群，或族群有效樣本不足 5 檔）。</p>')+'<p class="muted">歷史本益比資料目前只有 5 天（2026-12-02～12-10），還不夠算歷史平均，先用同業中位數比較。</p>'+'<h3>財報（一般業，官方申報口徑）</h3>'+source(fin[0])+stats([['申報 EPS',f.reported_eps],['營收',f.revenue],['毛利',f.gross_profit],['營業利益',f.operating_profit],['毛利率 %',f.revenue>0&&f.gross_profit!=null?100*f.gross_profit/f.revenue:null],['營業利益率 %',f.revenue>0&&f.operating_profit!=null?100*f.operating_profit/f.revenue:null]])+historyChart(rev.map(r=>({...r,payload:{revenue:r.payload.revenue==null?null:r.payload.revenue/100000}})),'revenue','月營收（億元）')+'<p class="muted">最新財報採官方申報口徑，缺值不估算。完整財報請至 <a href="https://mops.twse.com.tw/mops/#/web/home" target="_blank" rel="noopener noreferrer">公開資訊觀測站（MOPS）</a> 查詢。</p>';
}
async function themeData(){const r=await db.from('gmi_theme_snapshot').select('payload').eq('id',1).maybeSingle();if(r.error)throw r.error;return r.data?.payload;}
function themeNews(r){return r.articles.map(a=>`<div class="item"><a href="${esc(validUrl(a.url))}" target="_blank" rel="noopener noreferrer">${esc(a.title)}</a><small>${esc(date(a.published_at))}｜${esc(a.source_id)}｜${esc(a.direction)}</small></div>`).join('');}
// V2.12.0 題材資金流向：法人估算金額加到熱門題材頁，只顯示、不改題材熱度評分
function computeThemeFlows(themeRows,instRows,closeMap){
 const inst=instRows||[];
 const dates=[...new Set(inst.map(r=>r?.trade_date).filter(Boolean))].sort().reverse();
 const dates5=dates.slice(0,5),latestDate=dates[0]||null;
 const byKey=new Map();
 for(const r of inst){if(r?.ticker&&r?.trade_date)byKey.set(r.ticker+'|'+r.trade_date,r);}
 function memberAmount(ticker,dateList){
  const close=closeMap?.get(ticker);
  if(close==null)return null;
  const sums={foreign:0,trust:0,dealer:0,total:0};
  const seen={foreign:false,trust:false,dealer:false,total:false};
  for(const day of dateList){
   const r=byKey.get(ticker+'|'+day);
   if(!r)continue;
   const f=numOrNull(r.foreign_net),t=numOrNull(r.trust_net),d=numOrNull(r.dealer_net);
   let tot=numOrNull(r.total_net);
   if(tot==null&&(f!=null||t!=null||d!=null))tot=(f||0)+(t||0)+(d||0);
   if(f!=null){sums.foreign+=f*close;seen.foreign=true;}
   if(t!=null){sums.trust+=t*close;seen.trust=true;}
   if(d!=null){sums.dealer+=d*close;seen.dealer=true;}
   if(tot!=null){sums.total+=tot*close;seen.total=true;}
  }
  if(!seen.total)return null;
  const yi=k=>seen[k]?sums[k]/100000000:null;
  return {foreign:yi('foreign'),trust:yi('trust'),dealer:yi('dealer'),total:yi('total')};
 }
 const flows=(themeRows||[]).map(row=>{
  const members=[...new Map((row?.members||[]).filter(m=>m?.ticker).map(m=>[m.ticker,m])).values()];
  const acc={latest:0,flow5:0,foreign5:0,trust5:0,dealer5:0};
  const seen={latest:false,foreign5:false,trust5:false,dealer5:false};
  let counted=0;
  for(const m of members){
   const a5=memberAmount(m.ticker,dates5);
   if(a5){
    counted++;acc.flow5+=a5.total;
    if(a5.foreign!=null){acc.foreign5+=a5.foreign;seen.foreign5=true;}
    if(a5.trust!=null){acc.trust5+=a5.trust;seen.trust5=true;}
    if(a5.dealer!=null){acc.dealer5+=a5.dealer;seen.dealer5=true;}
   }
   const a1=latestDate?memberAmount(m.ticker,[latestDate]):null;
   if(a1){acc.latest+=a1.total;seen.latest=true;}
  }
  return {name:row?.name||null,latest:seen.latest?acc.latest:null,flow5:counted?acc.flow5:null,foreign5:seen.foreign5?acc.foreign5:null,trust5:seen.trust5?acc.trust5:null,dealer5:seen.dealer5?acc.dealer5:null,counted,totalMembers:members.length};
 });
 return {flows,latestDate,dates5};
}
function sortThemesByFlow(rows,flows){
 return (rows||[]).map((r,i)=>({r,f:flows?.[i]?.flow5??null,i})).sort((a,b)=>{
  if(a.f==null&&b.f==null)return a.i-b.i;
  if(a.f==null)return 1;
  if(b.f==null)return -1;
  return b.f-a.f||a.i-b.i;
 }).map(x=>x.r);
}
// V2.16.0 題材熱度變化追蹤：近7日綜合分減近30日綜合分，只顯示、不改熱度公式
function computeHeatChange(rowsShort,rowsLong){
 function indexRows(rows){
  const list=(rows||[]).filter(r=>r?.name);
  const ranked=list.map((r,i)=>({r,i,score:numOrNull(r.score)})).sort((a,b)=>{
   if(a.score==null&&b.score==null)return a.i-b.i;
   if(a.score==null)return 1;
   if(b.score==null)return -1;
   return b.score-a.score||a.i-b.i;
  });
  const map=new Map();
  ranked.forEach((x,idx)=>{if(!map.has(x.r.name))map.set(x.r.name,{row:x.r,score:x.score,rank:x.score==null?null:idx+1});});
  return map;
 }
 const shortMap=indexRows(rowsShort),longMap=indexRows(rowsLong);
 const names=[...new Set([...shortMap.keys(),...longMap.keys()])];
 const out=names.map(name=>{
  const a=shortMap.get(name),b=longMap.get(name);
  const scoreShort=a?a.score:null,scoreLong=b?b.score:null;
  const rankShort=a?a.rank:null,rankLong=b?b.rank:null;
  return {name,industry:!!(a?.row?.industry??b?.row?.industry),scoreShort,scoreLong,
   delta:scoreShort!=null&&scoreLong!=null?scoreShort-scoreLong:null,
   rankShort,rankLong,
   rankDelta:rankShort!=null&&rankLong!=null?rankLong-rankShort:null,
   onlyShort:!!a&&!b,onlyLong:!a&&!!b};
 });
 return out.sort((x,y)=>{
  if(x.delta==null&&y.delta==null)return x.name.localeCompare(y.name,'zh-TW');
  if(x.delta==null)return 1;
  if(y.delta==null)return -1;
  return y.delta-x.delta||x.name.localeCompare(y.name,'zh-TW');
 });
}
async function fetchThemeInst(){
 const latestQ=await db.from('gmi_institutional_daily').select('trade_date').order('trade_date',{ascending:false}).limit(1);
 if(latestQ.error)throw latestQ.error;
 const d0=latestQ.data?.[0]?.trade_date;
 if(!d0)return [];
 async function fetchDay(date){let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_institutional_daily').select('trade_date,ticker,foreign_net,trust_net,dealer_net,total_net').eq('trade_date',date).range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;}
 const guesses=guessTradingDates(d0,10);
 const all=(await Promise.all(guesses.map(fetchDay))).flat();
 const actual=[...new Set(all.map(r=>r.trade_date))].sort().reverse().slice(0,5);
 return all.filter(r=>actual.includes(r.trade_date));
}
async function themeView(){content.innerHTML='<h2>動態熱門題材</h2><p class="muted">族群相對漲幅30%＋量比25%＋新聞25%＋新聞加速度10%＋重大事件線索10%（初始規則）；市場資料缺失不補分。標題去重，非完整事件去重；熱度不是利多或上漲機率。法人資金流向為成員法人買賣超估算金額，只顯示、不納入熱度分數。</p><select id="themePeriod"><option value="1">今日</option><option value="3">近3日</option><option value="7" selected>近7日</option><option value="30">近30日</option><option value="90">近90日</option></select><select id="themeSort"><option value="score">綜合熱度</option><option value="newsScore">新聞熱度</option><option value="market">市場熱度</option><option value="flow5">法人近5日金額</option></select><div id="themeRows">讀取中…</div>';const target=document.getElementById('themeRows'),period=document.getElementById('themePeriod');const p=await themeData();if(!target.isConnected)return;if(!p){target.textContent='尚無題材快照，請執行 Market data sync。';return;}
 const closeMap=new Map();
 for(const w of Object.values(p.windows||{})){for(const r of w?.rows||[]){for(const m of r?.members||[]){const c=posNum(m?.stock?.close);if(m?.ticker&&c!=null&&!closeMap.has(m.ticker))closeMap.set(m.ticker,c);}}}
 let instRows=null,flowError=null,heatNotice='';
 const amt=v=>v==null?'—':fmt(v)+' 億';
 const signed=v=>v==null?'—':(v>0?'+':'')+fmt(v);
 function heatBlock(){
  const rows7=p.windows?.[7]?.rows,rows30=p.windows?.[30]?.rows;
  if(!rows7?.length||!rows30?.length)return '<h3>熱度變化（近7日－近30日）</h3><p class="muted">尚無足夠的近7日／近30日題材資料，無法計算熱度變化。</p>';
  const changes=computeHeatChange(rows7,rows30);
  const valid=changes.filter(x=>x.delta!=null);
  const heating=[...valid].sort((a,b)=>b.delta-a.delta).slice(0,5);
  const cooling=[...valid].sort((a,b)=>a.delta-b.delta).slice(0,5);
  const single=changes.filter(x=>x.onlyShort||x.onlyLong).length;
  const rankText=x=>x.rankDelta==null?'—':x.rankDelta>0?'↑'+x.rankDelta:x.rankDelta<0?'↓'+Math.abs(x.rankDelta):'持平';
  const table=(title,list)=>`<h4>${title}</h4><div class="tablewrap"><table><thead><tr><th>題材</th><th>近7日分</th><th>近30日分</th><th>變化</th><th>名次變化</th></tr></thead><tbody>${list.map(x=>`<tr><td><button class="stocklink" data-heat-name="${esc(x.name)}">${esc(x.name)}</button> <span class="muted">${x.industry?'官方產業':'自訂題材'}</span></td><td>${fmt(x.scoreShort)}</td><td>${fmt(x.scoreLong)}</td><td class="${tone(x.delta)}"><strong>${signed(x.delta)}</strong></td><td class="${tone(x.rankDelta)}">${rankText(x)}（${fmt(x.rankShort)} / ${fmt(x.rankLong)}）</td></tr>`).join('')||'<tr><td colspan="5">尚無資料</td></tr>'}</tbody></table></div>`;
  return '<h3>熱度變化（近7日－近30日）</h3><p class="muted">熱度變化＝近7日綜合分減近30日綜合分；分數為初始規則、未驗證，變化大不代表利多或上漲機率，僅供研究。名次變化為近30日名次減近7日名次，↑代表名次進步；括號內為近7日／近30日名次。點題材名切換到近7日綜合熱度列表並展開（不在前10名時會提示）。</p>'
   +table('升溫榜（變化最大前5）',heating)+table('降溫榜（變化最小前5）',cooling)
   +(single?`<p class="muted">另有 ${single} 個題材只在單一區間出現，未列入升降溫榜。</p>`:'')
   +(heatNotice?`<p class="muted">${esc(heatNotice)}</p>`:'');
 }
 function draw(){const w=p.windows[period.value];const sortKey=document.getElementById("themeSort").value;const flowResult=instRows?computeThemeFlows(w.rows,instRows,closeMap):null;const flowByRow=new Map((w.rows||[]).map((r,i)=>[r,flowResult?.flows?.[i]||null]));const sorted=sortKey==='flow5'?sortThemesByFlow(w.rows,flowResult?.flows):[...w.rows].sort((a,b)=>(b[sortKey]??-1)-(a[sortKey]??-1));
 const flowMeta=flowError?'<p class="muted">法人資金流向讀取失敗，資金欄顯示 —，題材熱度不受影響。</p>':!instRows?'<p class="muted">法人資金流向讀取中…</p>':`<p class="muted">法人最新日 ${esc(flowResult.latestDate||'—')}｜近${flowResult.dates5.length}日 ${flowResult.dates5.length?esc(flowResult.dates5[flowResult.dates5.length-1])+' ～ '+esc(flowResult.dates5[0]):'—'}｜金額為法人買賣超股數乘最新收盤價估算（億元），非官方公布金額；成員為候選產業關聯、未驗證供應關係，題材間成員重疊、金額不可加總；僅供研究，不構成投資建議。</p>`;
 target.innerHTML=`<p class="muted">快照：${esc(date(p.generated_at))}｜行情：${esc(p.marketDate||'未就緒')}｜區間新聞 ${w.count} 篇｜${w.insufficient?'歷史新聞不足所選區間':'已涵蓋區間起點，仍不保證完整'}</p>`+flowMeta+heatBlock()+sorted.slice(0,10).map((r,i)=>{const f=flowByRow.get(r);const flowText=instRows&&!flowError?`　法人今日 <span class="${tone(f?.latest)}">${amt(f?.latest)}</span>｜近5日 <span class="${tone(f?.flow5)}">${amt(f?.flow5)}</span>`:'　法人今日 —｜近5日 —';const flowDetail=instRows&&!flowError?`<p>法人近5日：外資 <span class="${tone(f?.foreign5)}">${amt(f?.foreign5)}</span>｜投信 <span class="${tone(f?.trust5)}">${amt(f?.trust5)}</span>｜自營 <span class="${tone(f?.dealer5)}">${amt(f?.dealer5)}</span>｜計入 ${fmt(f?.counted)} / ${fmt(f?.totalMembers)} 檔成員</p>`:'';return `<details class="item" data-theme-name="${esc(r.name)}"><summary><strong>${i+1}. ${esc(r.name)}　${fmt(r.score)} 分</strong>　${r.change==null?'新上榜／無前次':r.change>0?'↑'+r.change:r.change<0?'↓'+Math.abs(r.change):'持平'}　新聞 ${r.count} 篇${flowText}</summary><p>新聞分 ${fmt(r.newsScore)}｜市場分 ${fmt(r.market)}｜對應行情期間平均漲跌 ${fmt(r.meanReturn)}%｜平均量比 ${fmt(r.meanVolume)}｜上漲 ${r.up} / 下跌 ${r.down}</p>${flowDetail}<div class="tablewrap"><table><tr><th>候選個股</th><th>收盤</th><th>日漲跌%</th><th>量比</th></tr>${r.members.map(m=>`<tr><td><button class="stocklink" data-theme-ticker="${esc(m.ticker)}">${esc(m.ticker)} ${esc(shortName(m.name))}</button></td><td>${fmt(m.stock?.close)}</td><td>${fmt(m.stock?.return1)}</td><td>${fmt(m.stock?.volume_ratio)}</td></tr>`).join('')}</table></div><p class="muted">${r.members.length?'候選產業關聯，未驗證供應關係':'尚無已設定候選個股'}</p>${themeNews(r)}</details>`;}).join('');target.querySelectorAll('[data-theme-ticker]').forEach(b=>b.onclick=()=>{const m=w.rows.flatMap(r=>r.members).find(m=>m.ticker===b.dataset.themeTicker);if(m)openStock({...m,...m.stock,market_date:p.marketDate});});target.querySelectorAll('[data-heat-name]').forEach(b=>b.onclick=()=>{const name=b.dataset.heatName;period.value='7';document.getElementById('themeSort').value='score';heatNotice='';draw();const el=[...target.querySelectorAll('[data-theme-name]')].find(x=>x.dataset.themeName===name);if(el){el.open=true;el.scrollIntoView({behavior:'smooth',block:'start'});}else{heatNotice=name+' 不在近7日綜合熱度前10名，熱度變化請看上方升溫／降溫榜。';draw();}});}
 period.onchange=draw;document.getElementById("themeSort").onchange=draw;draw();
 fetchThemeInst().then(rows=>{instRows=rows;if(target.isConnected)draw();}).catch(e=>{flowError=e;if(target.isConnected)draw();});
}

async function backtestView(){
 content.innerHTML='<h2>技術訊號歷史回測</h2><div id="bt">讀取中…</div>';
 const target=document.getElementById('bt');const r=await db.from('gmi_backtest_snapshot').select('payload,generated_at').eq('id',1).maybeSingle();if(!target.isConnected)return;if(r.error)throw r.error;if(!r.data){target.textContent='請執行 Technical backtest workflow。';return}const p=r.data.payload;
 const names={volume_breakout:'放量突破 MA20',bull:'均線多頭排列',macd:'MACD 黃金交叉',momentum:'強勢動能',macd_volume:'MACD＋放量站上 MA20',bull_momentum:'均線多頭＋強勢動能',inst_buy3:'法人連買 3 天',inst_buy5:'法人連買 5 天',foreign_buy3:'外資連買 3 天',trust_buy3:'投信連買 3 天',inst_amount:'法人近5日金額達 1 億'};
 const rules={volume_breakout:'收盤由 MA20 下方突破至上方，成交量至少為含當日20日均量的2倍。',bull:'MA5 > MA10 > MA20，每個符合日均計為訊號。',macd:'DIF 由不高於 Signal 轉為高於 Signal，至少36筆連續有效行情。',momentum:'5日漲幅大於5%，RSI14介於50至70。',macd_volume:'MACD 黃金交叉、收盤高於 MA20、量比至少1.5倍（含當日）。',bull_momentum:'同時符合均線多頭排列及強勢動能。',inst_buy3:'三大法人合計連續 3 個交易日買超，訊號日收盤確認，次一資料日收盤進場。法人資料自 2026-07-29 起，僅此區間有訊號。',inst_buy5:'三大法人合計連續 5 個交易日買超，訊號日收盤確認，次一資料日收盤進場。法人資料自 2026-07-29 起，僅此區間有訊號。',foreign_buy3:'外資連續 3 個交易日買超，缺日或缺值中斷，訊號日收盤確認，次一資料日收盤進場。法人資料自 2026-07-29 起，僅此區間有訊號。',trust_buy3:'投信連續 3 個交易日買超，缺日或缺值中斷，訊號日收盤確認，次一資料日收盤進場。法人資料自 2026-07-29 起，僅此區間有訊號。',inst_amount:'三大法人近 5 個交易日合計買超股數累計乘以訊號日收盤價估算金額達 1 億元以上（金額為估算，非官方金額），近 5 日須資料齊全，缺日不計，訊號日收盤確認，次一資料日收盤進場。法人資料自 2026-07-29 起，僅此區間有訊號。'};
 target.innerHTML=`<p>資料期間：${esc(p.start)} 至 ${esc(p.end)}｜${fmt(p.days)} 個資料日期｜計算：${esc(date(r.data.generated_at))}</p><div class="screenfilters"><label>策略<select id="btStrategy">${Object.entries(names).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')}</select></label><label>市場<select id="btMarket"><option value="ALL">全部</option><option>TWSE</option><option>TPEx</option></select></label><label>摘要持有日<select id="btH">${[1,3,5,10,20].map(h=>`<option ${h===5?'selected':''}>${h}</option>`).join('')}</select></label></div><p id="btRule"></p><div id="btSummary"></div><div id="btChart"></div><h3>各持有期績效</h3><div class="tablewrap" id="btRows"></div><h3>同市場、同持有期策略比較</h3><div class="tablewrap" id="btCompare"></div><h3>近期有效交易樣本（最多30筆）</h3><div class="tablewrap" id="btDetails"></div><p class="subnote">訊號日收盤確認，次一資料日收盤進場。未還原權息、未驗證交易日曆、現行普通股樣本；缺價或無成交排除，重疊訊號非獨立。成本：買賣各0.1425%手續費、賣出0.3%交易稅，未含滑價。超額比較同市場普通股等權同期報酬（非官方指數）。不利跌幅依收盤計算。樣本少於30筆標示不足；不代表未來機率。</p>`;
 const q=id=>target.querySelector('#'+id);const table=(heads,rows)=>'<table><thead><tr>'+heads.map(x=>`<th>${esc(x)}</th>`).join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>`<td>${esc(x)}</td>`).join('')+'</tr>').join('')+'</tbody></table>';
 const pct=x=>x==null?'—':fmt(x)+'%';
 const render=()=>{const k=q('btStrategy').value,m=q('btMarket').value,h=Number(q('btH').value),rows=p.rows.filter(x=>x.strategy===k&&x.scope===m).sort((a,b)=>a.h-b.h),a=rows.find(x=>x.h===h);q('btRule').textContent=rules[k];q('btSummary').innerHTML=a&&a.n?`<div class="stats">${[['平均淨報酬',pct(a.net)],['扣成本勝率',pct(a.net_win)],['超額報酬',pct(a.excess)],['有效樣本',fmt(a.n)]].map(([l,v])=>`<div class="stat">${l}<strong>${v}</strong></div>`).join('')}</div><p>${a.n<30?'樣本不足。': ''}本期間平均淨報酬${a.net>0?'為正':a.net<0?'為負':'為零'}；${a.excess==null?'無基準資料':a.excess>0?'原始報酬高於比較基準':'原始報酬未高於比較基準'}。有效樣本占訊號 ${fmt(100*a.n/a.signals)}%；其餘可能因缺價或持有期尚未結束而排除。</p>`:'<p>無有效樣本，或需重新執行新版回測。</p>';
 const max=Math.max(1,...rows.flatMap(x=>[Math.abs(x.mean||0),Math.abs(x.net||0)]));q('btChart').innerHTML='<h3>報酬比較（灰：原始；藍：扣成本）</h3>'+rows.map(x=>`<div style="margin:8px 0">${x.h}日 ${[x.mean,x.net].map((v,i)=>`<div style="display:flex;align-items:center;gap:8px"><span style="width:60px">${pct(v)}</span><div style="width:70%;display:flex"><div style="width:50%;display:flex;justify-content:flex-end;border-right:1px solid #47617f">${v!=null&&v<0?`<span style="height:10px;background:${i?'#38bdf8':'#64748b'};width:${Math.abs(v)/max*100}%"></span>`:''}</div><div style="width:50%">${v!=null&&v>0?`<div style="height:10px;background:${i?'#38bdf8':'#64748b'};width:${v/max*100}%"></div>`:''}</div></div></div>`).join('')}</div>`).join('');
 q('btRows').innerHTML=table(['持有日','訊號數','有效樣本','平均%','中位數%','上漲比例%','扣成本%','扣成本勝率%','超額%','平均不利跌幅%','最差不利跌幅%'],rows.map(x=>[x.h,fmt(x.signals),fmt(x.n)+(x.n<30?'（不足）':''),...[x.mean,x.median,x.win,x.net,x.net_win,x.excess,x.adverse,x.worst].map(fmt)]));
 q('btCompare').innerHTML=table(['策略','有效樣本','平均淨報酬','扣成本勝率','超額報酬'],p.rows.filter(x=>x.scope===m&&x.h===h).sort((a,b)=>(b.net??-Infinity)-(a.net??-Infinity)).map(x=>[names[x.strategy]||x.strategy,fmt(x.n)+(x.n<30?'（不足）':''),pct(x.net),pct(x.net_win),pct(x.excess)]));
 const details=(m==='ALL'?p.rows.filter(x=>x.strategy===k&&x.scope!=='ALL'&&x.h===h).flatMap(x=>x.details||[]):a?.details||[]).sort((a,b)=>b.signal.localeCompare(a.signal)||a.ticker.localeCompare(b.ticker)).slice(0,30);q('btDetails').innerHTML=details.length?table(['代號','訊號日','進場日','出場日','原始報酬','淨報酬'],details.map(x=>[x.ticker,x.signal,x.entry,x.exit,pct(x.ret),pct(x.net)])):'尚無明細，請重新執行新版回測。';};target.querySelectorAll('select').forEach(x=>x.onchange=render);render();
}

// V2.11.1 排行加法人連買：三大法人合計連續買超天數，僅顯示、不納入總分
function computeStreaks(rows,tickers){
 const dates=[...new Set((rows||[]).map(r=>r?.trade_date).filter(Boolean))].sort().reverse();
 const byTicker=new Map();
 for(const r of rows||[]){if(!r?.ticker||!r?.trade_date)continue;if(!byTicker.has(r.ticker))byTicker.set(r.ticker,new Map());byTicker.get(r.ticker).set(r.trade_date,r);}
 const streaks=new Map();
 for(const ticker of tickers||[]){
  const m=byTicker.get(ticker);
  if(!m||!dates.length){streaks.set(ticker,null);continue;}
  let streak=0;
  for(const dt of dates){const row=m.get(dt);if(!row)break;const v=Number(row.total_net);if(Number.isFinite(v)&&v>0)streak++;else break;}
  streaks.set(ticker,streak);
 }
 return {streaks,latest:dates[0]||null,dates};
}

async function rankView(){
 content.innerHTML='<h2>每日潛力觀察股排行</h2><div id="rankBody">讀取中…</div>';const target=document.getElementById('rankBody');const r=await db.from('gmi_rank_snapshot').select('payload').eq('id',1).maybeSingle();if(r.error)throw r.error;const p=r.data?.payload;if(!p){target.textContent='尚無快照，請執行 Market data sync';return;}
 const labels={tech:'技術面',fundamental:'基本面',news:'新聞事件',theme:'題材市場熱度',backtest:'歷史策略'};
 target.innerHTML=`<p>行情日期 ${esc(p.trade_date)}｜計算 ${esc(date(p.generated_at))}｜符合 ${fmt(p.eligible)} / ${fmt(p.screened)} 檔</p><p class="subnote">權重 30/25/15/20/10；缺項暫以中性50分計算並標示完整度；至少70%權重有資料、技術分有效、估算成交額至少3000萬元。題材僅使用市場熱度，避免新聞重複加分；歷史策略非個股勝率。規則未驗證，不代表上漲機率。</p><p class="subnote" id="rankStreakNote">法人連買為三大法人合計連續買超天數，僅顯示、不納入總分；讀取中…</p><div class="screenfilters"><label>顯示筆數<select id="rankLimit">${[10,20,50,100].map(n=>`<option>${n}</option>`).join('')}</select></label><label>比較股票代號（逗號分隔）<input id="rankCompare" placeholder="2453,2471"></label><button id="rankCompareBtn">比較</button></div><div id="rankComparison"></div><div class="tablewrap"><table><thead><tr>${['排名','代號','名稱','總分','法人連買','完整度','風險扣分','題材','風險'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${p.rows.map((s,i)=>`<tr data-rank-row="${i}" ${i>=10?'hidden':''}><td>${i+1}</td><td>${esc(s.ticker)}</td><td><button class="stocklink" data-rank="${i}">${esc(shortName(s.name))}</button></td><td>${fmt(s.score)}</td><td data-streak="${esc(s.ticker)}">—</td><td>${fmt(s.coverage)}%</td><td>${fmt(s.penalty)}</td><td>${esc(s.themes.join('、')||'尚無可確認題材')}</td><td>${esc(s.risk.join('、')||'—')}</td></tr>`).join('')}</tbody></table></div><div id="rankDetail"></div>`;
 target.querySelector('#rankLimit').onchange=e=>target.querySelectorAll('[data-rank-row]').forEach(r=>r.hidden=Number(r.dataset.rankRow)>=Number(e.target.value));
 target.querySelector('#rankCompareBtn').onclick=()=>{const ids=target.querySelector('#rankCompare').value.split(/[,，\s]+/).filter(Boolean).slice(0,10);const lookup=p.lookup||p.rows;target.querySelector('#rankComparison').innerHTML=ids.map(id=>{const x=lookup.find(s=>s.ticker===id);return x?`<p><strong>${esc(id+' '+shortName(x.name))}</strong>｜總分 ${fmt(x.score)}｜${Object.entries(labels).map(([k,l])=>esc(l)+' '+fmt(x.parts[k])).join('｜')}｜${esc(x.excluded?.join('、')|| (p.rows.some(r=>r.ticker===id)?'符合門檻':'符合門檻，未進前100'))}</p>`:`<p>${esc(id)}：不在本次行情快照或尚未更新</p>`}).join('');};
 target.querySelectorAll('[data-rank]').forEach(b=>b.onclick=()=>{const s=p.rows[Number(b.dataset.rank)];const d=target.querySelector('#rankDetail');d.innerHTML=`<h3>${esc(s.ticker)} ${esc(shortName(s.name))}｜評分明細</h3><div class="detailstats">${Object.entries(labels).map(([k,l])=>`<div>${l}<br><strong>${s.parts[k]==null?'缺資料（中性）':fmt(s.parts[k])+'/100'}</strong></div>`).join('')}</div>${s.details?`<p>基本面細項覆蓋 ${fmt(s.details.financialCoverage)}%｜回測截止 ${esc(s.details.backtestEnd||'—')}</p>${['tech','fundamental'].map(k=>`<h4>${labels[k]}細項</h4><div class="tablewrap"><table><thead><tr><th>指標</th><th>原始值</th><th>得分</th><th>上限 / 權重</th></tr></thead><tbody>${s.details[k].map(x=>`<tr><td>${esc(x.label)}</td><td>${typeof x.value==='string'?esc(x.value):fmt(x.value)}</td><td>${x.score==null?'缺資料':fmt(x.score)}</td><td>${x.weight}${k==='fundamental'?'%':''}</td></tr>`).join('')}</tbody></table></div>`).join('')}`:''}<p>${esc(s.reasons.join('；')||'無額外線索')}</p><p class="subnote">營收 ${esc(s.periods.revenue||'—')}｜財報 ${esc(s.periods.financial||'—')}｜估值 ${esc(s.periods.valuation||'—')}</p>${(s.themeDetails||[]).map(t=>`<p>${esc(t.name)}｜市場 ${fmt(t.market)}｜成員 ${fmt(t.memberCount)}｜相對漲幅 ${fmt(t.relative)}%｜族群漲幅 ${fmt(t.meanReturn)}%｜量比 ${fmt(t.meanVolume)}｜新聞 ${t.count} 篇</p>${t.articles.map(a=>`<p><a href="${esc(validUrl(a.url))}" target="_blank" rel="noopener noreferrer">${esc(a.title)}</a>（題材新聞）</p>`).join('')}`).join('')}${s.hits.map(e=>`<p><a href="${esc(validUrl(e.url))}" target="_blank" rel="noopener noreferrer">${esc(e.title)}</a>｜${esc(e.direction)}</p>`).join('')}<button id="rankOpen">開啟完整個股資訊</button>`;d.querySelector('#rankOpen').onclick=()=>openStock(s);});

 (async()=>{try{
  const tickers=[...new Set(p.rows.map(s=>s.ticker))];
  const latest=await db.from('gmi_institutional_daily').select('trade_date').order('trade_date',{ascending:false}).limit(1);
  if(latest.error)throw latest.error;
  if(!target.isConnected)return;
  const note=target.querySelector('#rankStreakNote');
  const d0=latest.data?.[0]?.trade_date;
  if(!d0){if(note)note.textContent='法人連買：尚無法人資料，僅顯示、不納入總分。';return;}
  const guesses=guessTradingDates(d0,20);
  let rows=[];
  for(let i=0;i<tickers.length;i+=50){
   const chunk=tickers.slice(i,i+50);
   for(let off=0;;off+=500){
    const r=await db.from('gmi_institutional_daily').select('ticker,trade_date,total_net').in('ticker',chunk).in('trade_date',guesses).order('trade_date',{ascending:false}).range(off,off+499);
    if(r.error)throw r.error;
    rows.push(...r.data);
    if(r.data.length<500)break;
   }
  }
  if(!target.isConnected)return;
  const result=computeStreaks(rows,tickers);
  target.querySelectorAll('[data-streak]').forEach(cell=>{
   const v=result.streaks.get(cell.dataset.streak);
   if(v==null){cell.textContent='—';return;}
   if(v>=3){cell.className='pos';cell.innerHTML='<strong>'+v+'</strong>';}
   else cell.textContent=String(v);
  });
  if(note)note.textContent='法人連買為三大法人合計連續買超天數（法人最新日 '+(result.latest||d0)+'，與行情日期 '+p.trade_date+' 可能不同），僅顯示、不納入總分；0 表示最新法人日未買超或無該日紀錄，— 表示近 20 個交易日無法人紀錄，3 天以上以紅色標示。';
 }catch(e){
  if(!target.isConnected)return;
  const note=target.querySelector('#rankStreakNote');
  if(note)note.textContent='法人連買資料讀取失敗（'+e.message+'），欄位顯示 —；僅顯示、不納入總分。';
 }})();
}

// V2.17.0 績效追蹤彙總：只計 status ok；pending/missing 另計待累積，不進分母
function computeTrackingSummary(rows){
 const groups=[{key:'1-10',label:'1-10名',test:r=>r>=1&&r<=10},{key:'11-30',label:'11-30名',test:r=>r>=11&&r<=30},{key:'31-50',label:'31-50名',test:r=>r>=31&&r<=50},{key:'all',label:'全部（1-50名）',test:r=>r>=1&&r<=50}];
 const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
 return [1,3,5,10,20].map(horizon=>({horizon,groups:groups.map(g=>{
  const selected=(rows||[]).filter(x=>g.test(Number(x?.rank)));
  const results=selected.map(x=>x?.results?.[horizon]).filter(Boolean);
  const ok=results.filter(x=>x.status==='ok');
  const nets=ok.map(x=>Number(x.net)).filter(Number.isFinite);
  const excess=ok.map(x=>Number(x.excess)).filter(Number.isFinite);
  return {key:g.key,label:g.label,n:ok.length,pending:results.filter(x=>x.status==='pending').length,missing:results.filter(x=>x.status==='missing').length,avgExcess:avg(excess),avgNet:avg(nets),winRate:nets.length?100*nets.filter(x=>x>0).length/nets.length:null};
 })}));
}

async function trackingView(){
 content.innerHTML='<h2>潛力股績效追蹤</h2><div id="trackingBody">讀取中…</div>';const target=document.getElementById('trackingBody');const r=await db.from('gmi_tracking_snapshot').select('payload').eq('id',1).maybeSingle();if(!target.isConnected)return;if(r.error)throw r.error;const p=r.data?.payload;if(!p){target.textContent='尚無紀錄，請執行 Market data sync。';return;}
 const rows=p.rows||[];const summary=computeTrackingSummary(rows);const signalDates=new Set(rows.map(x=>x.signal_date).filter(Boolean)).size;const pct2=x=>x==null?'—':fmt(x)+'%';const summaryHtml=`<h3>績效彙總（樣本累積中）</h3><p class="subnote">目前累積 ${signalDates} 個排行日期、${rows.length} 筆觀察；至少約20個交易日才看初步結果，樣本少時平均值容易被少數股票左右。超額報酬為對同市場等權平均，淨報酬已扣買賣成本與賣出稅；僅供研究，不構成投資建議。</p><div class="tablewrap"><table><thead><tr><th>持有期</th><th>名次組</th><th>有效樣本</th><th>待累積</th><th>缺行情</th><th>平均超額報酬</th><th>平均淨報酬</th><th>勝率</th></tr></thead><tbody>${summary.flatMap(x=>x.groups.map(g=>`<tr><td>${x.horizon}日</td><td>${esc(g.label)}</td><td>${g.n}</td><td>${g.pending}</td><td>${g.missing}</td><td class="${tone(g.avgExcess)}">${pct2(g.avgExcess)}</td><td class="${tone(g.avgNet)}">${pct2(g.avgNet)}</td><td>${pct2(g.winRate)}</td></tr>`)).join('')}</tbody></table></div>`;target.innerHTML=`<p class="subnote">每個排行日期第一次記錄前50名後即鎖定，同日重跑不覆蓋；下一資料交易日收盤進場。未還原權息、未驗證官方交易日曆；缺價不補值。超額比較同市場現行普通股等權平均原始報酬，非官方指數。重複入榜為不同觀察樣本，非獨立交易。成本：買賣各0.1425%、賣出稅0.3%，未計滑價。最近60日重查未完成樣本。</p><p>更新：${esc(date(p.generated_at))}｜累計 ${rows.length} 筆</p>${summaryHtml}<h3>明細篩選</h3><div class="screenfilters"><label>持有日<select id="trH">${[1,3,5,10,20].map(h=>`<option ${h===5?'selected':''}>${h}</option>`).join('')}</select></label><label>股票代號<input id="trTicker" placeholder="全部"></label><label>題材<select id="trTheme"><option value="">全部</option>${[...new Set(rows.flatMap(x=>x.themes))].sort().map(t=>`<option>${esc(t)}</option>`).join('')}</select></label><label>入榜分數<select id="trScore"><option value="0">全部</option><option value="70">70以上</option><option value="80">80以上</option></select></label></div><div id="trResult"></div>`;
 const q=id=>target.querySelector('#'+id);function render(){const h=q('trH').value,needle=q('trTicker').value.trim(),theme=q('trTheme').value,min=Number(q('trScore').value);const a=rows.filter(x=>(!needle||x.ticker===needle)&&(!theme||x.themes.includes(theme))&&x.score>=min),ok=a.map(x=>x.results[h]).filter(x=>x.status==='ok'),mean=k=>{const v=ok.map(x=>x[k]).filter(x=>x!=null);return v.length?v.reduce((s,x)=>s+x,0)/v.length:null;},pct=x=>x==null?'—':fmt(x)+'%';const counts=new Map();for(const x of a)counts.set(x.ticker,(counts.get(x.ticker)||0)+1);q('trResult').innerHTML=`<div class="detailstats">${[['有效樣本',ok.length+' / '+a.length],['平均淨報酬',pct(mean('net'))],['扣成本勝率',pct(ok.length?100*ok.filter(x=>x.net>0).length/ok.length:null)],['平均超額報酬',pct(mean('excess'))]].map(([k,v])=>`<div>${k}<br><strong>${v}</strong></div>`).join('')}</div><p class="subnote">待累積 ${a.filter(x=>x.results[h].status==='pending').length}｜缺行情 ${a.filter(x=>x.results[h].status==='missing').length}｜下表最近100筆</p><div class="tablewrap"><table><thead><tr>${['入榜日','排名','股票','分數','模型版本','題材','入榜次數','1日','3日','5日','10日','20日'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${a.slice(0,100).map(x=>`<tr><td>${esc(x.signal_date)}</td><td>${x.rank}</td><td>${esc(x.ticker+' '+shortName(x.name))}</td><td>${fmt(x.score)}</td><td>${esc(x.version||'未標記')}</td><td>${esc(x.themes.join('、'))}</td><td>${counts.get(x.ticker)}</td>${[1,3,5,10,20].map(n=>{const z=x.results[n];return `<td class="${tone(z.net)}" title="${esc(z.entry||'')} ${esc(z.exit||'')}">${z.status==='ok'?pct(z.net):z.status==='pending'?'待累積':'缺行情'}</td>`}).join('')}</tr>`).join('')}</tbody></table></div>`;}for(const id of ['trH','trTicker','trTheme','trScore'])q(id).addEventListener('input',render);render();
}

function historyChart(rows,key,label){const a=[...rows].reverse();if(!a.some(r=>Number.isFinite(r.payload[key])))return `<h3>${esc(label)}</h3><p>尚無資料</p>`;const values=a.map(r=>r.payload[key]).filter(Number.isFinite),lo=Math.min(0,...values),hi=Math.max(0,...values),range=hi-lo||1,w=Math.max(480,a.length*48),h=190,base=15+140*hi/range;return `<h3>${esc(label)}</h3><div class="tablewrap"><svg role="img" aria-label="${esc(label)}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><line x1="0" x2="${w}" y1="${base}" y2="${base}" stroke="#47617f"/>${a.map((r,i)=>{const v=r.payload[key],x=(i+.5)*w/a.length,y=Number.isFinite(v)?15+140*(hi-v)/range:base;return `${Number.isFinite(v)?`<rect x="${x-10}" y="${Math.min(y,base)}" width="20" height="${Math.abs(y-base)}" fill="${v<0?'#2ee6a8':'#38bdf8'}"><title>${esc(r.period)}: ${fmt(v)}</title></rect>`:''}<text x="${x}" y="${Math.max(10,Math.min(155,y-3))}" font-size="10" text-anchor="middle" fill="currentColor">${fmt(v)}</text><text x="${x}" y="180" font-size="10" text-anchor="middle" fill="currentColor">${esc(r.period.slice(2))}</text>`}).join('')}</svg></div>`;}

function guessTradingDates(d0,n){
 const fmtDay=dt=>`${dt.getUTCFullYear()}-${String(dt.getUTCMonth()+1).padStart(2,'0')}-${String(dt.getUTCDate()).padStart(2,'0')}`;
 const out=[d0];const d=new Date(d0+'T00:00:00Z');
 while(out.length<n){d.setUTCDate(d.getUTCDate()-1);const w=d.getUTCDay();if(w===0||w===6)continue;out.push(fmtDay(d));}
 return out;
}

function computeInstList(allRows,dates,basis,dir,minStreak){
 const byTicker=new Map();
 for(const r of allRows){if(!byTicker.has(r.ticker))byTicker.set(r.ticker,new Map());byTicker.get(r.ticker).set(r.trade_date,r);}
 const out=[];
 for(const [ticker,m] of byTicker){
  let streak=0;
  for(const dt of dates){const row=m.get(dt);const v=row?Number(row[basis])||0:0;if(dir>0?v>0:v<0)streak++;else break;}
  if(streak<minStreak)continue;
  const s=(k,n)=>dates.slice(0,n).reduce((a,dt)=>a+(Number(m.get(dt)?.[k])||0),0);
  out.push({ticker,streak,sum5:s(basis,5),sum20:s(basis,20),f5:s('foreign_net',5),t5:s('trust_net',5),d5:s('dealer_net',5),tot5:s('total_net',5)});
 }
 out.sort((a,b)=>b.streak-a.streak||Math.abs(b.sum5)-Math.abs(a.sum5)||a.ticker.localeCompare(b.ticker));
 return out;
}

async function fetchInstData(){
 const latest=await db.from('gmi_institutional_daily').select('trade_date').order('trade_date',{ascending:false}).limit(1);
 if(latest.error)throw latest.error;
 const d0=latest.data?.[0]?.trade_date;
 if(!d0)return {dates:[],rows:[],latest:null};
 const guesses=guessTradingDates(d0,20);
 async function fetchDay(date){let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_institutional_daily').select('ticker,trade_date,foreign_net,trust_net,dealer_net,total_net').eq('trade_date',date).range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;}
 const first=await Promise.all(guesses.slice(0,5).map(fetchDay));
 let rows=first.flat();
 const bases=['foreign_net','trust_net','dealer_net','total_net'];
 const byTicker=new Map();
 for(const r of rows){if(!byTicker.has(r.ticker))byTicker.set(r.ticker,new Map());byTicker.get(r.ticker).set(r.trade_date,r);}
 const actualFirst=[...new Set(rows.map(r=>r.trade_date))].sort().reverse();
 const alive=[];
 for(const [ticker,m] of byTicker){if(bases.some(b=>actualFirst.slice(0,3).every(dt=>{const v=m.get(dt);return v&&Number(v[b])>0;})))alive.push(ticker);}
 const tailDates=guesses.slice(5);
 if(alive.length&&tailDates.length){
  const chunks=[];for(let i=0;i<alive.length;i+=250)chunks.push(alive.slice(i,i+250));
  const tail=await Promise.all(chunks.map(async c=>{let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_institutional_daily').select('ticker,trade_date,foreign_net,trust_net,dealer_net,total_net').in('ticker',c).in('trade_date',tailDates).range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;}));
  rows=rows.concat(tail.flat());
 }
 const dates=[...new Set(rows.map(r=>r.trade_date))].sort().reverse();
 return {dates,rows,latest:d0};
}

async function instView(){
 content.innerHTML=`<h2>法人連買清單</h2><p class="subnote">以三大法人買賣超（股數）計算連續買超或賣超天數；缺日視為中斷，僅顯示資料庫已有日期。連買不代表會上漲，僅供研究，不構成投資建議。</p><div id="instMeta">讀取中…</div><div class="screenfilters"><label>連買依據<select id="instBasis"><option value="total_net">合計（外資＋投信＋自營）</option><option value="foreign_net">外資</option><option value="trust_net">投信</option><option value="dealer_net">自營商</option></select></label><label>買賣方向<select id="instDir"><option value="buy">連買超</option><option value="sell">連賣超</option></select></label><label><span id="instMinLabel">最少連買天數</span><select id="instMin"><option value="3">3 天以上</option><option value="5">5 天以上</option><option value="8">8 天以上</option></select></label><label>市場<select id="instMarket"><option value="all">全部</option><option>TWSE</option><option>TPEx</option></select></label><label>排序<select id="instSort"><option value="streak" id="instSortStreak">連買天數</option><option value="sum5">近5日買賣超</option><option value="sum20">近20日買賣超</option></select></label></div><div id="instResults" class="tablewrap">讀取中…</div><p><button id="instPrev">上一頁</button> <button id="instNext">下一頁</button> <span id="instPage"></span></p>`;
 const meta=document.getElementById('instMeta'),target=document.getElementById('instResults'),prev=document.getElementById('instPrev'),next=document.getElementById('instNext'),pageEl=document.getElementById('instPage');
 try{
  const [inst,screen,peData]=await Promise.all([fetchInstData(),(async()=>{let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_screen_snapshot').select('ticker,name,market,close,return5,volume_ratio,score,ma5,ma10,ma20,ma60,avg_volume5,avg_volume20').order('ticker').range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;})(),loadPePeerData()]);
  if(!target.isConnected)return;
  if(!inst.rows.length){meta.textContent='尚無法人資料。';target.innerHTML='尚無法人資料，請先執行 Institutional history backfill (manual only) 或 Institutional data import (manual only) 補齊法人買賣資料。';prev.disabled=next.disabled=true;return;}
  const screenMap=new Map(screen.map(x=>[x.ticker,x]));
  const basisName={total_net:'合計',foreign_net:'外資',trust_net:'投信',dealer_net:'自營商'};
  let page=0,list=[];let drawSeq=0;
  async function draw(){
   const basis=document.getElementById('instBasis').value,dir=document.getElementById('instDir').value==='sell'?-1:1,minStreak=Number(document.getElementById('instMin').value),market=document.getElementById('instMarket').value,sort=document.getElementById('instSort').value;
   const dirLabel=dir>0?'連買':'連賣';
   document.getElementById('instMinLabel').textContent='最少'+dirLabel+'天數';
   document.getElementById('instSortStreak').textContent=dirLabel+'天數';
   list=computeInstList(inst.rows,inst.dates,basis,dir,minStreak);
   if(market!=='all')list=list.filter(x=>(screenMap.get(x.ticker)?.market||'')===market);
   if(sort==='sum5')list.sort((a,b)=>Math.abs(b.sum5)-Math.abs(a.sum5)||b.streak-a.streak);
   if(sort==='sum20')list.sort((a,b)=>Math.abs(b.sum20)-Math.abs(a.sum20)||b.streak-a.streak);
   meta.textContent=`法人資料最新日 ${inst.latest}｜共 ${inst.dates.length} 個交易日（${inst.dates[0]} ～ ${inst.dates.at(-1)}）｜${basisName[basis]}${dir>0?'連買':'連賣'} ≥ ${minStreak} 天：${list.length} 檔｜估值 ${peData.valDate||'尚無估值資料'}`;
   const mySeq=++drawSeq;
   const subset=list.slice(page*20,page*20+20);
   const missing=subset.map(x=>x.ticker).filter(t=>!peData.valuationMap.has(t));
   if(missing.length){try{const extra=await fetchValuationFor(missing);for(const [k,v] of extra)peData.valuationMap.set(k,v);const vd=[...peData.valuationMap.values()].reduce((a,x)=>!a||x.period>a?x.period:a,null);if(vd)peData.valDate=vd;}catch(e){}}
   if(mySeq!==drawSeq||!target.isConnected)return;
   meta.textContent=`法人資料最新日 ${inst.latest}｜共 ${inst.dates.length} 個交易日（${inst.dates[0]} ～ ${inst.dates.at(-1)}）｜${basisName[basis]}${dir>0?'連買':'連賣'} ≥ ${minStreak} 天：${list.length} 檔｜估值 ${peData.valDate||'尚無估值資料'}`;
   target.innerHTML=subset.length?`<table><thead><tr>${['代號','名稱',dirLabel+'天數','近5日'+basisName[basis],'近20日'+basisName[basis],'近5日外資','近5日投信','近5日自營','近5日合計','收盤','5日%','技術分','本益比','同業中位數','本益比/同業'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${subset.map(x=>{const s=screenMap.get(x.ticker);const c=peCells(x.ticker,peData.valuationMap,peData.peerMap);return `<tr><td>${esc(x.ticker)}</td><td>${s?`<button class="stocklink" data-ticker="${esc(x.ticker)}">${esc(shortName(s.name))}</button>`:esc(x.ticker)}</td><td><strong>${x.streak}</strong></td><td class="${tone(x.sum5)}">${fmt(x.sum5)}</td><td class="${tone(x.sum20)}">${fmt(x.sum20)}</td><td class="${tone(x.f5)}">${fmt(x.f5)}</td><td class="${tone(x.t5)}">${fmt(x.t5)}</td><td class="${tone(x.d5)}">${fmt(x.d5)}</td><td class="${tone(x.tot5)}">${fmt(x.tot5)}</td><td>${fmt(s?.close)}</td><td class="${tone(s?.return5)}">${fmt(s?.return5)}</td><td>${fmt(s?.score)}</td><td>${fmt(c.pe)}</td><td>${fmt(c.med)}</td><td>${fmt(c.ratio)}</td></tr>`}).join('')}</tbody></table>`:'符合條件的股票為 0 檔，可降低最少天數或換個依據再試。';
   target.querySelectorAll('.stocklink').forEach(b=>b.onclick=()=>{const s=screenMap.get(b.dataset.ticker);if(s)openStock({...s,market_date:s.trade_date});});
   prev.disabled=page===0;next.disabled=(page+1)*20>=list.length;pageEl.textContent=list.length?`第 ${page+1} 頁｜共 ${list.length} 檔`:'';
  }
  for(const id of ['instBasis','instDir','instMin','instMarket','instSort'])document.getElementById(id).onchange=()=>{page=0;draw();};
  prev.onclick=()=>{if(page>0){page--;draw();}};
  next.onclick=()=>{if((page+1)*20<list.length){page++;draw();}};
  draw();
 }catch(e){if(target.isConnected){meta.textContent='讀取失敗';target.textContent='法人連買讀取失敗：'+e.message;}}
}

function computeDivList(allRows,dates,screenMap,basis,period,minMove,type){
 const byTicker=new Map();
 for(const r of allRows){if(!byTicker.has(r.ticker))byTicker.set(r.ticker,new Map());byTicker.get(r.ticker).set(r.trade_date,r);}
 const out=[];
 const retKey='return'+period;
 for(const [ticker,m] of byTicker){
  const s=screenMap.get(ticker);
  const ret=s?Number(s[retKey]):null;
  if(ret==null||!isFinite(ret))continue;
  const sumN=k=>dates.slice(0,period).reduce((a,dt)=>a+(Number(m.get(dt)?.[k])||0),0);
  const flow=sumN(basis);
  let kind=null;
  if(ret>=minMove&&flow<0)kind='up_sell';
  else if(ret<=-minMove&&flow>0)kind='down_buy';
  if(!kind)continue;
  if(type!=='all'&&kind!==type)continue;
  const dir=flow>0?1:-1;let streak=0;
  for(const dt of dates){const v=Number(m.get(dt)?.[basis])||0;if(dir>0?v>0:v<0)streak++;else break;}
  out.push({ticker,ret,flow,kind,streak,fN:sumN('foreign_net'),tN:sumN('trust_net'),dN:sumN('dealer_net'),totN:sumN('total_net')});
 }
 out.sort((a,b)=>Math.abs(b.ret)-Math.abs(a.ret)||a.ticker.localeCompare(b.ticker));
 return out;
}

async function divView(){
 content.innerHTML=`<h2>法人與股價背離</h2><p class="subnote">以同期間股價漲跌幅對比三大法人買賣超（股數），方向相反才列出。背離不代表反轉，僅供研究，不構成投資建議。</p><div id="divMeta">讀取中…</div><div class="screenfilters"><label>背離類型<select id="divType"><option value="all">全部</option><option value="up_sell">股價漲、法人賣</option><option value="down_buy">股價跌、法人買</option></select></label><label>法人依據<select id="divBasis"><option value="total_net">合計（外資＋投信＋自營）</option><option value="foreign_net">外資</option><option value="trust_net">投信</option><option value="dealer_net">自營商</option></select></label><label>期間<select id="divPeriod"><option value="5">近5日</option><option value="20">近20日</option></select></label><label>最小漲跌幅<select id="divMove"><option value="3">3% 以上</option><option value="5" selected>5% 以上</option><option value="10">10% 以上</option></select></label><label>市場<select id="divMarket"><option value="all">全部</option><option>TWSE</option><option>TPEx</option></select></label><label>排序<select id="divSort"><option value="move">漲跌幅</option><option value="flow">法人買賣超</option></select></label></div><div id="divResults" class="tablewrap">讀取中…</div><p><button id="divPrev">上一頁</button> <button id="divNext">下一頁</button> <span id="divPage"></span></p>`;
 const meta=document.getElementById('divMeta'),target=document.getElementById('divResults'),prev=document.getElementById('divPrev'),next=document.getElementById('divNext'),pageEl=document.getElementById('divPage');
 try{
  const [inst,screen,peData]=await Promise.all([fetchInstData(),(async()=>{let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_screen_snapshot').select('ticker,name,market,close,return5,return20,score,ma5,ma10,ma20,ma60,avg_volume5,avg_volume20').order('ticker').range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;})(),loadPePeerData()]);
  if(!target.isConnected)return;
  if(!inst.rows.length){meta.textContent='尚無法人資料。';target.innerHTML='尚無法人資料，請先執行 Institutional history backfill (manual only) 或 Institutional data import (manual only) 補齊法人買賣資料。';prev.disabled=next.disabled=true;return;}
  const screenMap=new Map(screen.map(x=>[x.ticker,x]));
  const basisName={total_net:'合計',foreign_net:'外資',trust_net:'投信',dealer_net:'自營商'};
  let page=0,list=[];let drawSeq=0;
  async function draw(){
   const type=document.getElementById('divType').value,basis=document.getElementById('divBasis').value,period=Number(document.getElementById('divPeriod').value),minMove=Number(document.getElementById('divMove').value),market=document.getElementById('divMarket').value,sort=document.getElementById('divSort').value;
   list=computeDivList(inst.rows,inst.dates,screenMap,basis,period,minMove,type);
   if(market!=='all')list=list.filter(x=>(screenMap.get(x.ticker)?.market||'')===market);
   if(sort==='flow')list.sort((a,b)=>Math.abs(b.flow)-Math.abs(a.flow)||Math.abs(b.ret)-Math.abs(a.ret));
   meta.textContent=`法人資料最新日 ${inst.latest}｜共 ${inst.dates.length} 個交易日（${inst.dates[0]} ～ ${inst.dates.at(-1)}）｜期間 ${period} 日｜漲跌幅 ≥ ${minMove}%｜符合 ${list.length} 檔｜估值 ${peData.valDate||'尚無估值資料'}`;
   const mySeq=++drawSeq;
   const subset=list.slice(page*20,page*20+20);
   const missing=subset.map(x=>x.ticker).filter(t=>!peData.valuationMap.has(t));
   if(missing.length){try{const extra=await fetchValuationFor(missing);for(const [k,v] of extra)peData.valuationMap.set(k,v);const vd=[...peData.valuationMap.values()].reduce((a,x)=>!a||x.period>a?x.period:a,null);if(vd)peData.valDate=vd;}catch(e){}}
   if(mySeq!==drawSeq||!target.isConnected)return;
   meta.textContent=`法人資料最新日 ${inst.latest}｜共 ${inst.dates.length} 個交易日（${inst.dates[0]} ～ ${inst.dates.at(-1)}）｜期間 ${period} 日｜漲跌幅 ≥ ${minMove}%｜符合 ${list.length} 檔｜估值 ${peData.valDate||'尚無估值資料'}`;
   target.innerHTML=subset.length?`<table><thead><tr>${['代號','名稱','背離類型',period+'日漲幅%','近'+period+'日'+basisName[basis],'近'+period+'日外資','近'+period+'日投信','近'+period+'日自營','近'+period+'日合計','連續天數','收盤','技術分','本益比','同業中位數','本益比/同業'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${subset.map(x=>{const s=screenMap.get(x.ticker);const c=peCells(x.ticker,peData.valuationMap,peData.peerMap);const flowDir=x.flow>0?'連買':'連賣';return `<tr><td>${esc(x.ticker)}</td><td>${s?`<button class="stocklink" data-ticker="${esc(x.ticker)}">${esc(shortName(s.name))}</button>`:esc(x.ticker)}</td><td>${x.kind==='up_sell'?'股價漲、法人賣':'股價跌、法人買'}</td><td class="${tone(x.ret)}">${fmt(x.ret)}</td><td class="${tone(x.flow)}">${fmt(x.flow)}</td><td class="${tone(x.fN)}">${fmt(x.fN)}</td><td class="${tone(x.tN)}">${fmt(x.tN)}</td><td class="${tone(x.dN)}">${fmt(x.dN)}</td><td class="${tone(x.totN)}">${fmt(x.totN)}</td><td class="${tone(x.flow)}">${flowDir} ${x.streak} 天</td><td>${fmt(s?.close)}</td><td>${fmt(s?.score)}</td><td>${fmt(c.pe)}</td><td>${fmt(c.med)}</td><td>${fmt(c.ratio)}</td></tr>`}).join('')}</tbody></table>`:'符合條件的股票為 0 檔，可放寬漲跌幅門檻或換個期間再試。';
   target.querySelectorAll('.stocklink').forEach(b=>b.onclick=()=>{const s=screenMap.get(b.dataset.ticker);if(s)openStock({...s,market_date:s.trade_date});});
   prev.disabled=page===0;next.disabled=(page+1)*20>=list.length;pageEl.textContent=list.length?`第 ${page+1} 頁｜共 ${list.length} 檔`:'';
  }
  for(const id of ['divType','divBasis','divPeriod','divMove','divMarket','divSort'])document.getElementById(id).onchange=()=>{page=0;draw();};
  prev.onclick=()=>{if(page>0){page--;draw();}};
  next.onclick=()=>{if((page+1)*20<list.length){page++;draw();}};
  draw();
 }catch(e){if(target.isConnected){meta.textContent='讀取失敗';target.textContent='法人背離讀取失敗：'+e.message;}}
}

// V2.13.0 法人買賣金額排行：股數乘最新收盤價估算金額（億元），只顯示不納入評分
function computeAmtList(instRows,dates,snapMap,basis,period,dir){
 const basisKey={total_net:'total',foreign_net:'foreign',trust_net:'trust',dealer_net:'dealer'}[basis]||'total';
 const dateList=[...new Set((dates||[]).filter(Boolean))].sort().reverse().slice(0,Number(period)===1?1:5);
 const inWindow=new Set(dateList);
 const byTicker=new Map();
 for(const r of instRows||[]){
  if(!r?.ticker||!inWindow.has(r.trade_date))continue;
  if(!byTicker.has(r.ticker))byTicker.set(r.ticker,new Map());
  byTicker.get(r.ticker).set(r.trade_date,r);
 }
 const out=[];
 for(const [ticker,byDate] of byTicker){
  const close=posNum(snapMap?.get(ticker)?.close);
  if(close==null)continue;
  const sums={foreign:0,trust:0,dealer:0,total:0};
  const seen={foreign:false,trust:false,dealer:false,total:false};
  let days=0;
  for(const day of dateList){
   const r=byDate.get(day);
   if(!r)continue;
   const f=numOrNull(r.foreign_net),t=numOrNull(r.trust_net),d=numOrNull(r.dealer_net);
   let tot=numOrNull(r.total_net);
   if(tot==null&&(f!=null||t!=null||d!=null))tot=(f||0)+(t||0)+(d||0);
   if(f==null&&t==null&&d==null&&tot==null)continue;
   days++;
   if(f!=null){sums.foreign+=f*close;seen.foreign=true;}
   if(t!=null){sums.trust+=t*close;seen.trust=true;}
   if(d!=null){sums.dealer+=d*close;seen.dealer=true;}
   if(tot!=null){sums.total+=tot*close;seen.total=true;}
  }
  if(!days||!seen[basisKey])continue;
  const yi=k=>seen[k]?sums[k]/100000000:null;
  const item={ticker,amount:yi(basisKey),foreign:yi('foreign'),trust:yi('trust'),dealer:yi('dealer'),total:yi('total'),days};
  if(dir==='buy'&&!(item.amount>0))continue;
  if(dir==='sell'&&!(item.amount<0))continue;
  out.push(item);
 }
 out.sort((a,b)=>(dir==='sell'?a.amount-b.amount:b.amount-a.amount)||a.ticker.localeCompare(b.ticker));
 return out;
}

async function amtView(){
 content.innerHTML=`<h2>法人買賣金額排行</h2><p class="subnote">法人買賣超股數乘最新收盤價估算金額（億元，普通股估算，不含 ETF），非官方公布金額；近5日也用最新收盤價估算，缺日不計。金額只顯示、不納入潛力股評分，僅供研究，不構成投資建議。</p><div id="amtMeta">讀取中…</div><div class="screenfilters"><label>法人別<select id="amtBasis"><option value="total_net">合計（外資＋投信＋自營）</option><option value="foreign_net">外資</option><option value="trust_net">投信</option><option value="dealer_net">自營商</option></select></label><label>期間<select id="amtPeriod"><option value="1">今日</option><option value="5" selected>近5日</option></select></label><label>方向<select id="amtDir"><option value="buy">買超排行</option><option value="sell">賣超排行</option></select></label><label>市場<select id="amtMarket"><option value="all">全部</option><option>TWSE</option><option>TPEx</option></select></label></div><div id="amtResults" class="tablewrap">讀取中…</div><p><button id="amtPrev">上一頁</button> <button id="amtNext">下一頁</button> <span id="amtPage"></span></p>`;
 const meta=document.getElementById('amtMeta'),target=document.getElementById('amtResults'),prev=document.getElementById('amtPrev'),next=document.getElementById('amtNext'),pageEl=document.getElementById('amtPage');
 try{
  const [instRows,screen,peData]=await Promise.all([fetchThemeInst(),(async()=>{let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_screen_snapshot').select('ticker,name,market,trade_date,close,return5,score,ma5,ma10,ma20,ma60,avg_volume5,avg_volume20').order('ticker').range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;})(),loadPePeerData()]);
  if(!target.isConnected)return;
  if(!instRows.length){meta.textContent='尚無法人資料。';target.innerHTML='尚無法人資料，請先執行 Institutional history backfill (manual only) 或 Institutional data import (manual only) 補齊法人買賣資料。';prev.disabled=next.disabled=true;return;}
  const screenMap=new Map(screen.map(x=>[x.ticker,x]));
  const dates=[...new Set(instRows.map(r=>r.trade_date).filter(Boolean))].sort().reverse();
  const snapDate=screen.reduce((a,x)=>x.trade_date&&(!a||x.trade_date>a)?x.trade_date:a,null);
  const basisName={total_net:'合計',foreign_net:'外資',trust_net:'投信',dealer_net:'自營商'};
  let page=0,list=[];let drawSeq=0;
  async function draw(){
   const basis=document.getElementById('amtBasis').value,period=Number(document.getElementById('amtPeriod').value),dir=document.getElementById('amtDir').value,market=document.getElementById('amtMarket').value;
   list=computeAmtList(instRows,dates,screenMap,basis,period,dir);
   if(market!=='all')list=list.filter(x=>(screenMap.get(x.ticker)?.market||'')===market);
   const periodLabel=period===1?'今日':'近'+Math.min(5,dates.length)+'日';
   const range=dates.length?dates[Math.min(5,dates.length)-1]+' ～ '+dates[0]:'—';
   const metaText=()=>`法人最新日 ${dates[0]||'—'}｜近${Math.min(5,dates.length)}日區間 ${range}｜行情日期 ${snapDate||'—'}｜${periodLabel}${basisName[basis]}${dir==='buy'?'買超':'賣超'}：${list.length} 檔｜估值 ${peData.valDate||'尚無估值資料'}`;
   meta.textContent=metaText();
   const mySeq=++drawSeq;
   const subset=list.slice(page*20,page*20+20);
   const missing=subset.map(x=>x.ticker).filter(t=>!peData.valuationMap.has(t));
   if(missing.length){try{const extra=await fetchValuationFor(missing);for(const [k,v] of extra)peData.valuationMap.set(k,v);const vd=[...peData.valuationMap.values()].reduce((a,x)=>!a||x.period>a?x.period:a,null);if(vd)peData.valDate=vd;}catch(e){}}
   if(mySeq!==drawSeq||!target.isConnected)return;
   meta.textContent=metaText();
   target.innerHTML=subset.length?`<table><thead><tr>${['排名','代號','名稱',periodLabel+basisName[basis]+'金額（億元）',periodLabel+'外資（億元）',periodLabel+'投信（億元）',periodLabel+'自營（億元）','收盤','5日%','技術分','本益比','同業中位數','本益比/同業'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${subset.map((x,i)=>{const s=screenMap.get(x.ticker);const c=peCells(x.ticker,peData.valuationMap,peData.peerMap);return `<tr><td>${page*20+i+1}</td><td>${esc(x.ticker)}</td><td>${s?`<button class="stocklink" data-ticker="${esc(x.ticker)}">${esc(shortName(s.name))}</button>`:esc(x.ticker)}</td><td class="${tone(x.amount)}" title="計入 ${x.days} 天"><strong>${fmt(x.amount)}</strong></td><td class="${tone(x.foreign)}">${fmt(x.foreign)}</td><td class="${tone(x.trust)}">${fmt(x.trust)}</td><td class="${tone(x.dealer)}">${fmt(x.dealer)}</td><td>${fmt(s?.close)}</td><td class="${tone(s?.return5)}">${fmt(s?.return5)}</td><td>${fmt(s?.score)}</td><td>${fmt(c.pe)}</td><td>${fmt(c.med)}</td><td>${fmt(c.ratio)}</td></tr>`}).join('')}</tbody></table>`:'符合條件的股票為 0 檔，可換個法人別、期間或方向再試。';
   target.querySelectorAll('.stocklink').forEach(b=>b.onclick=()=>{const s=screenMap.get(b.dataset.ticker);if(s)openStock({...s,market_date:s.trade_date});});
   prev.disabled=page===0;next.disabled=(page+1)*20>=list.length;pageEl.textContent=list.length?`第 ${page+1} 頁｜共 ${list.length} 檔`:'';
  }
  for(const id of ['amtBasis','amtPeriod','amtDir','amtMarket'])document.getElementById(id).onchange=()=>{page=0;draw();};
  prev.onclick=()=>{if(page>0){page--;draw();}};
  next.onclick=()=>{if((page+1)*20<list.length){page++;draw();}};
  draw();
 }catch(e){if(target.isConnected){meta.textContent='讀取失敗';target.textContent='法人金額讀取失敗：'+e.message;}}
}

// V2.10.0 營收動能清單：月營收年增/月增/累計年增與年增加速，只顯示不改評分
function computeRevList(latestRows,prevRows,screenMap,options){
 const opts=options||{};
 const sort=opts.sort||'yoy';
 const minYoy=numOrNull(opts.minYoy);
 const minRevenueYi=numOrNull(opts.minRevenueYi);
 const market=opts.market||'all';
 const prevYoyByTicker=new Map();
 for(const r of prevRows||[]){if(r?.ticker&&!prevYoyByTicker.has(r.ticker))prevYoyByTicker.set(r.ticker,numOrNull(r.payload?.yoy));}
 const out=[];const seen=new Set();
 for(const r of latestRows||[]){
  const ticker=r?.ticker;
  if(!ticker||seen.has(ticker))continue;
  seen.add(ticker);
  const p=r.payload||{};
  const revenue=numOrNull(p.revenue);
  const revenueYi=revenue==null?null:revenue/100000;
  const yoy=numOrNull(p.yoy),mom=numOrNull(p.mom),cumYoy=numOrNull(p.cumulative_yoy);
  const prevYoy=prevYoyByTicker.has(ticker)?prevYoyByTicker.get(ticker):null;
  const accel=(yoy==null||prevYoy==null)?null:yoy-prevYoy;
  if(minYoy!=null&&(yoy==null||yoy<minYoy))continue;
  if(minRevenueYi!=null&&(revenueYi==null||revenueYi<minRevenueYi))continue;
  if(market!=='all'&&(screenMap?.get(ticker)?.market||'')!==market)continue;
  out.push({ticker,revenueYi,yoy,mom,cumYoy,prevYoy,accel});
 }
 const key={yoy:'yoy',mom:'mom',cum:'cumYoy',accel:'accel'}[sort]||'yoy';
 out.sort((a,b)=>{
  const av=a[key],bv=b[key];
  if(av==null&&bv==null)return a.ticker.localeCompare(b.ticker);
  if(av==null)return 1;
  if(bv==null)return -1;
  return bv-av||a.ticker.localeCompare(b.ticker);
 });
 return out;
}

async function fetchRevData(){
 const latestQ=await db.from('gmi_fundamentals').select('period').eq('kind','revenue').order('period',{ascending:false}).limit(1);
 if(latestQ.error)throw latestQ.error;
 const period=latestQ.data?.[0]?.period;
 if(!period)return {period:null,prevPeriod:null,latest:[],prev:[]};
 const prevQ=await db.from('gmi_fundamentals').select('period').eq('kind','revenue').lt('period',period).order('period',{ascending:false}).limit(1);
 if(prevQ.error)throw prevQ.error;
 const prevPeriod=prevQ.data?.[0]?.period||null;
 async function fetchPeriod(p){let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_fundamentals').select('ticker,period,payload').eq('kind','revenue').eq('period',p).order('ticker').range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;}
 const [latest,prev]=await Promise.all([fetchPeriod(period),prevPeriod?fetchPeriod(prevPeriod):Promise.resolve([])]);
 return {period,prevPeriod,latest,prev};
}

async function revView(){
 content.innerHTML=`<h2>營收動能清單</h2><p class="subnote">月營收年增率、月增率與累計年增率；加速 = 本月年增率減上月年增率（百分點），正值代表年增速度變快。低基期公司的年增率可能很高，請配合當月營收金額一起看。營收成長不代表股價會漲，僅供研究，不構成投資建議。</p><div id="revMeta">讀取中…</div><div class="screenfilters"><label>排序<select id="revSort"><option value="yoy">年增率</option><option value="mom">月增率</option><option value="cum">累計年增率</option><option value="accel">年增加速</option></select></label><label>最低年增率<select id="revMinYoy"><option value="">全部</option><option value="0">0% 以上</option><option value="10">10% 以上</option><option value="20">20% 以上</option><option value="50">50% 以上</option></select></label><label>最低當月營收<select id="revMinRev"><option value="">全部</option><option value="1">1 億元以上</option><option value="10">10 億元以上</option></select></label><label>市場<select id="revMarket"><option value="all">全部</option><option>TWSE</option><option>TPEx</option></select></label></div><div id="revResults" class="tablewrap">讀取中…</div><p><button id="revPrev">上一頁</button> <button id="revNext">下一頁</button> <span id="revPage"></span></p>`;
 const meta=document.getElementById('revMeta'),target=document.getElementById('revResults'),prev=document.getElementById('revPrev'),next=document.getElementById('revNext'),pageEl=document.getElementById('revPage');
 try{
  const [rev,screen,peData]=await Promise.all([fetchRevData(),(async()=>{let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_screen_snapshot').select('ticker,name,market,trade_date,close,return5,score,ma5,ma10,ma20,ma60,avg_volume5,avg_volume20').order('ticker').range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;})(),loadPePeerData()]);
  if(!target.isConnected)return;
  if(!rev.latest.length){meta.textContent='尚無月營收資料。';target.innerHTML='尚無月營收資料，請先執行 Market data sync 同步基本面資料。';prev.disabled=next.disabled=true;return;}
  const screenMap=new Map(screen.map(x=>[x.ticker,x]));
  let page=0,list=[];let drawSeq=0;
  async function draw(){
   const sort=document.getElementById('revSort').value;
   const minYoyRaw=document.getElementById('revMinYoy').value;
   const minRevRaw=document.getElementById('revMinRev').value;
   const market=document.getElementById('revMarket').value;
   list=computeRevList(rev.latest,rev.prev,screenMap,{sort,minYoy:minYoyRaw===''?null:Number(minYoyRaw),minRevenueYi:minRevRaw===''?null:Number(minRevRaw),market});
   const metaText=()=>`營收月份 ${rev.period}${rev.prevPeriod?'｜上月 '+rev.prevPeriod:''}｜符合 ${list.length} 檔｜估值 ${peData.valDate||'尚無估值資料'}`;
   meta.textContent=metaText();
   const mySeq=++drawSeq;
   const subset=list.slice(page*20,page*20+20);
   const missing=subset.map(x=>x.ticker).filter(t=>!peData.valuationMap.has(t));
   if(missing.length){try{const extra=await fetchValuationFor(missing);for(const [k,v] of extra)peData.valuationMap.set(k,v);const vd=[...peData.valuationMap.values()].reduce((a,x)=>!a||x.period>a?x.period:a,null);if(vd)peData.valDate=vd;}catch(e){}}
   if(mySeq!==drawSeq||!target.isConnected)return;
   meta.textContent=metaText();
   target.innerHTML=subset.length?`<table><thead><tr>${['代號','名稱','當月營收（億元）','年增%','月增%','累計年增%','上月年增%','加速（百分點）','收盤','5日%','技術分','本益比','同業中位數','本益比/同業'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${subset.map(x=>{const s=screenMap.get(x.ticker);const c=peCells(x.ticker,peData.valuationMap,peData.peerMap);return `<tr><td>${esc(x.ticker)}</td><td>${s?`<button class="stocklink" data-ticker="${esc(x.ticker)}">${esc(shortName(s.name))}</button>`:esc(x.ticker)}</td><td>${fmt(x.revenueYi)}</td><td class="${tone(x.yoy)}">${fmt(x.yoy)}</td><td class="${tone(x.mom)}">${fmt(x.mom)}</td><td class="${tone(x.cumYoy)}">${fmt(x.cumYoy)}</td><td class="${tone(x.prevYoy)}">${fmt(x.prevYoy)}</td><td class="${tone(x.accel)}">${fmt(x.accel)}</td><td>${fmt(s?.close)}</td><td class="${tone(s?.return5)}">${fmt(s?.return5)}</td><td>${fmt(s?.score)}</td><td>${fmt(c.pe)}</td><td>${fmt(c.med)}</td><td>${fmt(c.ratio)}</td></tr>`}).join('')}</tbody></table>`:'符合條件的股票為 0 檔，可放寬年增率或營收門檻再試。';
   target.querySelectorAll('.stocklink').forEach(b=>b.onclick=()=>{const s=screenMap.get(b.dataset.ticker);if(s)openStock({...s,market_date:s.trade_date});});
   prev.disabled=page===0;next.disabled=(page+1)*20>=list.length;pageEl.textContent=list.length?`第 ${page+1} 頁｜共 ${list.length} 檔`:'';
  }
  for(const id of ['revSort','revMinYoy','revMinRev','revMarket'])document.getElementById(id).onchange=()=>{page=0;draw();};
  prev.onclick=()=>{if(page>0){page--;draw();}};
  next.onclick=()=>{if((page+1)*20<list.length){page++;draw();}};
  draw();
 }catch(e){if(target.isConnected){meta.textContent='讀取失敗';target.textContent='營收動能讀取失敗：'+e.message;}}
}


// V2.14.0 營收＋法人＋本益比組合篩選：三條件同時篩，只顯示不納入評分
function computeComboList(revRows,instRows,dates,snapMap,peMap,filters){
 const f=filters||{};
 const minYoy=numOrNull(f.minYoy);
 const minInstAmt=numOrNull(f.minInstAmt);
 const maxPeRatio=numOrNull(f.maxPeRatio);
 const market=f.market||'all';
 const sort=f.sort||'yoy';
 const dateList=[...new Set((dates||[]).filter(Boolean))].sort().reverse().slice(0,5);
 const inWindow=new Set(dateList);
 const instByTicker=new Map();
 for(const r of instRows||[]){
  if(!r?.ticker||!inWindow.has(r.trade_date))continue;
  if(!instByTicker.has(r.ticker))instByTicker.set(r.ticker,new Map());
  instByTicker.get(r.ticker).set(r.trade_date,r);
 }
 function instAmount(ticker,close){
  const byDate=instByTicker.get(ticker);
  if(!byDate||close==null)return {amt:null,days:0};
  let shares=0,days=0,seen=false;
  for(const day of dateList){
   const r=byDate.get(day);
   if(!r)continue;
   const fv=numOrNull(r.foreign_net),tv=numOrNull(r.trust_net),dv=numOrNull(r.dealer_net);
   let tot=numOrNull(r.total_net);
   if(tot==null&&(fv!=null||tv!=null||dv!=null))tot=(fv||0)+(tv||0)+(dv||0);
   if(tot==null)continue;
   shares+=tot;days++;seen=true;
  }
  return {amt:seen?shares*close/100000000:null,days};
 }
 const out=[];const seenRev=new Set();
 for(const r of revRows||[]){
  const ticker=r?.ticker;
  if(!ticker||seenRev.has(ticker))continue;
  seenRev.add(ticker);
  const p=r.payload||{};
  const yoy=numOrNull(p.yoy),mom=numOrNull(p.mom),cumYoy=numOrNull(p.cumulative_yoy);
  const snap=snapMap?.get(ticker)||null;
  const close=posNum(snap?.close);
  const inst=instAmount(ticker,close);
  const peInfo=peMap?.get(ticker)||null;
  const pe=validPe(peInfo?.pe),med=validPe(peInfo?.med);
  const ratio=peRatio(pe,med);
  if(minYoy!=null&&(yoy==null||yoy<minYoy))continue;
  if(minInstAmt!=null&&(inst.amt==null||(minInstAmt===0?!(inst.amt>0):inst.amt<minInstAmt)))continue;
  if(maxPeRatio!=null&&(ratio==null||ratio>maxPeRatio))continue;
  if(market!=='all'&&(snap?.market||'')!==market)continue;
  out.push({ticker,yoy,mom,cumYoy,instAmt:inst.amt,instDays:inst.days,pe,med,peRatio:ratio,close,return5:numOrNull(snap?.return5),score:numOrNull(snap?.score),market:snap?.market||null});
 }
 const key={yoy:'yoy',inst:'instAmt',score:'score'}[sort]||null;
 out.sort((a,b)=>{
  if(sort==='peRatio'){
   if(a.peRatio==null&&b.peRatio==null)return a.ticker.localeCompare(b.ticker);
   if(a.peRatio==null)return 1;
   if(b.peRatio==null)return -1;
   return a.peRatio-b.peRatio||a.ticker.localeCompare(b.ticker);
  }
  const av=a[key||'yoy'],bv=b[key||'yoy'];
  if(av==null&&bv==null)return a.ticker.localeCompare(b.ticker);
  if(av==null)return 1;
  if(bv==null)return -1;
  return bv-av||a.ticker.localeCompare(b.ticker);
 });
 return out;
}

async function comboView(){
 content.innerHTML=`<h2>營收＋法人＋本益比組合篩選</h2><p class="subnote">三條件同時篩：營收年增、法人近5日買超金額、本益比比同業便宜。法人金額為股數乘最新收盤價估算（億元），非官方公布金額，近5日也用最新收盤價估算，缺日不計。本益比比值低不代表低估，也可能是基本面轉弱、市場先反映。三條件是篩選工具、不是買進訊號，只顯示不納入潛力股評分，僅供研究，不構成投資建議。</p><div id="comboMeta">讀取中…</div><div class="screenfilters"><label>營收年增至少<select id="comboMinYoy"><option value="">全部</option><option value="0">0%</option><option value="10" selected>10%</option><option value="20">20%</option><option value="30">30%</option></select></label><label>法人近5日金額至少<select id="comboMinInst"><option value="">全部</option><option value="0" selected>&gt;0 億</option><option value="1">1 億</option><option value="5">5 億</option></select></label><label>本益比/同業至多<select id="comboMaxPe"><option value="">全部</option><option value="1" selected>1.0</option><option value="0.8">0.8</option><option value="0.6">0.6</option></select></label><label>市場<select id="comboMarket"><option value="all">全部</option><option>TWSE</option><option>TPEx</option></select></label><label>排序<select id="comboSort"><option value="yoy">營收年增</option><option value="inst">法人近5日金額</option><option value="peRatio">本益比比值（低→高）</option><option value="score">技術分</option></select></label></div><div id="comboResults" class="tablewrap">讀取中…</div><p><button id="comboPrev">上一頁</button> <button id="comboNext">下一頁</button> <span id="comboPage"></span></p>`;
 const meta=document.getElementById('comboMeta'),target=document.getElementById('comboResults'),prev=document.getElementById('comboPrev'),next=document.getElementById('comboNext'),pageEl=document.getElementById('comboPage');
 try{
  const [rev,instRows,screen,peData]=await Promise.all([fetchRevData(),fetchThemeInst(),(async()=>{let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_screen_snapshot').select('ticker,name,market,trade_date,close,return5,return20,score,ma5,ma10,ma20,ma60,avg_volume5,avg_volume20').order('ticker').range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;})(),loadPePeerData()]);
  if(!target.isConnected)return;
  if(!rev.latest.length){meta.textContent='尚無月營收資料。';target.innerHTML='尚無月營收資料，請先執行 Market data sync 同步基本面資料。';prev.disabled=next.disabled=true;return;}
  if(!instRows.length){meta.textContent='尚無法人資料。';target.innerHTML='尚無法人資料，請先執行 Institutional history backfill (manual only) 或 Institutional data import (manual only) 補齊法人買賣資料。';prev.disabled=next.disabled=true;return;}
  const screenMap=new Map(screen.map(x=>[x.ticker,x]));
  const dates=[...new Set(instRows.map(r=>r.trade_date).filter(Boolean))].sort().reverse();
  const snapDate=screen.reduce((a,x)=>x.trade_date&&(!a||x.trade_date>a)?x.trade_date:a,null);
  // PE 補抓：loadPePeerData 只含產業成員，營收候選股缺估值者一次補齊，之後切換門檻不需再抓
  const missing=[...new Set(rev.latest.map(x=>x.ticker).filter(t=>t&&!peData.valuationMap.has(t)))];
  if(missing.length){try{const extra=await fetchValuationFor(missing);for(const [k,v] of extra)peData.valuationMap.set(k,v);const vd=[...peData.valuationMap.values()].reduce((a,x)=>!a||x.period>a?x.period:a,null);if(vd)peData.valDate=vd;}catch(e){}}
  if(!target.isConnected)return;
  const peMap=new Map();
  for(const t of new Set(rev.latest.map(x=>x.ticker).filter(Boolean))){const c=peCells(t,peData.valuationMap,peData.peerMap);peMap.set(t,{pe:c.pe,med:c.med});}
  let page=0,list=[];let drawSeq=0;
  function draw(){
   const mySeq=++drawSeq;
   const yoyRaw=document.getElementById('comboMinYoy').value;
   const instRaw=document.getElementById('comboMinInst').value;
   const peRaw=document.getElementById('comboMaxPe').value;
   const market=document.getElementById('comboMarket').value;
   const sort=document.getElementById('comboSort').value;
   list=computeComboList(rev.latest,instRows,dates,screenMap,peMap,{minYoy:yoyRaw===''?null:Number(yoyRaw),minInstAmt:instRaw===''?null:Number(instRaw),maxPeRatio:peRaw===''?null:Number(peRaw),market,sort});
   if(mySeq!==drawSeq||!target.isConnected)return;
   const range=dates.length?dates[Math.min(5,dates.length)-1]+' ～ '+dates[0]:'—';
   meta.textContent=`營收月份 ${rev.period}｜法人最新日 ${dates[0]||'—'}｜法人近${Math.min(5,dates.length)}日區間 ${range}｜行情日期 ${snapDate||'—'}｜估值 ${peData.valDate||'尚無估值資料'}｜符合 ${list.length} 檔`;
   const subset=list.slice(page*20,page*20+20);
   target.innerHTML=subset.length?`<table><thead><tr>${['排名','代號','名稱','營收年增%','月增%','法人近5日金額（億元）','本益比','同業中位數','本益比/同業','收盤','5日%','技術分'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${subset.map((x,i)=>{const s=screenMap.get(x.ticker);return `<tr><td>${page*20+i+1}</td><td>${esc(x.ticker)}</td><td>${s?`<button class="stocklink" data-ticker="${esc(x.ticker)}">${esc(shortName(s.name))}</button>`:esc(x.ticker)}</td><td class="${tone(x.yoy)}">${fmt(x.yoy)}</td><td class="${tone(x.mom)}">${fmt(x.mom)}</td><td class="${tone(x.instAmt)}" title="計入 ${x.instDays} 天"><strong>${fmt(x.instAmt)}</strong></td><td>${fmt(x.pe)}</td><td>${fmt(x.med)}</td><td>${fmt(x.peRatio)}</td><td>${fmt(x.close)}</td><td class="${tone(x.return5)}">${fmt(x.return5)}</td><td>${fmt(x.score)}</td></tr>`}).join('')}</tbody></table>`:'符合三條件的股票為 0 檔，可放寬年增、法人金額或本益比門檻再試。';
   target.querySelectorAll('.stocklink').forEach(b=>b.onclick=()=>{const s=screenMap.get(b.dataset.ticker);if(s)openStock({...s,market_date:s.trade_date});});
   prev.disabled=page===0;next.disabled=(page+1)*20>=list.length;pageEl.textContent=list.length?`第 ${page+1} 頁｜共 ${list.length} 檔`:'';
  }
  for(const id of ['comboMinYoy','comboMinInst','comboMaxPe','comboMarket','comboSort'])document.getElementById(id).onchange=()=>{page=0;draw();};
  prev.onclick=()=>{if(page>0){page--;draw();}};
  next.onclick=()=>{if((page+1)*20<list.length){page++;draw();}};
  draw();
 }catch(e){if(target.isConnected){meta.textContent='讀取失敗';target.textContent='組合篩選讀取失敗：'+e.message;}}
}

// V2.11.0 大盤情緒儀表板：漲跌家數、站上 MA20、技術分分布與法人估算金額，只顯示不改評分
function computeSentiment(snapRows,instRows){
 const snap=snapRows||[];
 const total=snap.length;
 let up=0,down=0,flat=0,aboveMa20=0,hasMa20=0;
 const scores=[];
 const closeMap=new Map();
 for(const r of snap){
  const ret=numOrNull(r?.return1);
  if(ret!=null&&ret>0)up++;else if(ret!=null&&ret<0)down++;else flat++;
  const close=numOrNull(r?.close),ma20=numOrNull(r?.ma20);
  if(close!=null&&ma20!=null){hasMa20++;if(close>ma20)aboveMa20++;}
  const score=numOrNull(r?.score);
  if(score!=null)scores.push(score);
  const c=posNum(r?.close);
  if(r?.ticker&&c!=null&&!closeMap.has(r.ticker))closeMap.set(r.ticker,c);
 }
 scores.sort((a,b)=>a-b);
 const scoreMedian=scores.length?(scores.length%2?scores[Math.floor(scores.length/2)]:(scores[scores.length/2-1]+scores[scores.length/2])/2):null;
 const pct=(n,d)=>d>0?100*n/d:null;
 const inst=instRows||[];
 const dates=[...new Set(inst.map(r=>r?.trade_date).filter(Boolean))].sort().reverse();
 const dates5=dates.slice(0,5);
 const latestInstDate=dates[0]||null;
 function amount(rows){
  const sums={foreign:0,trust:0,dealer:0,total:0};
  const seen={foreign:false,trust:false,dealer:false,total:false};
  let uncounted=0;
  for(const r of rows){
   const close=r?.ticker?closeMap.get(r.ticker):null;
   if(close==null){uncounted++;continue;}
   const f=numOrNull(r.foreign_net),t=numOrNull(r.trust_net),d=numOrNull(r.dealer_net);
   let tot=numOrNull(r.total_net);
   if(tot==null&&(f!=null||t!=null||d!=null))tot=(f||0)+(t||0)+(d||0);
   if(f!=null){sums.foreign+=f*close;seen.foreign=true;}
   if(t!=null){sums.trust+=t*close;seen.trust=true;}
   if(d!=null){sums.dealer+=d*close;seen.dealer=true;}
   if(tot!=null){sums.total+=tot*close;seen.total=true;}
  }
  const yi=k=>seen[k]?sums[k]/100000000:null;
  return {foreign:yi('foreign'),trust:yi('trust'),dealer:yi('dealer'),total:yi('total'),uncounted};
 }
 const latestRows=latestInstDate?inst.filter(r=>r?.trade_date===latestInstDate):[];
 const rows5=inst.filter(r=>dates5.includes(r?.trade_date));
 return {
  total,up,down,flat,
  upPct:pct(up,total),downPct:pct(down,total),flatPct:pct(flat,total),
  aboveMa20,hasMa20,aboveMa20Pct:pct(aboveMa20,hasMa20),
  scoreCount:scores.length,scoreMedian,scoreGe70:scores.filter(x=>x>=70).length,
  latestInstDate,dates5,
  instLatest:amount(latestRows),
  inst5:amount(rows5)
 };
}

async function fetchSentData(){
 const snapLatestQ=await db.from('gmi_screen_snapshot').select('trade_date').order('trade_date',{ascending:false}).limit(1);
 if(snapLatestQ.error)throw snapLatestQ.error;
 const snapDate=snapLatestQ.data?.[0]?.trade_date||null;
 async function fetchSnap(){
  if(!snapDate)return [];
  let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_screen_snapshot').select('ticker,market,close,return1,ma20,score,trade_date').eq('trade_date',snapDate).order('ticker').range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;
 }
 async function fetchInst(){
  const latestQ=await db.from('gmi_institutional_daily').select('trade_date').order('trade_date',{ascending:false}).limit(1);
  if(latestQ.error)throw latestQ.error;
  const d0=latestQ.data?.[0]?.trade_date;
  if(!d0)return [];
  async function fetchDay(date){let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_institutional_daily').select('trade_date,ticker,foreign_net,trust_net,dealer_net,total_net').eq('trade_date',date).range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;}
  const guesses=guessTradingDates(d0,10);
  const all=(await Promise.all(guesses.map(fetchDay))).flat();
  const actual=[...new Set(all.map(r=>r.trade_date))].sort().reverse().slice(0,5);
  return all.filter(r=>actual.includes(r.trade_date));
 }
 const [snap,inst]=await Promise.all([fetchSnap(),fetchInst()]);
 return {snapDate,snap,inst};
}

async function sentView(){
 content.innerHTML=`<h2>大盤情緒儀表板</h2><p class="subnote">漲跌家數、站上 MA20 比例與技術分分布看市場整體強弱；法人金額為普通股估算（買賣超股數乘最新快照收盤價，不含 ETF），非官方公布金額；官方總金額見首頁總覽，近5日也用最新收盤價估算。法人資料公布較晚，法人日期可能落後股價日期，請分開看。情緒指標僅供研究，不構成投資建議。</p><div id="sentMeta">讀取中…</div><div id="sentBody">讀取中…</div>`;
 const meta=document.getElementById('sentMeta'),target=document.getElementById('sentBody');
 try{
  const data=await fetchSentData();
  if(!target.isConnected)return;
  if(!data.snap.length){meta.textContent='尚無快照資料。';target.textContent='尚無快照資料，請先執行 Market data sync。';return;}
  const s=computeSentiment(data.snap,data.inst);
  const instRange=s.dates5.length?`${s.dates5[s.dates5.length-1]} ～ ${s.dates5[0]}`:'尚無法人資料';
  meta.textContent=`股價日期 ${data.snapDate||'—'}｜快照 ${fmt(s.total)} 檔｜法人最新日 ${s.latestInstDate||'—'}｜法人近${s.dates5.length}日 ${instRange}`;
  const amt=v=>v==null?'—':fmt(v)+' 億元';
  const pctText=v=>v==null?'—':fmt(v)+'%';
  const bar=`<div style="display:flex;height:14px;border-radius:7px;overflow:hidden;background:#1e3a5c;margin:8px 0" role="img" aria-label="上漲 ${s.up} 檔、下跌 ${s.down} 檔、平盤或缺值 ${s.flat} 檔"><div style="width:${s.upPct||0}%;background:${K_UP}"></div><div style="width:${s.flatPct||0}%;background:#47617f"></div><div style="width:${s.downPct||0}%;background:${K_DOWN}"></div></div>`;
  const instCards=(title,a)=>`<h3>${title}</h3><div class="detailstats"><div>外資<br><strong class="${tone(a.foreign)}">${amt(a.foreign)}</strong></div><div>投信<br><strong class="${tone(a.trust)}">${amt(a.trust)}</strong></div><div>自營商<br><strong class="${tone(a.dealer)}">${amt(a.dealer)}</strong></div><div>合計<br><strong class="${tone(a.total)}">${amt(a.total)}</strong></div></div>${a.uncounted?`<p class="muted">有 ${fmt(a.uncounted)} 筆法人紀錄不在最新快照，未計入金額估算。</p>`:''}`;
  target.innerHTML=
   `<h3>漲跌家數（股價日期 ${esc(data.snapDate||'—')}）</h3>${bar}<div class="detailstats"><div>上漲<br><strong class="pos">${fmt(s.up)} 檔（${pctText(s.upPct)}）</strong></div><div>下跌<br><strong class="neg">${fmt(s.down)} 檔（${pctText(s.downPct)}）</strong></div><div>平盤或缺值<br><strong class="flat">${fmt(s.flat)} 檔（${pctText(s.flatPct)}）</strong></div></div>`+
   `<h3>市場強弱</h3><div class="detailstats"><div>站上 MA20<br><strong>${fmt(s.aboveMa20)} / ${fmt(s.hasMa20)} 檔（${pctText(s.aboveMa20Pct)}）</strong></div><div>技術分中位數<br><strong>${fmt(s.scoreMedian)}</strong></div><div>技術分 70 分以上<br><strong>${fmt(s.scoreGe70)} 檔</strong></div><div>有技術分<br><strong>${fmt(s.scoreCount)} 檔</strong></div></div>`+
   instCards(`法人買賣超估算金額（最新日 ${esc(s.latestInstDate||'—')}）`,s.instLatest)+
   instCards(`法人近${s.dates5.length}日累計估算金額（${esc(instRange)}）`,s.inst5);
 }catch(e){if(target.isConnected){meta.textContent='讀取失敗';target.textContent='大盤情緒讀取失敗：'+e.message;}}
}

// V2.24.0 首頁活潑化呈現輔助（純呈現計算，不改既有 compute 邏輯與資料抓取）
function livelyClampPct(v){const n=numOrNull(v);return n==null?null:Math.min(100,Math.max(0,n))}
function gaugeModel(up,total){const u=numOrNull(up),t=numOrNull(total);const pct=u!=null&&t!=null&&t>0?livelyClampPct(100*u/t):null;return {pct,dash:pct==null?0:pct/100*251.33}}
function breadthWidths(up,flat,down){const u=Math.max(0,numOrNull(up)||0),f=Math.max(0,numOrNull(flat)||0),dn=Math.max(0,numOrNull(down)||0);const t=u+f+dn;return t>0?{up:100*u/t,flat:100*f/t,down:100*dn/t}:{up:0,flat:0,down:0}}
function heatBarPct(delta,maxAbs){const dv=numOrNull(delta),m=numOrNull(maxAbs);if(dv==null||m==null||m<=0||dv===0)return 0;const w=100*Math.abs(dv)/m;return dv<0?Math.min(25,Math.max(4,w)):Math.min(100,Math.max(4,w))}
function scoreBarPct(score){return livelyClampPct(score)??0}
function amtBarPct(amount,max){const a=numOrNull(amount),m=numOrNull(max);if(a==null||m==null||m<=0||a<=0)return 0;return Math.min(100,Math.max(4,100*a/m))}
function sparkModel(series){const closes=(series||[]).map(x=>posNum(x?.close)).filter(x=>x!=null);if(closes.length<2)return null;const hi=Math.max(...closes),lo=Math.min(...closes),span=hi-lo;const points=closes.map((v,i)=>`${(4+i*312/(closes.length-1)).toFixed(1)},${(span>0?58-(v-lo)*52/span:32).toFixed(1)}`).join(' ');return {points,up:closes[closes.length-1]>=closes[0],count:closes.length}}

// V2.25.0 官方法人金額（theme snapshot payload.instAmount，單位億元）；無資料回 null，首頁 fallback 普通股估算
function officialInst(p){
 const a=p?.instAmount;if(!a||!Array.isArray(a.series)||!a.series.length)return null;
 const ok=x=>x&&['foreign','trust','dealer','total'].every(k=>numOrNull(x[k])!=null);
 const series=a.series.filter(x=>x?.date&&ok(x.combined));
 if(!series.length)return null;
 const last=series[series.length-1];
 const sum5={};for(const k of ['foreign','trust','dealer','total'])sum5[k]=Math.round(series.reduce((s,x)=>s+Number(x.combined[k]),0)*100)/100;
 const scope=a.scope==='TWSE+TPEx'||last.tpex?'上市＋上櫃官方金額':'上市官方金額';
 return {date:last.date,today:last.combined,five:sum5,days:series.length,range:series.length>1?series[0].date+' ～ '+last.date:last.date,scope};
}
// V2.23.0 四象限首頁總覽（V2.24.0 活潑化呈現）：重用既有 compute 函式與抓取方式，只呈現、不改計算
async function homeView(){
 const card=(id,title,tab,dot)=>`<section class="homecard"><div class="homehead"><h3><span class="dot ${dot}"></span>${title}</h3><button class="homemore" data-home-tab="${tab}">看全部 →</button></div><div id="${id}">讀取中…</div></section>`;
 content.innerHTML='<h2>首頁總覽</h2><p class="subnote">四象限摘要，各卡日期分開標示；法人總金額為官方金額（上市＋上櫃，抓不到上櫃時標明上市）；個股排行金額為普通股估算、不含 ETF。僅供研究，不構成投資建議。</p><div class="homegrid">'
  +card('homeSent','加權指數＋大盤情緒','sent','')
  +card('homeThemes','熱門題材升溫榜','themes','rose')
  +card('homeRank','潛力股排行','rank','amber')
  +card('homeFlow','法人資金流向','flow','mint')
  +'</div>';
 content.querySelectorAll('[data-home-tab]').forEach(b=>b.onclick=()=>show(b.dataset.homeTab));
 const amt=v=>v==null?'—':fmt(v)+' 億';
 const signed=v=>v==null?'—':(v>0?'+':'')+fmt(v);
 const pctText=v=>v==null?'—':fmt(v)+'%';
 const glow=v=>v==null?'glowflat':Number(v)>0?'glowpos':Number(v)<0?'glowneg':'glowflat';
 // 共用抓取：題材快照（含指數）、法人近5日、全市場快照；各卡獨立 catch，互不拖垮
 const themeP=themeData();
 const instP=fetchThemeInst();
 const screenP=(async()=>{let out=[];for(let off=0;;off+=500){const r=await db.from('gmi_screen_snapshot').select('ticker,name,market,trade_date,close,return1,return5,ma20,score,ma5,ma10,ma60,avg_volume5,avg_volume20').order('ticker').range(off,off+499);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<500)break;}return out;})();
 // 左上：加權指數＋大盤情緒
 (async()=>{
  const el=document.getElementById('homeSent');if(!el)return;
  try{
   const [p,screen,inst]=await Promise.all([themeP.catch(()=>null),screenP,instP]);
   if(!el.isConnected)return;
   const idx=p?.index;
   const snapDate=screen.reduce((a,x)=>x.trade_date&&(!a||x.trade_date>a)?x.trade_date:a,null);
   const s=computeSentiment(screen,inst);
   const g=gaugeModel(s.up,s.total);
   const gauge=`<div class="gauge" role="img" aria-label="上漲家數占比 ${g.pct==null?'—':fmt(g.pct)}%，上漲 ${s.up} 檔、共 ${s.total} 檔"><svg viewBox="0 0 200 112"><defs><linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#38bdf8"/></linearGradient></defs><path d="M20 102 A80 80 0 0 1 180 102" fill="none" stroke="#1c3555" stroke-width="17" stroke-linecap="round"/><path d="M20 102 A80 80 0 0 1 180 102" fill="none" stroke="url(#gaugeGrad)" stroke-width="17" stroke-linecap="round" stroke-dasharray="${g.dash.toFixed(2)} 251.33" style="filter:drop-shadow(0 0 7px #22d3ee99)"/></svg><div class="gaugenum">${g.pct==null?'—':fmt(g.pct)}</div></div><p class="gaugelabel">上漲家數占比 %（上漲 ${fmt(s.up)} / 共 ${fmt(s.total)} 檔）</p>`;
   const bw=breadthWidths(s.up,s.flat,s.down);
   const bar=`<div class="breadth" role="img" aria-label="上漲 ${s.up} 檔、平盤或缺值 ${s.flat} 檔、下跌 ${s.down} 檔"><div class="bup" style="width:${bw.up}%"></div><div class="bflat" style="width:${bw.flat}%"></div><div class="bdown" style="width:${bw.down}%"></div></div><div class="breadthlabels"><span class="pos">上漲 ${fmt(s.up)} 家</span><span class="flat">平盤 ${fmt(s.flat)}</span><span class="neg">下跌 ${fmt(s.down)} 家</span></div>`;
   const spark=sparkModel(idx?.series);
   const sparkHtml=spark?`<svg class="spark" viewBox="0 0 320 64" preserveAspectRatio="none" role="img" aria-label="加權指數近 ${spark.count} 筆走勢"><polyline points="${spark.points}" fill="none" stroke="${spark.up?K_UP:K_DOWN}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" style="filter:drop-shadow(0 0 5px ${spark.up?'#ff5a6e99':'#2ee6a899'})"/></svg>`:'';
   const arrow=idx&&Number(idx.change)>0?'▲':idx&&Number(idx.change)<0?'▼':'';
   const idxHtml=idx?`<div class="idxrow"><span class="idxlabel">加權指數</span><span class="idxbig ${glow(idx.change)}">${fmt(idx.close)}</span><span class="idxchg ${glow(idx.change)}">${arrow} ${signed(idx.changePct)}%</span></div><p class="muted">${esc(idx.date||'—')} 收盤（證交所官方）｜漲跌 ${signed(idx.change)} 點</p>${sparkHtml}`
    :'<p class="muted">加權指數待下次更新（Market data sync 跑過後顯示）。</p>';
   const off=officialInst(p);
   const instToday=off?off.today.total:s.instLatest.total;
   const instFive=off?off.five.total:s.inst5.total;
   const instDays=off?off.days:s.dates5.length;
   const instLabel=off?`${off.scope}｜法人日 ${esc(off.date)}`:`估算（普通股，不含ETF）｜法人日 ${esc(s.latestInstDate||'—')}`;
   el.innerHTML=gauge+idxHtml
    +`<p class="muted">行情日 ${esc(snapDate||'—')}｜${instLabel}</p>${bar}`
    +`<div class="detailstats"><div>站上 MA20<br><strong>${fmt(s.aboveMa20)} / ${fmt(s.hasMa20)}（${pctText(s.aboveMa20Pct)}）</strong></div><div>法人今日合計<br><strong class="${tone(instToday)}">${amt(instToday)}</strong></div><div>法人近${instDays}日合計<br><strong class="${tone(instFive)}">${amt(instFive)}</strong></div></div>`;
  }catch(e){if(el.isConnected)el.textContent='讀取失敗：'+e.message;}
 })();
 // 右上：熱門題材升溫榜＋法人近5日金額
 (async()=>{
  const el=document.getElementById('homeThemes');if(!el)return;
  try{
   const p=await themeP;
   if(!el.isConnected)return;
   if(!p){el.textContent='尚無題材快照，請執行 Market data sync。';return;}
   const rows7=p.windows?.[7]?.rows||[],rows30=p.windows?.[30]?.rows||[];
   if(!rows7.length||!rows30.length){el.textContent='尚無足夠題材資料。';return;}
   const heating=computeHeatChange(rows7,rows30).filter(x=>x.delta!=null).slice(0,5);
   const maxAbs=Math.max(0,...heating.map(x=>Math.abs(x.delta)));
   let flowByName=new Map(),flowNote='法人近5日金額讀取中…';
   const draw=()=>{
    if(!el.isConnected)return;
    el.innerHTML=`<p class="muted">近7日 vs 近30日熱度變化｜行情日 ${esc(p.marketDate||'—')}</p>`
     +`<div class="ranklist">${heating.map((x,i)=>{const f=flowByName.get(x.name);const rd=x.rankDelta;return `<div class="rankrow"><div class="rankcircle${i===0?' top':''}">${i+1}</div><div class="rankmain"><div class="rankname">${esc(x.name)}</div><div class="heatbar"><div class="heatfill${x.delta<0?' neg':''}" style="width:${heatBarPct(x.delta,maxAbs)}%"></div></div><div class="rankmeta">${x.industry?'官方產業':'自訂題材'}｜法人近5日 <span class="${tone(f)}">${amt(f)}</span></div></div><div class="rankval"><div class="big ${glow(x.delta)}">${signed(x.delta)}</div><div class="small">名次 ${rd==null?'—':rd>0?'▲'+rd:rd<0?'▼'+Math.abs(rd):'—'}</div></div></div>`}).join('')||'<p>尚無資料</p>'}</div>`
     +`<p class="muted">${esc(flowNote)}</p>`;
   };
   draw();
   try{
    const inst=await instP;
    const closeMap=new Map();
    for(const r of rows7){for(const m of r?.members||[]){const c=posNum(m?.stock?.close);if(m?.ticker&&c!=null&&!closeMap.has(m.ticker))closeMap.set(m.ticker,c);}}
    const fr=computeThemeFlows(rows7,inst,closeMap);
    flowByName=new Map(fr.flows.map(f=>[f.name,f.flow5]));
    flowNote=`法人最新日 ${fr.latestDate||'—'}｜金額為成員法人買賣超估算，候選產業關聯未驗證，題材間不可加總。`;
   }catch(e){flowNote='法人近5日金額讀取失敗，升溫榜不受影響。';}
   draw();
  }catch(e){if(el.isConnected)el.textContent='讀取失敗：'+e.message;}
 })();
 // 左下：潛力股排行前5＋法人連買
 (async()=>{
  const el=document.getElementById('homeRank');if(!el)return;
  try{
   const r=await db.from('gmi_rank_snapshot').select('payload').eq('id',1).maybeSingle();
   if(r.error)throw r.error;
   if(!el.isConnected)return;
   const p=r.data?.payload;
   if(!p?.rows?.length){el.textContent='尚無排行快照，請執行 Market data sync。';return;}
   const top=p.rows.slice(0,5);
   el.innerHTML=`<p class="muted">行情日 ${esc(p.trade_date||'—')}｜符合 ${fmt(p.eligible)} / ${fmt(p.screened)} 檔</p>`
    +`<div class="ranklist">${top.map((s,i)=>`<div class="rankrow"><div class="rankcircle${i===0?' top':''}">${i+1}</div><div class="rankmain"><div class="rankname"><button class="stocklink" data-home-rank="${i}">${esc(shortName(s.name))}</button> <span class="muted">${esc(s.ticker)}</span></div><div class="scorebar"><div class="scorefill" style="width:${scoreBarPct(s.score)}%"></div></div><div class="rankmeta">法人連買 <span data-home-streak="${esc(s.ticker)}">讀取中…</span></div></div><div class="rankval"><div class="big" style="color:var(--accent);text-shadow:0 0 12px #22d3ee88">${fmt(s.score)}</div><div class="small">總分</div></div></div>`).join('')}</div>`
    +`<p class="muted" id="homeStreakNote">法人連買讀取中…（僅顯示、不納入總分）</p>`;
   el.querySelectorAll('[data-home-rank]').forEach(b=>b.onclick=()=>openStock(top[Number(b.dataset.homeRank)]));
   try{
    const tickers=top.map(s=>s.ticker);
    const latest=await db.from('gmi_institutional_daily').select('trade_date').order('trade_date',{ascending:false}).limit(1);
    if(latest.error)throw latest.error;
    const d0=latest.data?.[0]?.trade_date;
    const note=el.querySelector('#homeStreakNote');
    if(!d0){if(note&&el.isConnected)note.textContent='尚無法人資料（僅顯示、不納入總分）。';return;}
    const guesses=guessTradingDates(d0,20);
    let rows=[];
    for(let off=0;;off+=500){
     const q=await db.from('gmi_institutional_daily').select('ticker,trade_date,total_net').in('ticker',tickers).in('trade_date',guesses).order('trade_date',{ascending:false}).range(off,off+499);
     if(q.error)throw q.error;
     rows.push(...q.data);
     if(q.data.length<500)break;
    }
    if(!el.isConnected)return;
    const result=computeStreaks(rows,tickers);
    el.querySelectorAll('[data-home-streak]').forEach(cell=>{
     const v=result.streaks.get(cell.dataset.homeStreak);
     if(v==null){cell.textContent='—';return;}
     cell.innerHTML=v>=3?`<span class="badge">連買 ${v} 天</span>`:`<span class="badge dim">${v} 天</span>`;
    });
    if(note)note.textContent=`法人連買為合計連續買超天數（法人日 ${result.latest||d0}），僅顯示、不納入總分。`;
   }catch(e){
    const note=el.querySelector('#homeStreakNote');
    if(note&&el.isConnected)note.textContent='法人連買讀取失敗，排行不受影響。';
   }
  }catch(e){if(el.isConnected)el.textContent='讀取失敗：'+e.message;}
 })();
 // 右下：法人資金流向＋買超前5
 (async()=>{
  const el=document.getElementById('homeFlow');if(!el)return;
  try{
   const [inst,screen,p]=await Promise.all([instP,screenP,themeP.catch(()=>null)]);
   if(!el.isConnected)return;
   if(!inst.length){el.textContent='尚無法人資料。';return;}
   const s=computeSentiment(screen,inst);
   const screenMap=new Map(screen.map(x=>[x.ticker,x]));
   const dates=[...new Set(inst.map(r=>r.trade_date).filter(Boolean))].sort().reverse();
   const topBuy=computeAmtList(inst,dates,screenMap,'total_net',5,'buy').slice(0,5);
   const maxAmt=Math.max(0,...topBuy.map(x=>numOrNull(x.amount)||0));
   const off=officialInst(p);
   const todayAmt=off?off.today:s.instLatest;
   const fiveAmt=off?off.five:s.inst5;
   const days=off?off.days:s.dates5.length;
   const cell=(label,k)=>`<div class="flowcell"><div class="flabel">${label}</div><div class="flowbig ${glow(todayAmt[k])}">${amt(todayAmt[k])}</div><div class="fsub">近${days}日 <span class="${tone(fiveAmt[k])}">${amt(fiveAmt[k])}</span></div></div>`;
   el.innerHTML=`<p class="muted">${off?off.scope+'｜法人日 '+esc(off.date)+'｜近'+days+'日 '+esc(off.range):'估算（普通股，不含ETF）｜法人最新日 '+esc(s.latestInstDate||'—')+'｜近'+days+'日 '+(s.dates5.length?esc(s.dates5[s.dates5.length-1])+' ～ '+esc(s.dates5[0]):'—')}</p>`
    +`<div class="flowgrid">${cell('外資','foreign')}${cell('投信','trust')}${cell('自營商','dealer')}${cell('合計','total')}</div>`
    +`<p style="font-size:1.08rem;font-weight:800;margin:14px 0 6px">近${s.dates5.length}日合計買超前5（估算）</p><p class="muted">個股金額為普通股股數×收盤價估算，不含 ETF，非官方公布金額。</p>`
    +`<div class="ranklist">${topBuy.map((x,i)=>{const sc=screenMap.get(x.ticker);return `<div class="rankrow"><div class="rankcircle${i===0?' top':''}">${i+1}</div><div class="rankmain"><div class="rankname">${sc?`<button class="stocklink" data-home-amt="${esc(x.ticker)}">${esc(shortName(sc.name))}</button>`:esc(x.ticker)} <span class="muted">${esc(x.ticker)}</span></div><div class="amtbar"><div class="amtfill" style="width:${amtBarPct(x.amount,maxAmt)}%"></div></div></div><div class="rankval"><div class="big glowpos">${amt(x.amount)}</div></div></div>`}).join('')||'<p>尚無資料</p>'}</div>`;
   el.querySelectorAll('[data-home-amt]').forEach(b=>b.onclick=()=>{const sc=screenMap.get(b.dataset.homeAmt);if(sc)openStock({...sc,market_date:sc.trade_date});});
  }catch(e){if(el.isConnected)el.textContent='讀取失敗：'+e.message;}
 })();
}
