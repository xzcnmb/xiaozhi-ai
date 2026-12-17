from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import server

with ThreadPoolExecutor(8) as pool:
    data = dict(zip(server.feeds, pool.map(server.update, server.feeds)))
if not any(feed['ok'] for feed in data.values()):
    raise RuntimeError('No fresh feeds; leaving previous deployment intact')
server.translate(data)
output = json.dumps(data, ensure_ascii=False)
Path('data.json').write_text(output)
Path('public/data.json').write_text(output)
for name in ('index.html','app.js','style.css'):
    p = Path('public') / name
    s = p.read_text().replace('href="/', 'href="./').replace('src="/', 'src="./').replace("url('/wave.png')", "url('./wave.png')")
    s = s.replace("fetch('/api')", "fetch('./data.json',{cache:'no-store'})")
    p.write_text(s)
