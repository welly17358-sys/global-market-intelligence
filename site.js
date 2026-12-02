import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const config=window.GMI_CONFIG||{};
const notice=document.getElementById('notice'),content=document.getElementById('content');
const configured=config.supabaseUrl?.startsWith('https://')&&!config.supabaseUrl.includes('YOUR-PROJECT')&&config.supabaseAnonKey&&!config.supabaseAnonKey.includes('YOUR-');
const db=configured?createClient(config.supabaseUrl,config.supabaseAnonKey):null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Date(v).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):'未提供';
const validUrl=u=>{try{const x=new URL(u);return ['https:','http:'].includes(x.protocol)?x.href:'#'}catch{return '#'}};
const fmt=n=>n==null?'—':Number(n).toLocaleString('zh-TW',{maximumFractionDigits:2});
const tone=n=>n==null?'':Number(n)>0?'pos':Number(n)<0?'neg':'flat';
const shortName=n=>String(n??'').replace(/股份有限公司$|有限公司$/,'');
let active='news';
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
  document.getElementById('newsCount').textContent=fmt(newsCount);
  document.getElementById('stockCount').textContent=fmt(stockCount);
  document.getElementById('syncStatus').textContent=logs[0]?.status==='success'?'成功':logs[0]?.status==='error'?'失敗':logs[0]?.status==='partial'?'部分完成':logs[0]?.status==='stale'?'來源未更新':'尚無紀錄';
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
 async function render(){const id=++seq,needle=input.value.trim();prev.disabled=next.disabled=true;if(!/^\d{0,6}$/.test(needle)){target.textContent='請輸入數字代號';return}target.textContent='查詢中…';try{const r=await db.rpc('gmi_metrics',{p_prefix:needle,p_offset:page*50,p_limit:51});if(id!==seq)return;if(r.error)throw r.error;const rows=r.data||[];const fields=['close','return1','return3','return5','return10','return20','return60','ma5','ma10','ma20','ma60','volume','avg_volume5','avg_volume20','volume_ratio'];const labels=['收盤','1日%','3日%','5日%','10日%','20日%','60日%','MA5','MA10','MA20','MA60','成交量','5日均量','20日均量','均量比'];target.innerHTML='<table><thead><tr><th>代號</th><th>名稱</th><th>最後有效日</th><th>狀態</th>'+labels.map(x=>`<th>${x}</th>`).join('')+'</tr></thead><tbody>'+rows.slice(0,50).map(x=>`<tr><td>${esc(x.ticker)}</td><td><button class="stocklink" data-ticker="${esc(x.ticker)}" title="${esc(x.name)}">${esc(shortName(x.name))}</button></td><td>${esc(x.trade_date||'—')}</td><td>${x.trade_date&&x.trade_date===x.market_date?'當日有價':'缺當日行情'}</td>${fields.map(k=>`<td class="${k.startsWith('return')?tone(x[k]):''}">${fmt(x[k])}${k.startsWith('return')&&x[k]!=null?'%':''}</td>`).join('')}</tr>`).join('')+'</tbody></table>';target.querySelectorAll('.stocklink').forEach(b=>b.onclick=()=>openStock(rows.find(x=>x.ticker===b.dataset.ticker)));info.textContent=`第 ${page+1} 頁`;prev.disabled=page===0;next.disabled=rows.length<=50;}catch(e){if(id===seq)target.textContent='讀取失敗：'+e.message}}
 input.addEventListener('input',()=>{clearTimeout(t);page=0;++seq;t=setTimeout(render,300)});prev.onclick=()=>{if(page>0){page--;render()}};next.onclick=()=>{page++;render()};await render();
}
async function show(tab){active=tab;document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));content.textContent='載入中…';
 try{
 if(tab==='news'){
  const r=await db.from('market_briefs').select('brief_date,kind,category,title,summary,importance_score,source_urls,generated_at').order('brief_date',{ascending:false}).order('importance_score',{ascending:false}).limit(100);
  if(r.error)throw r.error;
  const all=r.data||[],day=all[0]?.brief_date,rows=all.filter(x=>x.brief_date===day);
  const section=(kind,heading)=>{const items=rows.filter(x=>x.kind===kind);return `<h3>${heading}（${items.length}）</h3>`+(items.length?items.map(x=>{const links=(Array.isArray(x.source_urls)?x.source_urls:[]).map(z=>`<a href="${esc(validUrl(z.url))}" target="_blank" rel="noopener noreferrer">${esc(z.source||'原始來源')}</a>`).join(' · ');return `<div class="item"><strong>${esc(x.title)}</strong><small>${esc(x.category)} · 重要性 ${esc(x.importance_score)}/100</small><p>${esc(x.summary)}</p><small>來源：${links||'未提供'}</small></div>`}).join(''):'本次沒有符合條件的事件。')};
  content.innerHTML='<h2>每日市場情報摘要</h2><p class="subnote">'+(day?'摘要日期：'+esc(day):'尚無摘要')+'｜規則式篩選與標題摘要，非 AI 全文分析；事件重要性不代表股價漲跌機率。新聞來源目前僅 TechNews。</p>'+(day?section('event','重大市場事件')+section('trend','產業與技術趨勢'):'請先在 Supabase 執行 sql/v20_briefs.sql，再到 GitHub Actions 執行 Market data sync 產生摘要。');
 }else if(tab==='stocks')await stockView();
 else if(tab==='mops'){
  const rows=await query('mops_disclosures','ticker,title,url,published_at',60,'published_at');
  content.innerHTML='<h2>MOPS 重大訊息</h2><p class="muted">資料接入尚未實作；以下僅顯示資料庫現有紀錄。</p>'+(rows.length?rows.map(x=>`<div class="item"><a href="${esc(validUrl(x.url))}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a><small>${esc(x.ticker)} · ${esc(date(x.published_at))}</small></div>`).join(''):'目前無資料。');
 }else{
  const rows=await query('sync_logs','source_id,status,records_count,finished_at,detail',30,'finished_at');
  content.innerHTML='<h2>同步紀錄</h2><p class="muted">擷取新資料：GitHub → Actions → Manual market data sync → Run workflow。此頁的重新讀取按鈕只重新查詢 Supabase。</p>'+rows.map(x=>`<div class="item"><strong>${esc(x.source_id)} · ${esc(x.status)}</strong><small>${esc(date(x.finished_at))} · ${esc(x.records_count)} 筆 · ${esc(x.detail||'')}</small></div>`).join('');
 }
 }catch(e){content.textContent='讀取失敗：'+e.message}
}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.tab)));
document.getElementById('reloadData').addEventListener('click',refresh);
refresh();

