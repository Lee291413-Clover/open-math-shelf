let editing=null,detailStart=null,view='',locked=false;
const field=(id,label,value='',hint='',opt='')=>`<label class="inputgroup"><span class="label">${esc(label)}</span><input autocomplete="off" id="${id}" class="field" value="${esc(value)}" placeholder="${esc(hint)}" ${opt}></label>`;
function detail(id){
 const b=lookup(id);if(!b)return endModal();
 currentId=id;editing=null;view='detail';detailStart={status:b.status,page:b.page,total:b.total,note:b.note};
 const base=seedMap.get(b.ref),src=base?.source;
 const file=b.file;
 const title=esc(b.zh||b.title);
 present(bar('图书详情','close',ib('like',b.favorite?'取消收藏':'收藏','heart',`aria-pressed="${!!b.favorite}"`)+ib('edit','编辑书目','edit'))+`
 <div class="content">
 <div class="detail-head"><div class="detail-art"><button type="button" data-do="enlarge" title="放大封面" aria-label="放大封面">${jacket(b)}</button></div>
 <div class="info">
 <div class="tags">${b.cats.map(k=>categoryChip(subject(k))).join('')}</div>
 <h3>${title}</h3>

 ${b.subzh?`<div class="meta">${esc(b.subzh)}</div>`:''}
 ${b.zh&&b.title?`<span class="entitle" lang="en">${esc(b.title)}</span>`:''}
 ${b.subtitle?`<div class="meta">${esc(b.subtitle)}</div>`:''}
 <div class="auname">${esc(b.author||'作者待补')}</div>
 ${b.series?`<p class="meta">${esc(b.series)}</p>`:''}
 ${b.edition?`<p class="meta">${esc(b.edition)}</p>`:''}
 <div class="refline">${b.isbn?'<span>ISBN '+esc(b.isbn)+'</span>':''}${src?`<a href="${esc(src)}" target="_blank" rel="noopener noreferrer">参考书目${icon('external')}</a>`:''}</div>

 ${b.pending?'<div class="note">待核对书名。当前中英文名称取自学科分类，收到 PDF 后可在编辑页更正。</div>':''}
 </div></div>
 <div class="pdfbox"><span class="fileinfo">${icon('file')}<span><b title="${esc(file?.name||'')}">${esc(file?.name||'未关联 PDF')}</b><small>${file?fsize(file.size)+' · '+b.total+' 页':'可直接把文件拖到书架上的封面'}</small></span></span>
 ${file?directPDF(b)+btn('read',b.page?'继续阅读':'开始阅读','book','solid'):btn('attach','关联 PDF','upload','outline')}</div>
 <form id="record" class="record">
 <div><span class="label">阅读状态</span><div class="chooser" id="states" role="group" aria-label="阅读状态">${Object.entries(statuses).map(([k,v])=>`<button type="button" data-do="status" data-id="${k}" aria-pressed="${b.status===k}">${v}</button>`).join('')}</div></div>
 <div><span class="label">阅读进度<span class="muted" id="pct"></span></span><div class="pair">
 <input id="page" class="field" aria-label="读到第几页" value="${b.page||''}" type="number" min="0" max="999999" placeholder="当前页">
 <span>/</span>
 <input id="total" class="field" aria-label="全书总页数" value="${b.total||''}" type="number" min="1" max="999999" placeholder="总页数" ${file?'readonly':''}></div></div>
 <label class="full"><span class="label">阅读笔记</span><textarea id="notes" class="field" rows="3" placeholder="读到的章节、要回看的证明或习题…" maxlength="30000">${esc(b.note)}</textarea></label>
 </form></div>
 <div class="foot">${btn('edit','编辑书目','edit','text first')}${btn('save-record','保存记录','check','solid')}</div>`,'details');
 $('[data-do="like"]').classList.toggle('liked',!!b.favorite);
 $('#page').oninput=()=>{if(+$('#page').value>0&&markedStatus()==='want')setStatus('reading');else if(+$('#page').value<+$('#total').value&&markedStatus()==='done')setStatus('reading');updatePct()};
 $('#total').oninput=updatePct;
 $('#record').onsubmit=e=>{e.preventDefault();actions['save-record']().catch(warn)};
 updatePct();
}
function markedStatus(){return $('#states [aria-pressed=true]').dataset.id}
function setStatus(status){
 $$('#states button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===status)));
 if(status==='done'&&+$('#total').value)$('#page').value=$('#total').value;
 if(status==='want')$('#page').value='';
 updatePct()
}
function updatePct(){
 const b=readRecord();
 $('#pct').textContent=b.status==='done'||(b.total&&b.page)?percentage(b)+'%':'';
 $('#page').setCustomValidity(b.total&&b.page>b.total?'当前页不能大于总页数。':'');
}
function readRecord(){
 const status=markedStatus(),total=Number($('#total').value)||0;
 return {status,page:status==='done'&&total?total:Number($('#page').value)||0,total,note:$('#notes').value}
}
function touched(){return view==='detail'&&JSON.stringify(readRecord())!==JSON.stringify(detailStart)}
async function storeRecord(){
 if(!touched())return true;
 if(!$('#record').reportValidity())return false;
 const record=readRecord(),props={...record};
 if(record.status!=='want'&&(record.status!==detailStart.status||record.page!==detailStart.page))props.opened=Date.now();
 await bookPatch(currentId,props);detailStart=record;
 return true
}
async function detailGo(fn){if(await storeRecord())await fn()}
function enlarge(){
 let b=lookup(currentId);view='zoom';
 let base=seedMap.get(b.ref);
 present(bar(b.zh||b.title,'return-detail')+`<div class="bigjacket">${jacket(b)}</div><p class="helper">${b.custom?'自选封面':assets[b.ref]?.local?'馆藏 PDF 原封面':base?`参考版封面 · <a target="_blank" rel="noopener noreferrer" href="${esc(assets[b.ref].credit)}">封面来源</a>`:'临时书封'}　${esc(b.title&&b.zh?b.title:'')}</p>`,'enlarge')
}
function blank(){
 return {id:uuid(),zh:'',title:'',subzh:'',subtitle:'',author:'',short:'',cats:subject(nav)?[nav]:[],ref:'',custom:'',pending:false,aliases:'',series:'',edition:'',isbn:'',note:'',page:0,total:0,opened:0,status:'want',favorite:false,order:Math.max(0,...state.books.map(x=>x.order))+1,added:Date.now()}
}
function readEdit(){
 if(!editing||view!=='edit')return;
 const b=editing.book;
 for(let key of ['zh','title','author','subtitle','subzh','series','edition','isbn','aliases'])b[key]=$('#f-'+key).value.trim();
 b.cats=$$('input[name=cat]:checked',modal).map(e=>e.value);
 if($('#pending'))b.pending=$('#pending').checked;
}
function choices(ids){
 return state.cats.map(c=>`<label><input name="cat" type="checkbox" value="${c.id}" ${ids.includes(c.id)?'checked':''}>${categoryChip(c)}</label>`).join('')+ib('add-cat','添加一个分类','plus')
}
function editor(id=null){
 const old=lookup(id);
 const b=old?structuredClone(old):blank();
 currentId=old?.id||null;
 editing={book:b,was:JSON.stringify(b),file:undefined,hasPending:!!b.pending,dirty:false,advanced:false,returnTo:old?'detail':'close'};
 showEdit()
}
function showEdit(){
 view='edit';
 const b=editing.book,isNew=!currentId;
 present(bar(isNew?'添加图书':'编辑书目','cancel-edit')+`
 <form id="editform" autocomplete="off">
 <div class="content">
 <div class="edit-grid">
  <div><div class="edit-art" id="edit-art">${jacket(b)}</div>
   <div class="edit-actions">${btn('pick-image','选择封面','picture')}${b.custom?`<button type="button" class="inline" data-do="default-cover">${b.ref?'恢复初始封面':'移除自选封面'}</button>`:''}
   <input id="imageUpload" type="file" accept="image/jpeg,image/png,image/webp" hidden></div>
  </div>
  <div class="fields">
   ${field('f-zh','中文书名',b.zh,'例如　实分析','maxlength="180"')}
   ${field('f-title','英文书名',b.title,'Real Analysis','maxlength="240"')}
   ${field('f-author','作者',b.author,'姓名，多位作者可用 & 分隔','maxlength="220"')}
   ${editing.hasPending?`<label class="checkline"><input id="pending" type="checkbox" ${b.pending?'checked':''}>中英文书名待核对</label>`:''}
  </div>
 </div>
 <div class="edit-extra">
  <fieldset class="catset"><legend class="label">学科分类<span class="muted">可以多选</span></legend><div id="cat-check" class="options">${choices(b.cats)}</div></fieldset>
  <div class="pdfbox"><div class="fileinfo">${icon('file')}<span><b>${esc(b.file?.name||'PDF 文件')}</b><small>${b.file?b.total+' 页 · '+fsize(b.file.size):'可以先录书名，稍后补文件'}</small></span></div>
  ${b.file?ib('detach','取消关联 PDF','x'):''}${btn('choose-edit',b.file?'更换 PDF':'关联 PDF','upload')}</div>
  <details class="adv" ${editing.advanced?'open':''}><summary>副标题、丛书与版本信息</summary>
   <div class="two">${field('f-subzh','中文副标题',b.subzh,'可选','maxlength="240"')}${field('f-subtitle','英文副标题',b.subtitle,'可选','maxlength="400"')}
   ${field('f-series','丛书或卷次',b.series,'可选','maxlength="300"')}${field('f-edition','出版社与版次',b.edition,'可选','maxlength="240"')}
   ${field('f-isbn','ISBN',b.isbn,'可选','maxlength="40"')}${field('f-aliases','搜索别名',b.aliases,'常用的叫法','maxlength="500"')}</div>
  </details>
 </div>
 </div>
 <div class="foot">${isNew?'':btn('delete','移出书架','trash','danger first')}${btn('cancel-edit','取消','','outline')}<button class="btn solid" type="submit">${isNew?'加入书架':'保存修改'}</button></div>
 </form>`,'editing');
 const form=$('#editform');
 form.oninput=e=>{editing.dirty=true;if(['f-zh','f-author','f-title'].includes(e.target.id)){readEdit();if(!bookPic(b))$('#edit-art').innerHTML=jacket(b)}};
 form.onsubmit=e=>{e.preventDefault();saveEdit().catch(warn)};
 $('.adv').ontoggle=e=>{if(editing)editing.advanced=e.target.open};
 $('#imageUpload').onchange=async e=>{let f=e.target.files?.[0];if(f)try{await chooseCoverImage(f)}catch(err){warn(err)}};
 if(isNew&&!b.zh&&!b.title)$('#f-zh').focus({preventScroll:true})
}
async function chooseCoverImage(file){
 const current=editing;readEdit();const url=await prepareImage(file);
 if(view!=='edit'||editing!==current)return;
 current.book.custom=url;current.book.coverSource='image';current.dirty=true;showEdit()
}
async function cancelEdit(){
 if(editing.dirty&&!await confirmBox('放弃本次修改？','未保存的书目和封面修改会丢失。','放弃修改',true))return;
 if(editing.returnTo==='batch')return nextBatch(false);
 if(currentId&&editing.returnTo==='detail')detail(currentId);else endModal();
}
async function saveEdit(){
 if(locked)return;readEdit();const b=editing.book,old=lookup(currentId);
 if(!b.zh&&!b.title){say('请至少填写一种语言的书名。');$('#f-zh').focus();return}
 if(!b.cats.length){say('请选择至少一个学科分类。');$('.options input')?.focus();return}
 if(old?.author!==b.author)b.short='';
 if(!old&&state.books.some(x=>((x.zh&&x.zh===b.zh)||(x.title&&x.title===b.title))&&compatible(x.author)===compatible(b.author))){
  if(!await confirmBox('已有同名书目','书架里有相同书名和作者的记录。还要另录一本吗？','仍然添加'))return;
 }
 const update=editing.file===undefined?[]:[[b.id,editing.file]];
 locked=true;
 try{
  await change(s=>{if(old){s.books[s.books.findIndex(x=>x.id===b.id)]=b}else s.books.push(b)},update);
  if(editing.returnTo==='batch')return nextBatch(true);
  if(old){detail(b.id);say('书目已更新')}else{
   endModal();navigate(b.cats.includes(nav)?nav:'all');
   const target=$('.book[data-id="'+b.id+'"]');target?.scrollIntoView({block:'nearest'});say('已加入书架')
  }
 }finally{locked=false}
}
async function deleteBook(){
 const b=lookup(currentId);if(!b)return;
 if(!await confirmBox('将这本书移出书架？','《'+(b.zh||b.title)+'》的所有分类记录、阅读笔记和书架中的 PDF 副本会一起移除。本机原件不受影响。','移出书架',true))return;
 await change(s=>{s.books=s.books.filter(x=>x.id!==b.id)},[[b.id,null]]);endModal();say('已移出书架')
}
async function categoryAdd(place){
 const value=await confirmBox('新增学科分类','一本书可以同时属于多个分类。','添加',false,{hint:'输入分类名称',max:25});
 if(!value)return;
 if(state.cats.some(c=>compatible(c.name)===compatible(value)))return say('已有这个分类。');
 const palette=['#507083','#926448','#336658','#96637b','#605292','#427c91'];
 const cat={id:uuid(),name:value,color:palette[state.cats.length%palette.length],glyph:'tag'};
 await change(s=>s.cats.push(cat));
 if(place==='edit'){readEdit();editing.book.cats.push(cat.id);editing.dirty=true;$('#cat-check').innerHTML=choices(editing.book.cats)}
 else if(place==='manage')manage();else navigate(cat.id);
}
async function categoryChange(id,remove=false){
 let c=subject(id);if(!c)return;
 if(remove){
  if(state.books.some(b=>b.cats.includes(id)))return say('请先把分类中的书移到其他分类。');
  if(!await confirmBox('删除空分类？','将删除“'+c.name+'”。','删除',true))return;
  await change(s=>{s.cats=s.cats.filter(x=>x.id!==id)});
 }else{
  const value=await confirmBox('重命名分类','分类里的图书会随之更新。','保存',false,{value:c.name,max:25});
  if(!value||value===c.name)return;
  if(state.cats.some(x=>x.id!==id&&compatible(x.name)===compatible(value)))return say('已有这个分类。');
  await change(s=>{subject(id,s).name=value});
 }
 manage();
}
function endModal(){modal.close();view='';currentId=null;editing=null;detailStart=null}
