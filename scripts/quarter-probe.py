import argparse, json, pathlib, re, time, urllib.request, urllib.parse
from html.parser import HTMLParser
class Tables(HTMLParser):
    def __init__(self):
        super().__init__(); self.tables=[]; self.stack=[]; self.text=[]
    def handle_starttag(self, tag, attrs):
        if tag=='table': self.stack.append({'rows':[], 'row':None,'cell':None})
        if not self.stack:return
        t=self.stack[-1]
        if tag=='tr': t['row']=[]
        if tag in ('td','th') and t['row'] is not None:t['cell']=[]
    def handle_data(self,d):
        self.text.append(d)
        if self.stack and self.stack[-1]['cell'] is not None:self.stack[-1]['cell'].append(d)
    def handle_endtag(self,tag):
        if not self.stack:return
        t=self.stack[-1]
        if tag in ('td','th') and t['cell'] is not None:
            t['row'].append(' '.join(''.join(t['cell']).split()));t['cell']=None
        if tag=='tr' and t['row'] is not None:t['rows'].append(t['row']);t['row']=None
        if tag=='table':self.tables.append(self.stack.pop()['rows'])
URL='https://mops.twse.com.tw/mops/web/ajax_t163sb04'
def fetch(year,q,market):
    body=urllib.parse.urlencode({'encodeURIComponent':'1','step':'1','firstin':'1','off':'1','TYPEK':market,'year':str(year-1911),'season':f'{q:02d}'}).encode()
    req=urllib.request.Request(URL,data=body,headers={'User-Agent':'GMI historical financial research/2.8.4','Referer':'https://mops.twse.com.tw/mops/web/t163sb04','Content-Type':'application/x-www-form-urlencoded'})
    with urllib.request.urlopen(req,timeout=45) as r:
        if urllib.parse.urlparse(r.url).hostname!='mops.twse.com.tw':raise ValueError('Unexpected redirect')
        return r.read().decode('utf-8-sig')
def inspect(html):
    p=Tables();p.feed(html); out=[]
    for table in p.tables:
        for i,row in enumerate(table):
            if any(re.search('公司代[號碼]',c) for c in row) and any('每股盈餘' in c for c in row):
                records=[r for r in table[i+1:] if len(r)==len(row) and re.fullmatch(r'\d{4}',r[0])]
                if records:out.append({'headers':row,'count':len(records),'examples':[r for r in records if r[0] in ('2330','2383','6285')][:3] or records[:2]})
                break
    return {'tables':out,'visible_text_prefix':' '.join(' '.join(p.text).split())[:1800]}
def main():
    a=argparse.ArgumentParser();a.add_argument('--year',type=int,required=True);a.add_argument('--quarter',type=int,choices=range(1,5),required=True);args=a.parse_args(); assert 2013<=args.year<=2100
    root=pathlib.Path('quarter-diagnostics');root.mkdir(exist_ok=True);errors=0
    for market in ('sii','otc'):
        stem=f'{args.year}-Q{args.quarter}-{market}'
        try:
            html=fetch(args.year,args.quarter,market);(root/(stem+'.html')).write_text(html,encoding='utf-8'); report=inspect(html);(root/(stem+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');print(stem,json.dumps(report,ensure_ascii=False));
            if sum(t['count'] for t in report['tables'])<100:raise ValueError('Insufficient recognized company rows')
        except Exception as e:errors+=1;print(stem,type(e).__name__,str(e))
        time.sleep(4)
    if errors:raise SystemExit(1)
if __name__=='__main__':main()