async function openStock(stock){
 const dialog=document.createElement('dialog');dialog.innerHTML=`<div class="detailhead"><h2>${esc(stock.ticker)} ${esc(shortName(stock.name))}</h2><button data-close>關閉</button></div><p class="muted">${esc(stock.name)}｜未還原權息；依有效行情序列繪圖，缺日不補值。</p><div class="detailstats">${[['收盤',stock.close],['MA5',stock.ma5],['MA10',stock.ma10],['MA20',stock.ma20],['MA60',stock.ma60]].map(([k,v])=>`<div>${k}<br><strong>${fmt(v)}</strong></div>`).join('')}</div><div><button data-range="20">20日</button> <button data-range="60">60日</button> <button data-range="all">全部</button></div><div class="chart">讀取中…</div>`;
 document.body.append(dialog);dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();const chart=dialog.querySelector('.chart');
 try{let rows=[];for(let offset=0;;offset+=500){const r=await db.from('stock_prices').select('trade_date,close,volume').eq('ticker',stock.ticker).order('trade_date',{ascending:false}).range(offset,offset+499);if(r.error)throw r.error;if(!dialog.isConnected)return;rows.push(...r.data);if(r.data.length<500)break;}rows=rows.reverse().filter(x=>x.close!=null&&Number(x.close)>0);if(!rows.length){chart.textContent='沒有有效行情';return}
 const prices=rows.map(x=>Number(x.close));const ema=(a,n)=>{let v;return a.map(x=>v=v===undefined?x:v+(x-v)*2/(n+1))};const e12=ema(prices,12),e26=ema(prices,26),dif=e12.map((v,i)=>v-e26[i]),signal=ema(dif,9);let gain=0,loss=0,rsi=null;for(let i=1;i<prices.length;i++){const d=prices[i]-prices[i-1];if(i<=14){gain+=Math.max(d,0)/14;loss+=Math.max(-d,0)/14}else{gain=(gain*13+Math.max(d,0))/14;loss=(loss*13+Math.max(-d,0))/14}if(i>=14)rsi=loss===0?(gain===0?50:100):100-100/(1+gain/loss)}
 function draw(range){if(!dialog.isConnected)return;const data=range==='all'?rows:rows.slice(-Number(range));const vals=data.map(x=>Number(x.close)),lo=Math.min(...vals),hi=Math.max(...vals),maxVol=Math.max(1,...data.map(x=>Number(x.volume)||0));const X=i=>45+i*710/Math.max(1,data.length-1),Y=v=>25+(hi-v)*150/(hi-lo||1);const points=vals.map((v,i)=>`${X(i)},${Y(v)}`).join(' ');const bw=Math.min(12,650/data.length);chart.innerHTML=`<p>有效行情 ${data.length} 筆｜${esc(data[0].trade_date)} ～ ${esc(data.at(-1).trade_date)}</p><svg viewBox="0 0 800 290" role="img" aria-label="收盤價與成交量走勢"><text x="45" y="15" font-size="12">收盤 ${fmt(hi)}</text><line x1="45" y1="180" x2="755" y2="180" stroke="#c9d5e2"/><polyline points="${points}" fill="none" stroke="#164c83" stroke-width="2"/>${vals.length===1?`<circle cx="45" cy="${Y(vals[0])}" r="3" fill="#164c83"/>`:''}<text x="45" y="195" font-size="12">最低 ${fmt(lo)}｜成交量</text>${data.map((x,i)=>x.volume==null?'':`<rect x="${X(i)-bw/2}" y="${270-65*Number(x.volume)/maxVol}" width="${bw}" height="${65*Number(x.volume)/maxVol}" fill="#7895b2"/>`).join('')}</svg><div class="detailstats"><div>RSI14<br><strong>${fmt(rsi)}</strong></div><div>MACD DIF<br><strong>${fmt(rows.length>=35?dif.at(-1):null)}</strong></div><div>Signal<br><strong>${fmt(rows.length>=35?signal.at(-1):null)}</strong></div><div>5日均量<br><strong>${fmt(stock.avg_volume5)}</strong></div><div>20日均量<br><strong>${fmt(stock.avg_volume20)}</strong></div></div><p class="muted">RSI、MACD 依有效收盤序列計算，MACD 使用首筆價格初始化 EMA；歷史不足或缺日可能造成差異。最後有效日：${esc(stock.trade_date||'—')}｜${stock.trade_date===stock.market_date?'當日有價':'缺當日行情'}</p>`;dialog.querySelectorAll('[data-range]').forEach(b=>b.classList.toggle('active',b.dataset.range===range));}
 dialog.querySelectorAll('[data-range]').forEach(b=>b.onclick=()=>draw(b.dataset.range));draw('60');
 }catch(e){chart.textContent='歷史行情讀取失敗：'+e.message}
}
