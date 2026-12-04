import {isDeepStrictEqual} from 'node:util';
const dates=(process.env.PROBE_DATES||'2026-12-03,2026-12-02,2026-11-20').split(',').map(s=>s.trim());
if(dates.length>5||dates.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d))throw Error('Invalid dates');
const norm=s=>String(s).replace(/<[^>]*>/g,'').replace(/\s/g,'');
const num=v=>{const s=String(v??'').replaceAll(',','').trim();if(!/^[-+]?\d+$/.test(s)||!Number.isSafeInteger(Number(s)))throw Error('Invalid numeric field');return Number(s)};
async function get(url){const r=await fetch(url,{signal:AbortSignal.timeout(30000),headers:{Accept:'application/json'}});if(!r.ok)throw Error('HTTP '+r.status);return r.json()}
function iso(v){const s=String(v??'').replace(/[/-]/g,'');return s.length===7?`${+s.slice(0,3)+1911}-${s.slice(3,5)}-${s.slice(5)}`:s.length===8?`${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6)}`:null}
let mapping=null, schema=null;
function parse(j,day){const tables=j.tables??[j];const t=tables.find(t=>Array.isArray(t.fields)&&t.fields.some(f=>/代號|代碼/.test(norm(f)))&&t.fields.some(f=>/法人.*(超|淨)/.test(norm(f))));if(!t)throw Error('Unrecognized table '+JSON.stringify(tables.map(t=>({title:t.title,fields:t.fields}))).slice(0,2500));console.log('fields',JSON.stringify(t.fields));const title=String(t.title??j.title??'');const m=title.match(/(\d{3,4})[年/]\s*(\d{1,2})[月/]\s*(\d{1,2})/);const stamp=iso(j.date??t.date)??(m?iso(m[1]+m[2].padStart(2,'0')+m[3].padStart(2,'0')):null);if(stamp!==day)throw Error('Date mismatch '+stamp+' title='+title);const f=t.fields.map(norm);// Historical endpoint has repeated leaf headers. Discover positions from the
// previously verified 6488 snapshot, never from a guessed column order.
const net=f.map((x,i)=>x==='買賣超股數'?i:-1).filter(i=>i>=0);
const codeIx=f.findIndex(x=>/代號|代碼/.test(x));
const totalIx=f.findIndex(x=>/三大法人.*(買賣超|淨買)/.test(x));
console.log('table metadata',JSON.stringify(Object.fromEntries(Object.entries(t).filter(([k])=>k!=='data'))).slice(0,12000));
const signature=JSON.stringify(Object.fromEntries(Object.entries(t).filter(([k])=>/field|head|group|column/i.test(k))));
if(day==='2026-12-03'){
 const sample=(t.data??[]).find(r=>String(r[codeIx]).trim()==='6488');
 if(!sample)throw Error('Missing reference sample');
 console.log('6488 indexed row',JSON.stringify(sample.map((v,i)=>[i,v])));
 const matches=[2084320,400,71427].map(v=>net.filter(i=>num(sample[i])===v));
 if(matches.some(m=>m.length!==1))throw Error('Ambiguous reference mapping '+JSON.stringify(matches));
 mapping=[codeIx,...matches.map(m=>m[0]),totalIx]; schema=signature;
}
if(!mapping||schema!==signature)throw Error('No verified mapping or changed header schema');
const ix=mapping;
console.log('provisional indices',ix);
if(ix.some(i=>i<0)||new Set(ix).size!==5)throw Error('Invalid mapping');
const rows=new Map();for(const r of t.data??[]){const code=String(r[ix[0]]).trim();if(!/^[1-9]\d{3}$/.test(code))continue;for(const i of ix.slice(1,4)){if(f[i-2]!=='買進股數'||f[i-1]!=='賣出股數'||num(r[i-2])-num(r[i-1])!==num(r[i]))throw Error('Buy/sell/net mismatch '+code+' index '+i)}const a=ix.slice(1).map(i=>num(r[i]));if(rows.has(code)||a[0]+a[1]+a[2]!==a[3])throw Error('Duplicate or total mismatch '+code);rows.set(code,a)}if(rows.size<500)throw Error('Too few candidates '+rows.size);return rows}
let failed=false;for(const day of [...dates].sort((a,b)=>Number(b==='2026-12-03')-Number(a==='2026-12-03'))){try{const url=new URL('https://www.tpex.org.tw/www/zh-tw/insti/dailyTrade');url.search=new URLSearchParams({type:'Daily',sect:'EW',date:day.replaceAll('-','/'),id:'',response:'json'});const j=await get(url);const rows=parse(j,day);console.log('TPEx',day,'candidates',rows.size,'6488',rows.get('6488'));if(day==='2026-12-03'&&!isDeepStrictEqual(rows.get('6488'),[2084320,400,71427,2156147]))throw Error('Known snapshot sample mismatch');}catch(e){failed=true;console.error(day,e.message)}await new Promise(r=>setTimeout(r,3500))}if(failed)process.exitCode=1;
