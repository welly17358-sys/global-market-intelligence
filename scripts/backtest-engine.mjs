export const horizons=[1,3,5,10,20];
export const strategies=['volume_breakout','bull','macd','momentum','macd_volume','bull_momentum','inst_buy3','inst_buy5','foreign_buy3','trust_buy3','inst_amount'];
export function calculate(rows,companies,inst){
 const dates=[...new Set(rows.map(r=>r.trade_date))].sort(), by=new Map(), groups=new Map();
 const instBy=new Map();if(Array.isArray(inst))for(const r of inst){if(!instBy.has(r.ticker))instBy.set(r.ticker,new Map());instBy.get(r.ticker).set(r.trade_date,{total:r.total_net==null?null:Number(r.total_net),foreign:r.foreign_net==null?null:Number(r.foreign_net),trust:r.trust_net==null?null:Number(r.trust_net)});}
 for(const r of rows){if(!by.has(r.ticker))by.set(r.ticker,new Map());by.get(r.ticker).set(r.trade_date,r)}
 const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const valid=r=>r&&r.close!=null&&Number(r.close)>0&&r.volume!=null&&Number(r.volume)>0;
 const market=new Map();
 for(const [ticker,map] of by){const c=companies.get(ticker);if(!c)continue;const p=dates.map(d=>map.get(d));for(let i=0;i<p.length;i++)for(const h of horizons){const path=p.slice(i,i+h+1);if(path.length!==h+1||!path.every(valid))continue;const k=`${c.market}|${i}|${h}`,a=market.get(k)||[0,0];a[0]+=100*(Number(path.at(-1).close)/Number(path[0].close)-1);a[1]++;market.set(k,a)}}
 for(const [ticker,map] of by){const c=companies.get(ticker);if(!c)continue;const p=dates.map(d=>map.get(d));let run=[],e12=0,e26=0,sig=0,g=0,l=0;const imap=instBy.get(ticker)||new Map();let istreak=0,fstreak=0,tstreak=0;
 for(let i=0;i<p.length;i++){const iv=imap.get(dates[i]);istreak=iv&&Number.isFinite(iv.total)&&iv.total>0?istreak+1:0;fstreak=iv&&Number.isFinite(iv.foreign)&&iv.foreign>0?fstreak+1:0;tstreak=iv&&Number.isFinite(iv.trust)&&iv.trust>0?tstreak+1:0;if(!valid(p[i])){run=[];continue}const x=Number(p[i].close),v=Number(p[i].volume),prev=run.at(-1),oldDif=e12-e26,oldSig=sig;run.push({x,v});const n=run.length;if(n===1){e12=e26=x;sig=g=l=0;continue}const delta=x-prev.x;e12+=(x-e12)*2/13;e26+=(x-e26)*2/27;sig+=(e12-e26-sig)*2/10;g=n<=15?g+Math.max(delta,0)/14:(g*13+Math.max(delta,0))/14;l=n<=15?l+Math.max(-delta,0)/14:(l*13+Math.max(-delta,0))/14;const rsi=l===0?(g===0?50:100):100-100/(1+g/l);const ma=k=>avg(run.slice(-k).map(z=>z.x));const hits=[];
 if(n>=21&&prev.x<=avg(run.slice(-21,-1).map(z=>z.x))&&x>ma(20)&&v/avg(run.slice(-20).map(z=>z.v))>=2)hits.push('volume_breakout');
 if(n>=20&&ma(5)>ma(10)&&ma(10)>ma(20))hits.push('bull');
 if(n>=36&&oldDif<=oldSig&&e12-e26>sig)hits.push('macd');
 if(n>=15&&x/run[n-6].x>1.05&&rsi>=50&&rsi<=70)hits.push('momentum');
 if(hits.includes('macd')&&n>=20&&x>ma(20)&&v/avg(run.slice(-20).map(z=>z.v))>=1.5)hits.push('macd_volume');
 if(hits.includes('bull')&&hits.includes('momentum'))hits.push('bull_momentum');
 if(istreak>=3)hits.push('inst_buy3');
 if(istreak>=5)hits.push('inst_buy5');
 if(fstreak>=3)hits.push('foreign_buy3');
 if(tstreak>=3)hits.push('trust_buy3');
 if(i>=4){let amt=0,ok=true;for(let j=i-4;j<=i;j++){const q=imap.get(dates[j]);if(!q||!Number.isFinite(q.total)){ok=false;break}amt+=q.total}if(ok&&amt*x>=100000000)hits.push('inst_amount');}
 for(const strategy of hits)for(const scope of ['ALL',c.market])for(const h of horizons){const key=`${strategy}|${scope}|${h}`;if(!groups.has(key))groups.set(key,{strategy,scope,h,signals:0,values:[],net:[],excess:[],adverse:[],details:[]});const a=groups.get(key);a.signals++;const path=p.slice(i+1,i+h+2);if(path.length!==h+1||!path.every(valid))continue;const entry=Number(path[0].close),exit=Number(path.at(-1).close),ret=100*(exit/entry-1);a.values.push(ret);a.net.push(100*(exit*(1-.001425-.003)/(entry*(1+.001425))-1));if(scope===c.market){a.details.push({ticker,signal:dates[i],entry:dates[i+1],exit:dates[i+h+1],ret,net:a.net.at(-1)});if(a.details.length>30)a.details.sort((a,b)=>b.signal.localeCompare(a.signal)||a.ticker.localeCompare(b.ticker)).pop();}a.adverse.push(Math.min(0,...path.map(z=>100*(Number(z.close)/entry-1))));const b=market.get(`${c.market}|${i+1}|${h}`);if(b?.[1])a.excess.push(ret-b[0]/b[1]);}
 }}
 const mean=a=>a.length?avg(a):null;const median=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?(s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2:null};
 return {start:dates[0],end:dates.at(-1),days:dates.length,stocks:companies.size,rows:[...groups.values()].map(a=>({strategy:a.strategy,scope:a.scope,h:a.h,signals:a.signals,n:a.values.length,mean:mean(a.values),median:median(a.values),win:a.values.length?100*a.values.filter(x=>x>0).length/a.values.length:null,net:mean(a.net),net_win:a.net.length?100*a.net.filter(x=>x>0).length/a.net.length:null,details:a.details,excess:mean(a.excess),adverse:mean(a.adverse),worst:a.adverse.length?Math.min(...a.adverse):null}))};
}
