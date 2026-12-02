const base=process.env.SUPABASE_URL?.replace(/\/$/,'');
const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!base||!key)throw Error('Missing Supabase secrets');
const r=await fetch(`${base}/rest/v1/rpc/gmi_build_screen`,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(120000)});
const body=await r.text();if(!r.ok)throw Error(`${r.status}: ${body}`);console.log('Screen snapshot rows:',body);
