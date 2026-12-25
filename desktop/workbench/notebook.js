'use strict';
window.WorkNotes=(W,handling)=>{
 const {C,desk,rows,get,save,anchor,ico,button:B,mini:M,bname,stamp,rich,download,go,tab,dialog,closePopup,draw,counts,by,all,say,clip,ensure}=W;
 let focus='',edit=false,listMode='book',loading=0,pendingWord=null;
 const titleOf=v=>(v.trim().split(/\n/).find(x=>x.trim())||'未命名笔记').replace(/^[#>\s*-]*/,'').slice(0,45)||'未命名笔记';
 const same=(a,b)=>a.book===b.book&&a.page===b.page&&JSON.stringify(a.region||null)===JSON.stringify(b.region||null);
 const link=(doc,r)=>{if(r&&!doc.refs.some(x=>same(x,r)))doc.refs.push(structuredClone(r))};
 function current(){return get(focus)}
 function card(doc){
    return `<button type="button" class="wbNoteCard" data-wb="readNote" data-k="${doc.id}"><b>${esc(doc.title||'未命名笔记')}</b><p>${esc(doc.text.slice(0,130)||'空白笔记')}</p><small>${stamp(doc.at)}　${doc.refs.length} 处关联</small></button>`
 }
 async function make(text,refs,title=''){
   const note={kind:'note',id:uuid(),title:title||titleOf(text),text,refs:[],at:Date.now(),older:[]};for(const r of refs)link(note,r);await save(note);return note
 }
 async function receive(item,target,original){
    const note=target.note?get(target.note):null;
    let created='';
    if(note&&original&&note.at===original.at){
      const d=structuredClone(note);
      d.older=[{text:note.text,title:note.title,at:note.at},...(note.older||[])].slice(0,12);
      d.text=item.a;d.at=Date.now();for(const r of [item.anchor,...item.refs])link(d,r);await save(d);
      created=d.id
    }else{
      const d=await make(item.a,[item.anchor,...item.refs],target.note?(original?.title||'笔记')+' · 新草稿':item.q.slice(0,50));created=d.id
    }
    if(C.ctx===target.ctx&&C.tab==='chat'&&!C.draft){focus=created;edit=false;tab('notes')}
    say('AI 笔记已保存在本机。')
 }
 function render(t){
   if(t==='word')return wordPanel();
   const el=by('#wbBody'),a=anchor(),doc=current();
   if(!doc){
     let arr=rows('note').filter(v=>listMode==='all'||v.refs.some(r=>r.book===a.book&&(listMode==='book'||r.page===a.page))).reverse();
     el.innerHTML=`<div class="wbChatTop">${B('requestNew','让 AI 写','ask','','wbSoft')}${B('newNote','空白笔记','plus')}${M('connection','笔记设置与备份','settings')}</div>
       <div class="wbScroller"><div class="wbSeg wbNoteFilters">${[['page','本页'],['book','本书'],['all','全部']].map(([v,t])=>B('listNotes',t,'',v,v===listMode?'wbChosen':'')).join('')}</div>
       <input type="search" id="wbSearchNotes" class="wbInput" placeholder="搜索标题和笔记正文">
       <div id="wbCards">${arr.map(card).join('')||`<div class="wbWelcome"><div class="wbStar">${ico('note')}</div><h3>从一句话开始</h3><p>直接告诉助手你想怎么写。<br>笔记可关联多本书和多个选区。</p></div>`}</div></div>`;
      by('#wbSearchNotes').oninput=e=>{const v=e.target.value.toLowerCase();by('#wbCards').innerHTML=arr.filter(n=>(n.title+n.text).toLowerCase().includes(v)).map(card).join('')};
      return
   }
   el.innerHTML=`<div class="wbChatTop wbEditorHead">${M('notesBack','笔记列表','back')}<span id="wbSaved">本机已保存</span>${B('toggleNote',edit?'预览':'编辑',edit?'book':'edit')}${M('requestEdit','按要求交给 AI 修改','ask')}${M('noteActions','导出、同步与历史','settings')}</div>
    <div class="wbNoteRefs">${doc.refs.map((r,i)=>B('noteGo',bname(r.book)+' · '+r.page+' 页','link',String(i),'wbSoft')).join('')}${B('addHere','关联此页','plus')}</div>
    <div class="wbScroller wbEditor">${edit?`<input class="wbInput" id="wbNoteTitle" aria-label="笔记标题" placeholder="标题可留空" value="${esc(doc.title)}"><textarea spellcheck="false" id="wbNoteText" aria-label="笔记正文" placeholder="在这里自由书写…">${esc(doc.text)}</textarea>`:
     `<h3 class="wbNoteTitle">${esc(doc.title||'未命名笔记')}</h3><article class="wbRich" id="wbNoteView">${rich(doc.text)}</article>`}</div>
     <div class="wbFootTools">${B('requestEdit','让 AI 修改','ask')}${B('noteActions','导出与同步','download')}</div>`;
    if(edit){
      const changed=async()=>{const m=get(focus);if(!m)return;const tag=by('#wbSaved');tag.textContent='保存中';
        await save({...m,title:by('#wbNoteTitle').value,text:by('#wbNoteText').value,at:Date.now()});tag.textContent='本机已保存'};
      by('#wbNoteText').oninput=by('#wbNoteTitle').oninput=()=>changed().catch(()=>say('未保存，请先复制正文。'))
    }
 }
 function actions(){
   const d=current();
   dialog('笔记选项',`<div class="wbFlex">${B('out','Word','word','docx')}${B('out','PDF','file','pdf')}${B('out','Markdown','download','md')}${B('sync','同步到 Obsidian','link')}${B('sync','另选同步目录','folder','folder')}</div>
    <p class="wbSub">保留原始文字。Word 和 PDF 在本机生成，Obsidian 只同步你选择的这一篇。</p><hr>
    <div class="wbFlex">${B('toWord','插入已选 Word 文档','word')}${B('undelete','查看旧版','time')}${B('deleteNote','删除笔记','trash','','wbRed')}</div>
    <p class="wbLabel">已关联的教材页</p>${d.refs.map((r,i)=>`<div class="wbProvider"><div>${esc(bname(r.book))} · ${r.page} 页</div>${B('unlink','解除','x',String(i))}</div>`).join('')||'<p class="wbSub">没有关联。</p>'}`)
 }
 const safeFile=n=>(n.title||'我的笔记').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,85);
 function blocks(doc){
   const div=document.createElement('div');div.innerHTML=rich(doc.text);
   const walk=(el,opts={},out=[])=>{
    if(el.nodeType===3){out.push({...opts,text:el.textContent});return out}
    if(el.classList?.contains('katex')){
     out.push({math:el.querySelector('math')?.outerHTML||'',text:el.querySelector('annotation')?.textContent||el.textContent});return out
    }
    if(el.nodeName==='BR'){out.push({text:'\n'});return out}
    const style={...opts};if(el.nodeName==='STRONG')style.bold=true;if(el.nodeName==='EM')style.italic=true;if(el.nodeName==='CODE')style.code=true;
    for(const c of el.childNodes)walk(c,style,out);return out
   };
   const parts=[];
   for(const el of div.children){
      if(el.nodeName==='UL'||el.nodeName==='OL'){for(const li of el.children)parts.push({kind:el.nodeName,spans:walk(li)})}
      else if(el.nodeName==='TABLE'){for(const row of el.rows)parts.push({kind:'P',spans:[...row.cells].flatMap(cell=>[...walk(cell),{text:'   '}])})}
      else parts.push({kind:el.nodeName,spans:walk(el)})
   }
   return parts
 }
 async function output(k){
   const d=current();
   if(k==='md'){download(new Blob([d.text],{type:'text/markdown;charset=utf-8'}),safeFile(d)+'.md');closePopup();return}
   if(!ensure())return;
   const msg=by('#wbStatusMsg');msg.textContent='正在本机排版…';
   const res=await desk('export',{title:d.title,blocks:blocks(d),format:k});
   download(new Blob([Uint8Array.from(atob(res.file),s=>s.charCodeAt(0))],{type:k==='docx'?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'application/pdf'}),safeFile(d)+'.'+k);
   closePopup();say(res.fallback?'部分公式保留为原始 LaTeX。':'已导出到浏览器下载目录。')
 }
 async function sync(mode){
   if(!ensure())return;
   const d=current(),r=await desk('sync',{id:d.id,name:safeFile(d),text:d.text,choose:mode==='folder'});
   if(!r.cancelled){closePopup();say('已写入 '+r.name+(r.conflict?'，检测到外部修改，已另存副本。':''))}
 }
 Object.assign(handling,{
  requestNew:()=>{C.word=null;C.write={};tab('chat');by('#wbPrompt').focus()},
  requestEdit:()=>{C.word=null;C.write={note:focus};tab('chat');by('#wbPrompt').focus()},
  readNote:id=>{closePopup();focus=id;edit=false;tab('notes')},
  newNote:async()=>{const note=await make('',[anchor()]);focus=note.id;edit=true;draw();by('#wbNoteTitle').select()},
  captureNote:async id=>{const r=get(id),n=await make(r.a,[r.anchor,...r.refs],r.q.slice(0,50));focus=n.id;edit=false;tab('notes')},
  listNotes:v=>{listMode=v;focus='';draw()},notesBack:()=>{edit=false;focus='';draw()},toggleNote:()=>{edit=!edit;draw()},noteActions:actions,
  addHere:async()=>{const d=structuredClone(current());link(d,anchor());await save(d);draw()},
  unlink:async i=>{let d=structuredClone(current());d.refs.splice(+i,1);await save(d);draw();actions()},
  noteGo:async i=>{const doc=current(),a=doc.refs[+i];await go(a);focus=doc.id;edit=false;tab('notes')},
  deleteNote:async()=>{if(confirm('确认删除这一篇 AI 笔记及其本机版本记录？')){await save(current(),true);focus='';closePopup();draw()}},
  undelete:()=>{let d=current();dialog('修改前的版本',(d.older||[]).map((v,i)=>B('restoreNote',stamp(v.at)+'　'+v.text.slice(0,80),'time',i,'wbListItem')).join('')||'还没有 AI 修改前的版本。')},
  restoreNote:async i=>{const d=current(),v=d.older[i];if(!v)return;let doc=await make(v.text,d.refs,v.title+' · 恢复副本');focus=doc.id;edit=false;closePopup();draw()},
  out:output,sync
 });


 let docs=[],active='',docked=false;
 function activeDoc(){return docs.find(r=>r.id===active)}
 function pageLink(){
    const a=anchor(),b=lookup(a.book),u=new URL(location.href);
    u.hash='';u.search='';
    u.hash=new URLSearchParams({book:a.book,page:String(a.page),...(a.region?{region:a.region.join(',')}:{})}).toString();
    return {label:'《'+bname(a.book)+'》'+(a.chapter?' '+a.chapter:'')+' · PDF 第 '+a.page+' 页',link:u.href}
 }
 async function wordPanel(){
   const el=by('#wbBody'),seq=++loading;
   el.innerHTML=`<div class="wbScroller"><div class="wbWordHead">${ico('word')}<div><b>我的 Word 笔记</b><small>桌面 Word · 保留 MathType</small></div></div><div id="wbDocState"></div></div>`;
   if(!C.connected){by('#wbDocState').innerHTML=`<p class="wbSub">请从桌面上的「学习工作台」打开，再来这里关联本机文档。</p>${B('connection','连接工作台','settings')}`;return}
   try{
    const id=C.ctx.id,r=await desk('docs',{book:id});
    if(seq!==loading||!by('#wbDocState')||C.ctx?.id!==id)return;
    docs=r.docs;if(!activeDoc()?.linked)active=docs.find(x=>x.linked)?.id||'';
    const linked=docs.filter(x=>x.linked);
    by('#wbDocState').innerHTML=`<div class="wbFlex">${B('newDoc','新建 DOCX','plus','','wbSoft')}${B('pickDoc','关联已有文档','folder')}</div>
      <p class="wbLabel">本书关联 · ${linked.length}</p>${linked.map(d=>`<div class="wbDoc"><button data-wb="openDoc" data-k="${d.id}" title="${esc(d.name)}">${ico('word')}<span>${esc(d.name)}</span></button>${M('unlinkDoc','解除关联','x',d.id)}</div>`).join('')||'<p class="wbSub">可为本书关联多份笔记，也可以让多本书共用一份文档。</p>'}
      ${docs.some(x=>!x.linked)?B('linkOther','从其他书的文档中选择','link'):''}
      ${activeDoc()?.linked?`<hr><label for="wbTarget" class="wbLabel">当前操作的文档</label><select id="wbTarget">${linked.map(d=>`<option value="${d.id}" ${d.id===active?'selected':''}>${esc(d.name)}</option>`).join('')}</select>
      <div class="wbFlex wbDocOps">${B('openDoc','并排打开','word','','wbGreen')}${B('studyThree','Word 与 AI 同屏','ask')}${B('undock','恢复窗口','fit')}</div>
      <p class="wbLabel">插入到 Word 光标处</p>
      <div class="wbFlex">${B('insert','出处与回跳','link','source')}${B('insert','选区插图','box','image')}</div>
      <hr><p class="wbLabel">仅本次授权助手处理所选文字</p>
      <p class="wbSub">请先在 Word 中选中一段文字。点击下方按钮后才读取选区，确认提问后才提交。修改需预览后应用。</p>
      <div class="wbFlex">${B('wordSelection','只读讲解','book','read')}${B('wordSelection','帮我修改','edit','edit')}</div>`:''}
      <p class="wbSub">浏览教材和打开文档时，助手不读取个人笔记。</p>`;
    if(by('#wbTarget'))by('#wbTarget').onchange=e=>{active=e.target.value};
   }catch(e){if(by('#wbDocState'))by('#wbDocState').textContent=e.message}
 }
 async function openDoc(id,also=false){
   if(id)active=id;if(!activeDoc()?.linked)throw Error('请先关联一个 Word 文档。');
   const old=document.title,tag='Study-'+uuid().slice(0,12);document.title=tag+' · 图书馆';
   try{
     await new Promise(r=>setTimeout(r,130));
     const v=await desk('open',{id:active,tag,also,book:C.ctx.id});docked=v.docked;
     if(C.ctx){tab(also?'chat':'');if(!v.docked)say('已在桌面 Word 打开，可使用 Windows 分屏。')}
   }finally{document.title=old}
 }
 async function addDoc(mode,id=''){
    const b=C.ctx.id;
    const r=await desk(mode,{id,book:b,name:bname(b)});
    if(!r.id||C.ctx?.id!==b)return;
    active=r.id;closePopup();await wordPanel();await openDoc(active)
 }
 async function insert(what,text=''){
   if(!activeDoc()?.linked)throw Error('请先在 Word 标签选择文档。');
   const body={id:active,what,...pageLink(),book:C.ctx.id};
   if(what==='image'){
     if(!C.sel?.region)throw Error('请先框选教材里的图片。');
     const ref=anchor(),source=await W.capture(ref,C.ctx.doc,true);
     body.image=source.crop;
   }else if(what==='text')body.text=text;
   const r=await desk('insert',body);closePopup();say(r.hint||'已插入 Word，请在 Word 中保存。')
 }
 async function selection(mode){
   const book=C.ctx.id,who=C.provider;
   const res=await desk('selection',{id:active,mode,book});
   if(!C.ctx||book!==C.ctx.id||who!==C.provider)return;
   const d=dialog(mode==='read'?'本次只读选区':'本次修改选区',`<p class="wbSub">下面是即将附给 ${who==='codex'?'Codex':'DSH'} 的文字。关闭窗口不会发送。</p><pre class="wbCompare">${esc(res.text)}</pre>
    <p class="wbSub">只在下一次发送时附带这段选区。问答保存在本机，不会作为后续提问的自动上下文。</p>${B('acceptWord','带到提问框','check','','wbGreen')}`);
   pendingWord={id:active,book,mode,text:res.text,grant:res.grant};
   d.addEventListener('close',()=>{pendingWord=null})
 }
 function propose(unlock,item){
   if(!C.ctx||C.ctx.id!==unlock.book)return;
   const d=dialog('核对 Word 修改',`<p class="wbSub">只替换刚才授权的纯文本选区，若选区变化会取消修改。请在 Word 中自行保存。</p><p class="wbLabel">原文</p><pre class="wbCompare">${esc(unlock.text)}</pre><label class="wbLabel">修改稿</label><textarea id="wbReplace" rows="8"></textarea><div class="wbFlex">${B('applyWord','应用到刚才的选区','check','','wbGreen')}${B('dismiss','保留原文')}</div>`);
   by('#wbReplace').value=item.a;
   pendingWord=unlock;d.addEventListener('close',()=>{pendingWord=null})
 }
 Object.assign(handling,{
   newDoc:()=>addDoc('new'),pickDoc:()=>addDoc('pick'),openDoc:id=>openDoc(id),studyThree:()=>openDoc(active,true),
   undock:async()=>{const r=await desk('undock');docked=false;say('已恢复窗口布局。')},
   linkOther:()=>dialog('关联一份已有 Word 笔记',docs.filter(x=>!x.linked).map(x=>B('linkDoc',x.name,'word',x.id,'wbListItem')).join('')),
   linkDoc:id=>addDoc('link',id),
   unlinkDoc:async id=>{await desk('unlink',{book:C.ctx.id,id});active='';await wordPanel()},
   insert:what=>insert(what),wordSelection:selection,
   acceptWord:()=>{W.clearFollow();C.word=pendingWord;C.write=null;closePopup();tab('chat');by('#wbPrompt').focus()},
   applyWord:async()=>{if(!pendingWord)throw Error('选区授权已过期。');await desk('replace',{id:pendingWord.id,grant:pendingWord.grant,book:pendingWord.book,text:by('#wbReplace').value});closePopup();say('已替换该选区，请在 Word 中核对并保存。')},
   toWord:async()=>{if(!ensure())return;const linked=(await desk('docs',{book:C.ctx.id})).docs;docs=linked;
     if(!linked.some(d=>d.linked))throw Error('请先在 Word 标签关联本书文档。');
     dialog('将笔记正文插入 Word 光标处',linked.filter(d=>d.linked).map(d=>B('sendToDoc',d.name,'word',d.id,'wbListItem')).join('')+'<p class="wbSub">使用当前文档光标，公式保留原始输入。需要 Word 可编辑公式请选导出 Word。</p>')},
   sendToDoc:id=>{active=id;return insert('text',current().text)}
 });
 return {make,mount(){focus='';edit=false;active='';docs=[]},leave(){loading++;pendingWord=null;if((docked||active)&&C.connected){desk('undock').catch(()=>{});docked=false}},page(){if(C.tab==='notes'&&!focus&&listMode==='page')render('notes')},onTab(){},render,receive,propose}
};
