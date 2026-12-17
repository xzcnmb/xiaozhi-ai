import calendar, concurrent.futures, json, re, threading, time, urllib.request
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
import feedparser
from bs4 import BeautifulSoup

feeds = {'IT之家':'https://www.ithome.com/rss/', '36氪':'https://www.36kr.com/feed', '雷峰网':'https://www.leiphone.com/feed', 'Hugging Face':'https://huggingface.co/blog/feed.xml','Google AI':'https://blog.google/technology/ai/rss/', 'OpenAI':'https://openai.com/news/rss.xml','GitHub':'https://github.com/trending'}
feeds['GitHub AI']='https://api.github.com/search/repositories?q=topic:ai+created:>{}+stars:>10&sort=stars'
cache = Path('data.json')
state = json.loads(cache.read_bytes()) if cache.exists() else {}

def get(src):
    since = time.strftime('%Y-%m-%d',time.gmtime(time.time()-30*86400))
    req = urllib.request.Request(feeds[src].format(since),headers={'User-Agent':'Mozilla/5.0'})
    with urllib.request.urlopen(req,timeout=18) as r:
        raw = r.read(6000000)
    if src=='GitHub AI':
        for item in json.loads(raw)['items']:
            license_id=(item.get('license') or {}).get('spdx_id')
            if license_id not in ('MIT','Apache-2.0','BSD-3-Clause','BSD-2-Clause','GPL-3.0','AGPL-3.0','GPL-2.0','MPL-2.0','ISC','Unlicense'): continue
            if not re.fullmatch(r'[\w.-]+/[\w.-]+',item['full_name']):continue
            yield dict(title=item['full_name'],url='https://github.com/'+item['full_name'],desc=item['description'] or '',lang=item['language'] or '',stars=item['stargazers_count'],license=license_id,created=item['created_at'][:10],src=src)
        return
    if src=='GitHub':
        for row in BeautifulSoup(raw,'html.parser').select('article.Box-row'):
            def text(selector):
                e=row.select_one(selector)
                return e.get_text(' ',strip=True) if e else ''
            def number(selector):
                return int(re.sub(r'\D','',text(selector)) or 0)
            name=row.select_one('h2 a')['href'].strip('/')
            if re.fullmatch(r'[\w.-]+/[\w.-]+',name):
                yield dict(title=name,url='https://github.com/'+name,desc=text('p'),lang=text('[itemprop=programmingLanguage]'),stars=number('a[href$="/stargazers"]'),gain=number('.float-sm-right'),src=src)
        return
    tech=src in ('Google AI','OpenAI','Hugging Face')
    for item in feedparser.parse(raw).entries[:40]:
        title=item.get('title','').strip()
        dt=item.get('published_parsed') or item.get('updated_parsed')
        link=item.get('link','')
        if not dt or not link.startswith(('https://','http://')): continue
        if not tech and not re.search(r'人工智能|(?<![a-z])ai(?![a-z])|openai|大模型|机器人|具身|智能体|千问|豆包|GPT|claude|deepseek|gemini|神经网络|多模态|机器学习|深度学习|算力|agent|智谱|推理芯片|开源模型',title,re.I):continue
        cat='AI 应用'
        for key,pattern in [('机器人','机器人|具身|robot'),('算力硬件','芯片|算力|GPU|显存|推理卡'),('大模型','大模型|模型|GPT|claude|deepseek|gemini|LLM|model|多模态'),('行业动态','融资|投资|营收|离职|大战|亿元|收购|监管|大会')]:
            if re.search(pattern,title,re.I):cat=key;break
        desc=BeautifulSoup(item.get('summary',''),'html.parser').get_text(' ',strip=True)
        desc=re.sub(r'\s+',' ',desc)
        desc=re.sub(r'^IT之家 .*?日消息[，、 ]*','',desc)
        yield dict(title=title,url=link,src=src,cat=cat,tech=tech,date=calendar.timegm(dt),desc=desc[:260])

def update(src):
    prev=state.get(src,{'items':[],'time':0})
    try:
        rows=list(get(src))
        if not rows:raise ValueError('empty feed')
        if not src.startswith('GitHub'):
            rows=list({r['url']:r for r in prev['items']+rows}.values())
            rows=sorted(rows,key=lambda r:-r['date'])[:120]
        print(src,len(rows),flush=True)
        return dict(items=rows,time=int(time.time()),ok=True)
    except Exception as e:
        print(src,str(e),flush=True)
        return {**prev,'ok':False}

def translate(data):
    from urllib.parse import quote
    old={r['url']:r for feed in state.values() for r in feed['items']}
    pending={}
    for feed in data.values():
        for row in feed['items']:
            if not (row.get('tech') or row['src'].startswith('GitHub')):continue
            for field in (('title','desc') if row.get('tech') else ('desc',)):
                text=row[field]
                if not text or re.search('[一-龥]',text):continue
                key='zh_'+field
                prev=old.get(row['url'],{})
                if prev.get(field)==text and prev.get(key):row[key]=prev[key]
                else:pending.setdefault(' '.join(text.split())[:350],[]).append((row,key))
    def batch(lines):
        try:
            url='https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&q='+quote('\n'.join(lines))
            with urllib.request.urlopen(url,timeout=8) as r:
                parts=json.load(r)[0]
            out=''.join(v[0] for v in parts if v[0]).strip().splitlines()
            if len(out)!=len(lines):return
            for original,zh in zip(lines,out):
                for row,key in pending[original]:row[key]=zh.strip()
        except Exception as e:print('translation:',type(e).__name__,flush=True)
    lines=list(pending)
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        list(pool.map(batch,[lines[i:i+9] for i in range(0,len(lines),9)]))

def collect():
    global state
    while True:
        with concurrent.futures.ThreadPoolExecutor(7) as pool:
            fresh=dict(zip(feeds,pool.map(update,feeds)))
        translate(fresh)
        state=fresh
        tmp=cache.with_suffix('.tmp')
        tmp.write_text(json.dumps(state,ensure_ascii=False))
        tmp.replace(cache)
        time.sleep(900)

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=='/api':
            body=json.dumps(state,ensure_ascii=False).encode()
            typ='application/json'
        elif path in ('/','/app.js','/style.css','/icons.svg','/wave.png'):
            f=Path('public')/ (path[1:] or 'index.html')
            if not f.exists():return self.send_error(404)
            body=f.read_bytes()
            typ={'.js':'application/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png'}[f.suffix]
        else:return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type',typ+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-cache')
        self.end_headers()
        self.wfile.write(body)

if __name__=='__main__':
    threading.Thread(target=collect,daemon=True).start()
    ThreadingHTTPServer(('0.0.0.0',8080),Handler).serve_forever()
