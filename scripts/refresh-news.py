import json, urllib.request, urllib.parse, xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from pathlib import Path
from datetime import datetime, timezone, timedelta
p=Path('src/news.json')
old=json.loads(p.read_text()) if p.exists() else {}
out=dict(old)
for lang,hl,gl,ceid,queries in [
 ('vi','vi','VN','VN:vi',['sầu riêng thị trường xuất khẩu','thị trường nông sản Việt Nam']),
 ('en','en-US','US','US:en',['Vietnam durian market exports','Vietnam agricultural commodity market']),
 ('zh-cn','zh-CN','CN','CN:zh-Hans',['越南 榴莲 市场 出口','越南 农产品 市场'])]:
 items={}
 success=0
 for category,q in enumerate(queries):
  try:
   url='https://news.google.com/rss/search?'+urllib.parse.urlencode(dict(q=q+' when:14d',hl=hl,gl=gl,ceid=ceid))
   req=urllib.request.Request(url,headers={'User-Agent':'HanDiNewsReader/1.0'})
   with urllib.request.urlopen(req,timeout=30) as res:
    root=ET.fromstring(res.read(2000000))
   success+=1
   for x in root.findall('./channel/item')[:20]:
    title=x.findtext('title','').strip()
    link=x.findtext('link','')
    source=x.findtext('source','').strip()
    date=parsedate_to_datetime(x.findtext('pubDate',''))
    if not title or not source or not link.startswith('https://news.google.com/') or date < datetime.now(timezone.utc)-timedelta(days=14): continue
    if title.endswith(' - '+source): title=title[:-len(source)-3]
    items[title.casefold()]={'title':title,'url':link,'source':source,'date':date.isoformat(),'category':category}
  except Exception as e:
   print(lang,category,type(e).__name__,str(e))
 if success==len(queries) and items:
  out[lang]=sorted(items.values(),key=lambda x:x['date'],reverse=True)[:24]
if out==old:
 print('No changes; retaining previous snapshot')
else:
 p.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
