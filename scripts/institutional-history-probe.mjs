import {isDeepStrictEqual} from 'node:util';
const dates=(process.env.PROBE_DATES||'2026-12-03,2026-12-02,2026-11-20').split(',').map(s=>s.trim());
if(dates.length>5||dates.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d))throw Error('Invalid dates');
const norm=s=>String(s).replace(/<[^>]*>/g,'').replace(/\s/g,'');
const num=v=>{const s=String(v??'').replaceAll(',','').trim();if(!/^[-+]?\d+$/.test(s)||!Number.isSafeInteger(Number(s)))throw Error('Invalid numeric field');return Number(s)};
async function get(url){const r=await fetch(url,{signal:AbortSignal.timeout(30000),headers:{Accept:'application/json'}});if(!r.ok)throw Error('HTTP '+r.status);return r.json()}
function iso(v){const s=String(v??'').replace(/[/-]/g,'');return s.length===7?`${+s.slice(0,3)+1911}-${s.slice(3,5)}-${s.slice(5)}`:s.length===8?`${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6)}`:null}

function parse(j,day){const tables=j.tables??[j];const t=tables.find(t=>Array.isArray(t.fields)&&t.fields.some(f=>/代號|代碼/.test(norm(f)))&&t.fields.some(f=>/法人.*(超|淨)/.test(norm(f))));if(!t)throw Error('Unrecognized table '+JSON.stringify(tables.map(t=>({title:t.title,fields:t.fields}))).slice(0,2500));console.log('fields',JSON.stringify(t.fields));const title=String(t.title??j.title??'');const m=title.match(/(\d{3,4})[年/]\s*(\d{1,2})[月/]\s*(\d{1,2})/);const stamp=iso(j.date??t.date)??(m?iso(m[1]+m[2].padStart(2,'0')+m[3].padStart(2,'0')):null);if(stamp!==day)throw Error('Date mismatch '+stamp+' title='+title);const f=t.fields.map(norm);// Validate the observed grouped layout and arithmetic across all candidates.
const expected=['代號','名稱',...Array.from({length:7},()=>['買進股數','賣出股數','買賣超股數']).flat(),'三大法人買賣超股數合計'];
if(!isDeepStrictEqual(f,expected))throw Error('Unexpected header schema '+JSON.stringify(f));
const ix=[0,10,13,22,23];
console.log('candidate indices',ix);
const rows=new Map();let distinguishing=0;
for(const r of t.data??[]){const code=String(r[0]).trim();if(!/^[1-9]\d{3}$/.test(code))continue;
if(r.length!==24)throw Error('Unexpected row length '+code);
const n=r.map((v,i)=>i<2?v:num(v));
for(const i of [4,7,10,13,16,19,22])if(n[i-2]-n[i-1]!==n[i])throw Error('Buy/sell/net mismatch '+code+' index '+i);
for(const i of [8,9,10])if(n[i]!==n[i-6]+n[i-3])throw Error('Foreign subtotal mismatch '+code);
for(const i of [20,21,22])if(n[i]!==n[i-6]+n[i-3])throw Error('Dealer subtotal mismatch '+code);
if(n[4]!==n[10])distinguishing++;
const a=ix.slice(1).map(i=>n[i]);if(rows.has(code)||a[0]+a[1]+a[2]!==a[3])throw Error('Duplicate or total mismatch '+code);rows.set(code,a)}
if(rows.size<500)throw Error('Too few candidates '+rows.size);
console.log('rows distinguishing foreign subtotal',distinguishing);
return rows}
let failed=false;for(const day of [...dates].sort((a,b)=>Number(b==='2026-12-03')-Number(a==='2026-12-03'))){try{const url=new URL('https://www.tpex.org.tw/www/zh-tw/insti/dailyTrade');url.search=new URLSearchParams({type:'Daily',sect:'EW',date:day.replaceAll('-','/'),id:'',response:'json'});const j=await get(url);const rows=parse(j,day);console.log('TPEx',day,'candidates',rows.size,'6488',rows.get('6488'));if(day==='2026-12-03'&&!isDeepStrictEqual(rows.get('6488'),[2084320,400,71427,2156147]))throw Error('Known snapshot sample mismatch');}catch(e){failed=true;console.error(day,e.message)}await new Promise(r=>setTimeout(r,3500))}if(failed)process.exitCode=1;
