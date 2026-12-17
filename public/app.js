const $=s=>document.querySelector(s), icon=n=>`<svg class="icon" aria-hidden="true"><use href="/icons.svg#${n}"/></svg>`,esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`)
document.querySelectorAll('[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i))
let db={},page=0,tab=0,filter='',source='',limit=12,records=[],saved=JSON.parse(localStorage.saved||'[]'),timer
function theme(dark){document.body.classList.toggle('dark',dark);$('#theme').innerHTML=icon(dark?'sun':'moon');localStorage.xzTheme=dark?'dark':'light'}
theme(localStorage.xzTheme!=='light');$('#theme').onclick=()=>theme(localStorage.xzTheme!=='dark')
const stamp=t=>new Date(t*1000+28800000).toISOString().slice(5,16).replace('T',' ')
function ago(t){let m=Math.floor((Date.now()/1000-t)/60);return m<1?'刚刚':m<60?m+' 分钟前':m<1440?Math.floor(m/60)+' 小时前':stamp(t).slice(0,5)}
function toast(t){clearTimeout(timer);$('#toast').textContent=t;$('#toast').style.opacity=1;timer=setTimeout(()=>$('#toast').style.opacity=0,2200)}
function change(p,t=0){page=p;tab=t;source=filter=$('input').value='';limit=12;render();window.scrollTo(0,0)}
$('input').oninput=()=>{limit=12;filter=source='';render()}
document.onkeydown=e=>{if(e.key==='/'&&document.activeElement!==$('input')){e.preventDefault();$('input').focus()}}
$('#all').onclick=()=>change(1);$('#status').onclick=()=>$('dialog').showModal();$('#close').onclick=()=>$('dialog').close()
const link=x=>`href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"`
function stats(x){return `<div class="stats">${x.lang?`<span><b class="dot" style="background:${({Python:'#3572a5',Shell:'#69bb43',JavaScript:'#ecc435',HTML:'#e34c26',Go:'#00add8',Rust:'#c18460'})[x.lang]||'#8070d8'}"></b>${esc(x.lang)}</span>`:''}<span title="累计 Stars">${icon('star')}${x.stars.toLocaleString('en-US')}</span>${x.license?`<em>${esc(x.license)} · ${esc(x.created)} 创建</em>`:`<em title="今日新增 Stars">+${x.gain.toLocaleString('en-US')} 今日</em>`}</div>`}
let chinese=true
function display(x,k){return esc(chinese&&x['zh_'+k]||x[k])}
function rank(rows){$('#rank').innerHTML=rows.slice(0,6).map((x,i)=>`<a class="repo" ${link(x)}><b>${i+1}</b><div><strong>${display(x,'title')}</strong><p>${display(x,'desc')}</p>${stats(x)}</div></a>`).join('')||'<p>暂无榜单</p>'}
function render(){
 $('#lang').textContent=chinese?'查看原文':'显示中文' 
 const q=$('input').value.trim().toLowerCase(),search=!!q&&page!==3
 $('nav').innerHTML=['情报总览','开源项目','前沿技术','我的收藏'].map((n,i)=>`<button data-page="${i}" class="${!search&&page===i?'active':''}">${n}</button>`).join('')
 const fresh=db['GitHub AI']?.items||[],gh=db.GitHub?.items||[],news=Object.values(db).flatMap(s=>s.items).filter(x=>x.date).sort((a,b)=>b.date-a.date)
 rank(gh)
 const all=page===3?saved:search?[...news,...gh,...fresh]:page===1?(tab?fresh:gh):page===2?news.filter(x=>x.tech):news.filter(x=>!x.tech)
 let rows=all.filter(x=>[x.title,x.zh_title,x.zh_desc,x.src,x.desc,x.lang,x.cat].join(' ').toLowerCase().includes(q))
 const tabs=search?['搜索结果']:page===0?['全部资讯','大模型','AI 应用','算力硬件','机器人','行业动态']:page===1?['GitHub 热门项目','近 30 天 AI 新项目']:page===2?['前沿技术']:['我的收藏']
 if(!search&&page===0&&tab)rows=rows.filter(x=>x.cat===tabs[tab])
 $('#tabs').innerHTML=tabs.map((t,i)=>`<button data-tab="${i}" class="${i===(search?0:tab)?'active':''}">${t}</button>`).join('')
 const projects=!search&&page===1,keys=[...new Set(rows.map(x=>projects?x.lang:x.src).filter(Boolean))]
 function select(id,values,value,ic){return `<label class="select">${icon(ic)}<select id="${id}" aria-label="${values[0]}">${values.map((v,i)=>`<option value="${i?esc(v):''}" ${v===value?'selected':''}>${esc(v)}</option>`).join('')}</select>${icon('chevron-down')}</label>`}
 if(!keys.includes(source))source=''
 if(source)rows=rows.filter(x=>(projects?x.lang:x.src)===source)
 if(projects&&filter)rows=[...rows].sort((a,b)=>filter==='累计星标'?b.stars-a.stars:b.gain-a.gain)
 else if(filter)rows=rows.filter(x=>x.date&&Date.now()/1000-x.date<86400*parseInt(filter))
 $('#filters').innerHTML=select('source',[projects?'全部语言':'全部来源',...keys],source,'layers')+select('date',projects?(tab?['默认排名','累计星标']:['默认排名','累计星标','今日新增']):['全部时间','1 天内','7 天内','30 天内'],filter,projects?'star':'calendar-days')+`<small>共 ${rows.length} 条</small>`
 $('#source').onchange=e=>{source=e.target.value;limit=12;render()};$('#date').onchange=e=>{filter=e.target.value;limit=12;render()}
 records=rows.slice(0,limit)
 $('#feed').innerHTML=records.map((x,i)=>{
 const on=saved.some(y=>y.url===x.url),logo={'IT之家':'IT','36氪':'36','雷峰网':'雷','Hugging Face':'🤗','Google AI':'G','OpenAI':'O'}[x.src]
 return `<article><div class="by">${logo?`<b data-src="${esc(x.src)}">${logo}</b>`:icon('github')}${esc(x.src)}${x.date?`<span>·</span><time title="${stamp(x.date)}">${ago(x.date)}</time><em class="tag">${esc(x.cat)}</em>`:''}<button class="save ${on?'on':''}" data-save="${i}" aria-label="${on?'取消收藏':'收藏'}">${icon('bookmark')}</button></div><a ${link(x)}><h2>${display(x,'title')}</h2><p>${display(x,'desc')}</p></a>${x.date?'':stats(x)}</article>`}).join('')+(rows.length>limit?'<button id="more">加载更多</button>':'')||`<div class="empty">${page===3&&!q&&!filter&&!source?'还没有收藏，点击资讯或项目旁的书签即可保存到本浏览器。':'未找到匹配内容，请尝试其他关键词或筛选条件。'}</div>`
}
document.addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;let d=b.dataset;if('page'in d)change(+d.page);if('tab'in d&&!$('input').value)change(page,+d.tab);if(b.id==='more'){limit+=12;render()}if('save'in d){let x=records[d.save],on=saved.some(y=>y.url===x.url);saved=on?saved.filter(y=>y.url!==x.url):[x,...saved];localStorage.saved=JSON.stringify(saved);render();toast(on?'已取消收藏':'已保存到我的收藏')}})
async function load(manual=false){$('#sync').classList.add('spin');try{const r=await fetch('/api');if(!r.ok)throw Error();db=await r.json();let list=Object.values(db);if(!list.length){setTimeout(load,3000);return}let count=list.filter(x=>x.ok).length;$('#status').innerHTML=`<b class="dot ${count===list.length?'':'warn'}"></b>${count===list.length?'采集正常':count+'/'+list.length+' 来源正常'}`;$('#time').textContent='最近更新 '+stamp(Math.max(...list.map(s=>s.time)));$('#sources').innerHTML=Object.entries(db).map(([n,s])=>`<div>${esc(n)}<span>${s.ok?'正常':'异常'} · ${s.items.length} 条 · ${s.time?stamp(s.time):'暂无数据'}</span></div>`).join('');render();if(manual)toast('已刷新最新采集结果')}catch{$('#status').textContent='连接异常';toast('数据加载失败，请稍后刷新')}finally{setTimeout(()=>$('#sync').classList.remove('spin'),550)}}
$('#sync').onclick=()=>load(true);load();setInterval(load,180000)

$('#lang').onclick=()=>{chinese=!chinese;render()}
