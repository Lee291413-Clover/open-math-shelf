let reading=null,resizeTimer;
async function nativeRead(id){
 const b=lookup(id);if(!b?.file)return;
 if(window.DeskData?.desktop){
  if(!stockFor(b)||b.file.restored)await Study.rpc('open-pdf',{id});
  else window.open(volumeURL(b),'_blank','noopener');
  await bookPatch(id,{opened:Date.now(),status:b.status==='want'?'reading':b.status});return
 }
 const win=window.open('about:blank','_blank');if(!win)return say('请允许在新标签页打开 PDF，或使用内置阅读器。');
 win.opener=null;
 try{
  const file=await pdfFor(id),url=URL.createObjectURL(file.slice(0,file.size,'application/pdf'));
  win.location.href=url+'#page='+Math.max(1,b.page);
  setTimeout(()=>URL.revokeObjectURL(url),180000);
  await bookPatch(id,{opened:Date.now(),status:b.status==='want'?'reading':b.status})
 }catch(e){win.close();throw e}
}
async function startReading(id){
 const b=lookup(id);if(!b?.file)return;
 const token=++opToken;pdfBusy('正在打开教材',b.file.name);
 try{
  const file=await pdfFor(id);
  const {doc,task}=await openDocument(file);if(token!==opToken){await task.destroy();return}
  const n=clamp(b.page||1,1,doc.numPages);
  const ctx=reading={doc,task,id,n,mode:'page',scale:1,seq:0,opened:Date.now(),target:n};
  endModal();
  reader.innerHTML=`<div class="readerbar"><div class="row readername">
   ${ib('exit-reader','返回书架','back')}${ib('toc','显示目录','list','id="tocBtn" hidden')}
   <div><b>${esc(b.zh||b.title)}</b>${b.zh&&b.title?`<span>${esc(b.title)}</span>`:''}</div>
  </div>
  <div class="row pagecount">${ib('prev','上一页（←）','left')}<input type="number" min="1" max="${doc.numPages}" value="${n}" class="field" id="pageNum" aria-label="PDF 页码"><span class="helper">/　${doc.numPages}</span>${ib('next','下一页（→）','right')}</div>
  <div class="row rright">
   ${ib('out','缩小','minus')}<span id="zoomNum">整页</span>${ib('in','放大','plus')}${ib('fit','切换整页或适合宽度','zoom')}
   <span class="divider"></span>${ib('read-native','打开 PDF 原文件','external')}${ib('exit-reader','关闭阅读器','x')}
  </div></div>
  <div class="readspace"><div id="outline" hidden></div><div id="pageArea" tabindex="0" aria-label="PDF 页面"><div id="sheet"></div></div></div>
  <div class="readerfoot"><span id="readStatus">正在打开</span><span class="progress"><span id="readProgress"></span></span><button class="inline" data-do="finish">${icon('check')}${b.status==='done'?'已读完':'标为已读'}</button></div>`;
  reader.showModal();$('#pageArea').focus();window.Study?.mount(ctx);
  $('#pageNum').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();$('#pageArea').focus()}};
  $('#pageNum').onchange=e=>showPage(Number(e.target.value));
  doc.getOutline().then(items=>{
   if(reading!==ctx||!items?.length)return;
   ctx.outline=[];ctx.wbReady=window.Study?.outline(ctx,items);let count=0;
   function outlineTree(list,depth=0){
    if(depth>14||count>2500)return '';
    return `<ol>${list.slice(0,2000).map(t=>{if(++count>2500)return '';const pos=ctx.outline.push(t.dest)-1;return `<li><button data-do="jump" data-id="${pos}" ${t.dest?'':'disabled'}>${esc(t.title)}</button>${t.items?.length?outlineTree(t.items,depth+1):''}</li>`}).join('')}</ol>`
   }
   $('#tocBtn').hidden=false;$('#outline').innerHTML='<h3>目录</h3>'+outlineTree(items)
  }).catch(()=>{});
  await showPage(n)
 }catch(e){
  if(token!==opToken)return;
  if(reader.open)await closeReader();
  if(stockFor(b)){
   detail(id);
   say('无法载入离线阅读数据。可点“原文件”阅读，或恢复备份。',6500);
   return
  }
  failImport('direct',e,b.file.name)
 }
}
async function showPage(number,options={}){
 const ctx=reading;if(!ctx)return;
 const n=ctx.target=clamp(Math.trunc(number)||1,1,ctx.doc.numPages);
 const seq=++ctx.seq;
 ctx.render?.cancel();ctx.text?.cancel();ctx.render=ctx.text=null;
 const valid=()=>reading===ctx&&seq===ctx.seq;
 $('#pageNum').value=n;
 $('[data-do=prev]',reader).disabled=n===1;$('[data-do=next]',reader).disabled=n===ctx.doc.numPages;
 const area=$('#pageArea'),sheet=$('#sheet');
 const scrollRatio=area.scrollTop/Math.max(1,area.scrollHeight-area.clientHeight);
 try{
  const page=await ctx.doc.getPage(n);if(!valid())return;
  const unit=page.getViewport({scale:1}),space=innerWidth<660?18:42;
  let fit=Math.max(0.08,(area.clientWidth-space)/unit.width);
  const scale=ctx.scale=ctx.mode==='page'?Math.min(fit,(area.clientHeight-space)/unit.height):ctx.mode==='width'?fit:ctx.scale;
  const viewport=page.getViewport({scale});
  const multiplier=Math.min(Math.max(1.45,devicePixelRatio),Math.sqrt(15000000/(viewport.width*viewport.height)),8100/Math.max(viewport.width,viewport.height));
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width*multiplier);canvas.height=Math.ceil(viewport.height*multiplier);
  const layer=document.createElement('div');layer.className='textLayer';layer.style.setProperty('--total-scale-factor',scale*unit.userUnit);
  sheet.style.width=viewport.width+'px';sheet.style.height=viewport.height+'px';sheet.innerHTML='<span class="spin"></span>';
  $('#zoomNum').textContent=ctx.mode==='page'?'整页':ctx.mode==='width'?'适宽':Math.round(scale*100)+'%';
  if(!options.maintain){area.scrollTop=options.fromEnd?area.scrollHeight:0;area.scrollLeft=0}
  const draw=ctx.render=page.render({canvas,viewport,transform:[multiplier,0,0,multiplier,0,0]});
  await draw.promise;if(!valid())return;
  ctx.render=null;const oldN=ctx.n;ctx.n=n;
  sheet.replaceChildren(canvas,layer);window.Study?.page(ctx,n,page);
  if(options.maintain)area.scrollTop=scrollRatio*Math.max(0,area.scrollHeight-area.clientHeight);
  try{
   ctx.text=new pdfLib.TextLayer({textContentSource:page.streamTextContent(),container:layer,viewport});
   ctx.text.render().catch(()=>{});
  }catch{}
  if(oldN!==n)ctx.doc.getPage(oldN).then(p=>p.cleanup()).catch(()=>{});
  $('#readProgress').style.width=(n*100/ctx.doc.numPages)+'%';
  if(!ctx.lastSaved||ctx.lastSaved!==n){
   $('#readStatus').textContent=`第 ${n} 页 · 正在保存`;
   try{
    await bookPatch(ctx.id,{page:n,total:ctx.doc.numPages,opened:Date.now(),status:lookup(ctx.id).status==='done'?'done':'reading'});
    if(valid()){ctx.lastSaved=n;$('#readStatus').textContent=`第 ${n} 页 · 已自动保存`}
   }catch(e){if(valid())$('#readStatus').textContent='记录保存失败';warn(e)}
  }
 }catch(e){
  if(!valid()||e.name==='RenderingCancelledException')return;
  console.error(e);sheet.innerHTML='<div class="busy">本页未能显示，请尝试打开 PDF 原文件。</div>';$('#readStatus').textContent='本页未记录'
 }
}
function zoom(mode){
 if(!reading)return;
 if(mode==='fit')reading.mode=reading.mode==='page'?'width':'page';
 else{reading.mode='custom';reading.scale=clamp(reading.scale*(mode==='in'?1.18:1/1.18),.2,5)}
 return showPage(reading.target,{maintain:true})
}
async function jumpOutline(k){
 const ctx=reading;if(!ctx)return;let dest=ctx.outline[k];if(typeof dest==='string')dest=await ctx.doc.getDestination(dest);
 if(!dest)return say('没有找到该章节的页面。');
 const page=Number.isInteger(dest[0])?dest[0]:await ctx.doc.getPageIndex(dest[0]);
 if(ctx!==reading)return;
 if(innerWidth<740){$('#outline').hidden=true;$('#tocBtn').classList.remove('on')}
 return showPage(page+1)
}
function readerKey(e){
 if(!reading||ask.open||e.target.closest('.wbPane,.wbPopup,[contenteditable]')||e.target.matches('input,textarea,select')||e.ctrlKey||e.altKey||e.metaKey)return;
 const area=$('#pageArea');
 let step=0;
 if(e.key==='ArrowRight'||e.key==='PageDown')step=1;
 else if(e.key==='ArrowLeft'||e.key==='PageUp')step=-1;
 else if(e.key==='Home')step=1-reading.target;
 else if(e.key==='End')step=reading.doc.numPages-reading.target;
 else if(e.code==='Space'&&!e.target.closest('button')){
  if(e.shiftKey?area.scrollTop>1:area.scrollTop+area.clientHeight<area.scrollHeight-2)return;
  step=e.shiftKey?-1:1;
 }
 if(step){e.preventDefault();showPage(reading.target+step,{fromEnd:step<0})}
}
async function closeReader(){
 const ctx=reading;if(!ctx)return;reading=null;ctx.seq++;
 ctx.render?.cancel();ctx.text?.cancel();
 window.Study?.leave(ctx);reader.close();reader.innerHTML='';
 await ctx.task.destroy().catch(()=>{});
 await tail;
}
async function finishBook(){
 const ctx=reading;if(!ctx)return;
 if(lookup(ctx.id).status==='done')return say('这本书已标为已读。');
 await bookPatch(ctx.id,{status:'done',page:ctx.doc.numPages,opened:Date.now()});await closeReader();say('已标为已读。')
}
