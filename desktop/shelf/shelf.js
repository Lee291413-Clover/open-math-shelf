const navLabels={all:'全部图书',physical:'已有 PDF',missing:'待补 PDF',recent:'最近阅读',favorite:'我的收藏'};
function menuRow(id,label,count,ico){
 const on=nav===id&&!filterText;
 return `<button data-do="nav" data-id="${id}" class="nav${on?' active':''}" ${on?'aria-current="page"':''}>${ico}<span class="name">${esc(label)}</span><span class="n">${count}</span></button>`
}
function percentage(b){return b.status==='done'?100:b.total&&b.page?clamp(Math.round(100*b.page/b.total),1,100):0}
function progressLabel(b){return b.status==='reading'&&b.page?b.total?percentage(b)+'%':'第 '+b.page+' 页':statuses[b.status]}
function flagLine(b){
 const pct=percentage(b);
 return `<span class="flags">${b.status==='reading'?`<span>在读${b.page?' · '+progressLabel(b):''}</span>${pct?`<span class="progress"><span style="width:${pct}%"></span></span>`:''}`:b.status==='done'?`<span>已读完</span>`:''}${b.file?`<span class="filetag">${icon('file')} PDF · ${b.total} 页</span>`:''}</span>`
}
function tile(b){
 const zh=b.zh||b.title, en=b.zh?b.title:'',au=b.short||b.author;
 const label=esc([zh,en,b.author].filter(Boolean).join(' · '));
 return `<article class="book" data-id="${b.id}">
 <div class="bookface">
  <button type="button" class="artbox" data-do="${b.file?'open':'book'}" data-id="${b.id}" title="${b.file?'阅读 PDF':'查看书目'}" aria-label="${b.file?'阅读':'详情'} ${label}">${jacket(b)}</button>
  <button type="button" class="btext" data-do="book" data-id="${b.id}" title="查看书目与阅读记录" aria-label="书目详情 ${label}"><span class="btitle${zh.length>10?' long':''}">${zh==='现代数学物理方法 I：泛函分析'?'<span class="keep">现代数学物理方法 I</span><span class="keep">泛函分析</span>':esc(zh)}</span>${en?`<span class="ben">${esc(en)}</span>`:''}<span class="bauthor">${esc(au||'作者待补')}</span>${flagLine(b)}</button>
  <span class="listmeta" data-do="book" data-id="${b.id}">${b.cats.map(k=>categoryChip(subject(k))).join('')}</span>
  <span class="liststatus" data-do="book" data-id="${b.id}">${esc(progressLabel(b))}</span>
 </div>
 <button class="heart" data-do="star" data-id="${b.id}" aria-pressed="${!!b.favorite}" title="${b.favorite?'取消收藏':'收藏'}" aria-label="${b.favorite?'取消收藏':'收藏'} ${esc(zh)}">${icon('heart')}</button>
 </article>`;
}
function drawNav(){
 if(!domains[nav]&&!Object.hasOwn(navLabels,nav)&&!subject(nav))nav='all';
 $('#primary').innerHTML=menuRow('all',navLabels.all,state.books.length,icon('books'))+menuRow('physical',navLabels.physical,state.books.filter(x=>x.file).length,icon('file'))+menuRow('missing',navLabels.missing,state.books.filter(x=>!x.file).length,icon('download'))+menuRow('recent',navLabels.recent,state.books.filter(x=>x.opened).length,icon('time'))+menuRow('favorite',navLabels.favorite,state.books.filter(x=>x.favorite).length,icon('heart'));
 $('#subjects').innerHTML=Object.entries(domains).map(([k,v])=>menuRow(k,v,state.books.filter(b=>inDomain(b,k)).length,icon(k==='math'?'real':k==='phys'?'physics':k==='outside'?'book':'geometry'))).join('')+state.cats.map(c=>menuRow(c.id,c.name,state.books.filter(b=>b.cats.includes(c.id)).length,glyph(c))).join('');
}
function render(){
 drawNav();
 const root=entries(),books=root.filter(b=>statusTab==='all'||b.status===statusTab),recent=nav==='recent'&&!filterText;
 $('#title').textContent=filterText?'搜索结果':domains[nav]||navLabels[nav]||subject(nav).name;$('#title').title=$('#title').textContent;
 $('#count').textContent=books.length+' 本';
 $('#filters').innerHTML=Object.entries({all:'全部',...statuses}).map(([k,v])=>`<button data-do="filter" data-id="${k}" aria-pressed="${k===statusTab}">${v}${k!=='all'&&root.some(b=>b.status===k)&&root.some(b=>b.status!==k)?`<span class="num">${root.filter(b=>b.status===k).length}</span>`:''}</button>`).join('');
 $('#order').hidden=recent;$('.views .divider').hidden=recent;
 $('#order').innerHTML=icon('sort')+'<span>'+sorts[orderBy]+'</span>'+icon('chevron');
 $('#order').setAttribute('aria-label','排序，当前按'+sorts[orderBy]);
 for(let key of ['grid','list'])$('#'+key).setAttribute('aria-pressed',String(layout===key));
 const shelf=$('#shelf');shelf.className=layout;shelf.innerHTML=books.map(tile).join('');
 const empty=$('#empty');empty.hidden=books.length>0;shelf.hidden=!books.length;$('#bottom').hidden=!books.length;
 $('.search kbd').hidden=!!filterText;$('.search button').hidden=!filterText;
 const lab=$('#search-label');lab.hidden=!filterText;
 if(filterText)lab.innerHTML=`在全库搜索 “${esc(filterText)}” <button data-do="clear">返回书架</button>`;
 if(!books.length){
  let vals=filterText?['search','没有找到这本书','试试作者姓氏、中文书名或英文关键词。','clear','清空搜索']:nav==='favorite'?['heart','还没有收藏','点书封右上角的爱心，把常用教材放在这里。','all','浏览全部图书']:nav==='missing'?['check','所有书目都已关联 PDF','新增书目后可以在这里查找缺少文件的书。','all','浏览全部图书']:recent?['time','还没有阅读记录','打开一本 PDF 或更新阅读进度后，它会出现在这里。','all','浏览全部图书']:['books','这里还没有图书','添加书目或从本机导入 PDF。','new','添加图书'];
  if(root.length&&statusTab!=='all')vals=['book','暂无“'+statuses[statusTab]+'”图书','点封面可以更改阅读状态。','unfilter','查看全部状态'];
  empty.innerHTML=icon(vals[0])+`<h2>${vals[1]}</h2><p>${vals[2]}</p>`+btn(vals[3],vals[4],'','soft');
 }
}
function navigate(id){nav=id;statusTab='all';filterText='';$('#search').value='';closeNav();render();window.scrollTo(0,0)}
function sortMenu(){
 if(popup.matches(':popover-open'))return hideMenu();
 showMenu($('#order'),Object.entries(sorts).map(([k,v])=>`<button role="menuitemradio" aria-checked="${orderBy===k}" data-do="order" data-id="${k}">${v}${orderBy===k?icon('check'):''}</button>`).join(''));$('#order').setAttribute('aria-expanded','true');
}
function setup(){
 fillIcons();$('#decoration').innerHTML=wire();preferences(true);
 $('#search').addEventListener('input',e=>{filterText=e.target.value.trim();statusTab='all';render()});
 $('#search').addEventListener('search',e=>{if(!e.target.value){filterText='';render()}});
 window.addEventListener('focus',()=>refresh().catch(warn));
}
async function boot(){
 setup();try{await initDB()}catch(e){console.error(e);storageOK=false;
 if(window.DeskData?.desktop){document.body.textContent='本机资料未能载入。原资料已保留，请检查数据目录或重启学习工作台。';return}
 say('浏览器禁用了本地存储，目前只能浏览书架。',10000)}
 if(location.hash==='#outside')nav='outside';
 render();window.Study?.boot().catch(warn);
}
