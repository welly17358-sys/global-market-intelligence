import os,json,urllib.request,urllib.parse,datetime,collections,sys

def inspect(rows):
    groups=collections.defaultdict(dict)
    for r in rows:
        if not all(k in r for k in ('date','type','value')): raise ValueError('Unexpected row schema')
        groups[r['date']][r['type']]=r['value']
    dates=sorted(groups)[-8:]
    keys=('EPS','Revenue','GrossProfit','OperatingIncome')
    print('Available types:', sorted({r['type'] for r in rows}))
    for d in dates: print(d,json.dumps({k:groups[d].get(k) for k in keys},ensure_ascii=False))
    if len(dates)<8 or any(any(groups[d].get(k) is None for k in keys) for d in dates): raise ValueError('Missing quarters or required metrics')

def main():
    token=os.environ.get('FINMIND_TOKEN')
    if not token: raise SystemExit('Missing FINMIND_TOKEN secret')
    failed=False
    for code in ('2330','2383','6488'):
        print('\nStock',code,flush=True)
        try:
            params={'dataset':'TaiwanStockFinancialStatements','data_id':code,'start_date':f'{datetime.date.today().year-3}-01-01','token':token}
            url='https://api.finmindtrade.com/api/v4/data?'+urllib.parse.urlencode(params)
            with urllib.request.urlopen(url,timeout=45) as response: payload=json.load(response)
            if payload.get('status')!=200: raise ValueError('API returned non-success status')
            rows=payload.get('data',[])
            print('Rows:',len(rows)); inspect(rows)
        except Exception as e:
            print('FAILED:',type(e).__name__, str(e).replace(token,'[REDACTED]') if isinstance(e,ValueError) else 'Request or parsing failed')
            failed=True
    return int(failed)
if __name__=='__main__': sys.exit(main())
