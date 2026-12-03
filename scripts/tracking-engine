export const horizons=[1,3,5,10,20];
const valid=r=>r&&Number(r.close)>0&&Number(r.volume)>0;
export function evaluate(history,prices,companies){
 const dates=[...new Set(prices.map(r=>r.trade_date))].sort(), by=new Map(), markets=new Map(), cache=new Map();
 for(const r of prices){if(!by.has(r.ticker))by.set(r.ticker,new Map());by.get(r.ticker).set(r.trade_date,r);}
 for(const c of companies){if(!markets.has(c.market))markets.set(c.market,[]);if(by.has(c.ticker))markets.get(c.market).push(by.get(c.ticker));}
 function ret(map,path){if(!path.every(d=>valid(map?.get(d))))return null;return 100*(Number(map.get(path.at(-1)).close)/Number(map.get(path[0]).close)-1);}
 function benchmark(m,path){const k=m+'|'+path.join(',');if(!cache.has(k)){const a=(markets.get(m)||[]).map(x=>ret(x,path)).filter(x=>x!==null);cache.set(k,a.length?{mean:a.reduce((s,x)=>s+x,0)/a.length,n:a.length}:null);}return cache.get(k);}
 return history.flatMap(h=>h.payload.rows.map((s,i)=>{const start=dates.findIndex(d=>d>h.signal_date);const results={};for(const n of horizons){if(start<0||start+n>=dates.length){results[n]={status:'pending'};continue;}const path=dates.slice(start,start+n+1),map=by.get(s.ticker),r=ret(map,path);if(r===null){results[n]={status:'missing'};continue;}const b=benchmark(s.market,path);results[n]={status:'ok',entry:path[0],exit:path.at(-1),ret:r,net:100*((1+r/100)*(1-.001425-.003)/(1+.001425)-1),excess:b?r-b.mean:null,benchmark_n:b?.n??0};}return {signal_date:h.signal_date,rank:i+1,ticker:s.ticker,name:s.name,market:s.market,score:s.score,themes:s.themes||[],results};}));
}
