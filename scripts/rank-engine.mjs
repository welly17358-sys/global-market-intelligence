const clamp=x=>Math.max(0,Math.min(100,x));
const num=x=>x==null||x===''||!Number.isFinite(Number(x))?null:Number(x);
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
export function rank(stocks,fund,events,themes,bt,now=Date.now()){
 const day=stocks[0]?.trade_date;const latest=new Map();for(const f of fund){const k=f.ticker+'|'+f.kind;if(!latest.has(k)||latest.get(k).period<f.period)latest.set(k,f)}
 const out=[];for(const s of stocks){const t=s.ticker;const reasons=[],risk=[];const tech=num(s.score);const rev=latest.get(t+'|revenue'),val=latest.get(t+'|valuation'),fin=latest.get(t+'|financial');const yoy=num(rev?.payload.yoy),mom=num(rev?.payload.mom),eps=num(fin?.payload.reported_eps),pe=val?.period===day?num(val.payload.pe):null;
 const fs=[yoy==null?null:clamp(50+yoy),mom==null?null:clamp(50+mom*2),eps==null?null:eps>0?75:eps<0?25:50,pe==null||pe<=0?null:clamp(90-pe)];const fundamental=fs.filter(x=>x!=null).length>=3?avg(fs.filter(x=>x!=null)):null;
 const seen=new Set();let signal=0;const hits=[];for(const e of events?.events||[]){const age=(now-Date.parse(e.published_at))/3600000;if(!Number.isFinite(age)||age<0||age>72||!e.links?.some(l=>l.ticker===t&&l.relation==='direct'))continue;const k=e.title.toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');if(seen.has(k))continue;seen.add(k);const dir=e.direction==='正向線索'?1:e.direction==='負向線索'?-1:0;signal+=dir*Math.pow(.5,age/48);hits.push({title:e.title,url:e.url,direction:e.direction});}
 const news=events?.generated_at?clamp(50+signal*15):null;
 const ts=(themes?.windows?.[7]?.rows||[]).filter(r=>r.members?.some(m=>m.ticker===t)).sort((a,b)=>(b.market??-1)-(a.market??-1));const theme=themes?.marketDate===day?(ts.length?num(ts[0].market):50):null;
 const strategies=[];if(s.cross20&&s.volume_ratio>=2)strategies.push('volume_breakout');if(s.macd_cross)strategies.push('macd');if(s.macd_cross&&s.close>s.ma20&&s.volume_ratio>=1.5)strategies.push('macd_volume');if(s.return5>5&&s.rsi>=50&&s.rsi<=70)strategies.push('momentum');if(s.bull)strategies.push('bull');if(s.bull&&strategies.includes('momentum'))strategies.push('bull_momentum');
 const stats=(bt?.rows||[]).filter(r=>r.scope===s.market&&r.h===5&&r.n>=30&&strategies.includes(r.strategy)&&num(r.net)!=null&&num(r.net_win)!=null);const backtest=bt?.end===day&&stats.length?avg(stats.map(r=>clamp(50+r.net*8+(r.net_win-50)*.5))):null;
 const parts={tech,fundamental,news,theme,backtest};const weights={tech:30,fundamental:25,news:15,theme:20,backtest:10};let coverage=0,total=0;for(const k in weights){if(parts[k]!=null){coverage+=weights[k];total+=parts[k]*weights[k]/100}else total+=50*weights[k]/100;}
 let penalty=0;if(s.rsi>75){penalty+=5;risk.push('RSI過熱')}if(s.return5>20){penalty+=5;risk.push('短期急漲')}if(s.ma20>0&&s.close/s.ma20>1.15){penalty+=5;risk.push('偏離MA20')}if(pe>60){penalty+=3;risk.push('高本益比（未分產業）')}
 if(yoy!=null)reasons.push(`營收YoY ${yoy}%`);if(ts.length)reasons.push(ts[0].name);if(hits.length)reasons.push(`直接新聞 ${hits.length} 篇`);if(stats.length)reasons.push('符合歷史策略 '+stats.map(r=>r.strategy).join('、'));
 if(tech==null||coverage<70||num(s.turnover_proxy)==null||s.turnover_proxy<30000000)continue;
 out.push({ticker:t,name:s.name,market:s.market,close:s.close,ma5:s.ma5,ma10:s.ma10,ma20:s.ma20,ma60:s.ma60,score:Math.round(clamp(total-penalty)*10)/10,parts,coverage,penalty,risk,reasons,hits:hits.slice(0,5),themes:ts.map(r=>r.name),periods:{revenue:rev?.period,financial:fin?.period,valuation:val?.period}});
 }return out.sort((a,b)=>b.score-a.score||b.coverage-a.coverage||a.ticker.localeCompare(b.ticker));}
