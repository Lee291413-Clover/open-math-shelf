let pdfReady,pdfLib,pdfAssets,selectMode='',importList=[],batch=null,preview=null,opToken=0;
const fileInput=$('#importFiles');
const fsize=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
function decode64(s){if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);const t=atob(s),a=new Uint8Array(t.length);for(let i=0;i<t.length;i++)a[i]=t.charCodeAt(i);return a}
function getPack(){
 if(!pdfAssets)pdfAssets=fflate.unzipSync(decode64($('#pdfpack').textContent.trim()));
 return pdfAssets;
}
function blobURL(bytes,type='text/javascript'){return URL.createObjectURL(new Blob([bytes],{type}))}
async function startEngine(){
 const pack=getPack(),main=blobURL(pack['build/pdf.min.mjs']);
 try{pdfLib=await import(main)}finally{URL.revokeObjectURL(main)}
 pdfLib.GlobalWorkerOptions.workerSrc=blobURL(pack['build/pdf.worker.min.mjs']);
 // A file:// page in Chromium can run classic blob workers even where module workers are unavailable.
 // The bundled PDF.js worker self-initializes. Use its classic-script form for the local port.
 const standalone=fflate.strFromU8(pack['build/pdf.worker.min.mjs']).replace(/export\s*\{WorkerMessageHandler\};?\s*$/,'').replaceAll('import.meta.url','self.location.href');
 let worker,url;
 try{
  url=blobURL(standalone);
  worker=new Worker(url,{name:'数学图书馆'});
  const ready=await new Promise(resolve=>{
   const timeout=setTimeout(()=>resolve(false),4500);
   worker.onmessage=e=>{if(e.data?.action==='ready'){clearTimeout(timeout);resolve(true)}};
   worker.onerror=()=>{clearTimeout(timeout);resolve(false)};
  });
  worker.onmessage=worker.onerror=null;
  if(ready)pdfLib.GlobalWorkerOptions.workerPort=worker;
  else worker.terminate()
 }catch{worker?.terminate()}finally{if(url)URL.revokeObjectURL(url)}
 return pdfLib
}
class LibraryCMap{async fetch({name}){const data=pdfAssets['cmaps/'+name+'.bcmap'];if(!data)throw new Error('缺少字符映射');return {cMapData:data.slice(),isCompressed:true}}}
class LibraryFont{async fetch({filename}){const data=pdfAssets['standard_fonts/'+filename];if(!data)throw new Error('缺少标准字体');return data.slice()}}
class LibraryWasm{async fetch({filename}){const data=pdfAssets['wasm/'+filename];if(!data)throw new Error('缺少解码库');return data.slice()}}
async function openDocument(file){
 const lib=await (pdfReady??=startEngine().catch(e=>{pdfReady=null;throw e}));
 const bytes=new Uint8Array(await file.arrayBuffer());
 const task=lib.getDocument({data:bytes,useWorkerFetch:false,isEvalSupported:false,enableXfa:false,useSystemFonts:true,CMapReaderFactory:LibraryCMap,StandardFontDataFactory:LibraryFont,WasmFactory:LibraryWasm});
 task.onPassword=async (update,reason)=>{
  const pass=await confirmBox('打开受保护的 PDF',reason===2?'密码不正确，请重新输入。':'请输入文件的打开密码。书架不会保存密码。','打开',false,{type:'password',hint:'PDF 密码',max:256});
  if(pass==null)update(new Error('已取消输入密码。'));else update(pass)
 };
 try{const doc=await task.promise;return {task,doc}}catch(e){await task.destroy().catch(()=>{});throw e}
}
async function prepareImage(file){
 if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw new Error('请选择 JPG、PNG 或 WebP 图片。');
 const img=await createImageBitmap(file);const scale=Math.min(1,750/img.width,1050/img.height);
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(img.width*scale);canvas.height=Math.ceil(img.height*scale);
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close();
 return canvas.toDataURL('image/jpeg',.91)
}
async function pageImage(doc,n){
 const page=await doc.getPage(n),unit=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(760/unit.width,1080/unit.height)});
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 await page.render({canvas,viewport}).promise;
 const data=canvas.toDataURL('image/jpeg',.9);page.cleanup();return data;
}
function cleanFilename(f){return f.name.replace(/\.pdf$/i,'').replace(/[_]+/g,' ').trim().slice(0,175)}
function suggest(f){
 let name=compatible(cleanFilename(f));
 const scored=state.books.map(b=>{
  let score=0;
  if(b.isbn&&name.includes(compatible(b.isbn)))score+=500;
  let a=b.author.split(/(?:&|,|、|和)/).map(v=>v.trim().split(/\s/).at(-1)).filter(Boolean);
  if(b.id==='kodaira')a.push('Kodaira');
  for(let word of a)if(compatible(word).length>=3&&name.includes(compatible(word)))score+=25;
  for(const title of [b.title,b.zh])if(title&&compatible(title).length>1&&name.includes(compatible(title)))score+=18;
  for(const title of [b.subtitle,b.subzh])if(title&&compatible(title).length>2&&name.includes(compatible(title)))score+=15;
  if(b.id==='reed-simon'&&/modernmathematicalphysics|数物方法|数学物理方法/.test(name))score+=50;
  if(b.id==='duo'&&name.includes('duoandi'))score+=25;
  if(b.id==='stein-real'&&name.includes('measuretheory')&&name.includes('hilbert'))score+=35;
  if(b.id==='stein-functional'&&name.includes('functionalanalysis'))score+=3;
  return {id:b.id,score}
 }).sort((a,b)=>b.score-a.score);
 return scored[0]?.score>=18&&scored[0].score>(scored[1]?.score||0)+5?scored[0].id:'';
}
function choosePDF(mode){selectMode=mode;fileInput.value='';fileInput.multiple=mode==='general';fileInput.click()}
function isPDF(f){return f.type==='application/pdf'||/\.pdf$/i.test(f.name)}
function importHome(){
 view='import';editing=null;currentId=null;batch=null;
 present(bar('导入 PDF')+`<div class="content"><button class="container-drop" data-do="pick-files">${icon('upload')}<b>选择 PDF 或将文件拖到这里</b><span class="helper">支持多选，文件只保存在本机浏览器中</span></button>
 <p class="helper" style="margin-top:15px">已有书目可以直接关联 PDF。也可以把文件拖到书架上对应的封面，跳过匹配这一步。</p></div>`,'narrow')
}
function importMap(files){
 const list=Array.from(files).filter(isPDF);if(!list.length)return say('请先选择 PDF 文件。');
 importList=list.map(f=>({file:f,target:suggest(f)}));view='mapping';editing=null;currentId=null;batch=null;drawMap();
}
function drawMap(){
 view='mapping';
 present(bar('匹配书目')+`<div class="content"><p class="helper" style="margin-bottom:14px">共 ${importList.length} 份 PDF。请核对文件名和对应的书，每份文件都可以单独选封面。</p>
 <div class="queue">${importList.map(({file,target},i)=>`<div class="qrow">
 <div class="split"><strong>${esc(file.name)}</strong>${ib('drop-map','从本次导入移除','x',`data-id="${i}"`)}</div>
 <select class="field map" data-index="${i}" aria-label="为 ${esc(file.name)} 选择书目">
 <option value="">选择已有书目或新建</option><option value="new" ${target==='new'?'selected':''}>＋ 添加为一本新书</option>
 ${state.books.map(b=>`<option value="${b.id}" ${b.id===target?'selected':''}>${esc([b.short||b.author,b.zh,b.title].filter(Boolean).join(' · '))}${b.file?'（已关联）':''}</option>`).join('')}</select></div>`).join('')}</div>
 <p class="helper">只根据文件名给出匹配建议，确认后才会写入书架。</p></div>
 <div class="foot">${btn('import','重新选择','','text first')}${btn('start-batch','下一步','right','solid')}</div>`);
 $$('.map').forEach(el=>el.onchange=()=>importList[Number(el.dataset.index)].target=el.value)
}
function beginBatch(){
 const ids=importList.map(x=>x.target).filter(k=>k!=='new');
 if(ids.some(id=>!id))return say('请给每份 PDF 选择书目。');
 if(new Set(ids).size!==ids.length)return say('同一次导入中，每本书只能关联一份 PDF。');
 batch={list:[...importList],at:-1,success:0};return nextBatch(false)
}
async function nextBatch(saved){
 if(!batch)return endModal();
 if(saved)batch.success++;
 batch.at++;
 if(batch.at>=batch.list.length){
  let n=batch.success,len=batch.list.length;batch=null;importList=[];endModal();
  if(n){navigate('all');say('已导入 '+n+' 份 PDF'+(n<len?'，跳过 '+(len-n)+' 份。':''))}else say('已取消导入。');
  return;
 }
 const {target,file}=batch.list[batch.at];currentId=target==='new'?null:target;
 const b=currentId?structuredClone(lookup(currentId)):blank();
 if(!currentId){const t=cleanFilename(file);if(/[\u4e00-\u9fff]/.test(t))b.zh=t;else b.title=t}
 editing={book:b,file:undefined,returnTo:'batch',hasPending:!!b.pending,advanced:false,dirty:false};
 return previewPDF(file,'batch')
}
function pdfBusy(title,fileName=''){
 view='busy';present(`<div class="busy"><div class="spin"></div><strong id="modalTitle">${esc(title)}</strong><span class="helper">${esc(fileName)}</span></div>`,'narrow')
}
async function previewPDF(file,origin){
 if(!file||!isPDF(file))return say('请选择一个 PDF 文件。');
 let b=origin==='direct'?structuredClone(lookup(currentId)):editing.book;
 if(!b)return;
 let token=++opToken;pdfBusy('正在读取 PDF',file.name);
 try{
  const {task,doc}=await openDocument(file);
  if(token!==opToken){await task.destroy();return}
  preview={doc,task,b,origin,file,n:1,seq:0,url:null};
  view='preview';const hasArt=!!b.custom&&b.coverSource!=='pdf';
  const prefix=origin==='batch'&&batch?.list.length>1?'（'+(batch.at+1)+'/'+batch.list.length+'）':'';
  present(bar('选择封面'+prefix,'cancel-preview')+`<div class="content">
  <p><b>${esc(b.zh||b.title)}</b>　${esc(b.short||b.author)}</p><p class="helper">${esc(file.name)} · ${doc.numPages} 页 · ${fsize(file.size)}</p>
  <div class="pickcover">
   <label class="choice"><span class="sample">${jacket(b)}</span><span><input type="radio" name="cover" value="keep" ${hasArt?'checked':''}>保留当前封面</span></label>
   <label class="choice"><span id="pageSample" class="sample"></span><span><input type="radio" name="cover" value="pdf" ${hasArt?'':'checked'}>用 PDF 这一页</span></label>
  </div>
  <div class="picker-nav">${ib('prev-cover','上一页','left')}<input id="coverPage" aria-label="封面页码" type="number" value="1" min="1" max="${doc.numPages}" class="field"><span class="helper">/ ${doc.numPages}</span>${ib('next-cover','下一页','right')}</div>
  ${b.file?'<p class="note">关联新文件将替换书架里已有的 PDF 副本，保留阅读笔记。</p>':''}
  </div><div class="foot">${btn('cancel-preview',origin==='batch'?'跳过':'取消','','text')}${btn('apply-pdf',origin==='batch'&&!currentId?'填写书目':origin==='edit'?'使用这份 PDF':b.file?'替换 PDF':'确认关联','check','solid')}</div>`,'narrow');
  $('#coverPage').onchange=()=>paintSample(+$('#coverPage').value,true);
  $('#coverPage').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#coverPage').blur()}};
  await paintSample(1);
 }catch(e){
  if(token!==opToken)return;
  await disposePreview();failImport(origin,e,file.name)
 }
}
function failImport(origin,err,name){
 console.warn(err);
 view='failed';const cancel=origin==='batch'?'跳过此文件':'返回';
 present(bar('无法打开文件','fail-back')+`<div class="content"><p class="helper">${esc(name)}</p><p class="note">${esc(/password|密码/i.test(String(err))?'密码输入已取消或未能打开文档。':'没有读到可用的 PDF 页面。请检查文件是否完整，原来的书目和 PDF 仍然保留。')}</p></div><div class="foot">${btn('fail-back',cancel,'back','solid')}</div>`,'narrow');
 modal.dataset.origin=origin
}
async function paintSample(n,select=false){
 const ctx=preview;if(!ctx)return;
 const seq=++ctx.seq;
 ctx.n=clamp(Math.trunc(n)||1,1,ctx.doc.numPages);ctx.url=null;
 $('#coverPage').value=ctx.n;$('#pageSample').innerHTML='<span class="spin"></span>';
 if(select)$('input[value=pdf]').checked=true;
 $('[data-do="prev-cover"]').disabled=ctx.n===1;$('[data-do="next-cover"]').disabled=ctx.n===ctx.doc.numPages;
 $('[data-do="apply-pdf"]').disabled=true;
 try{
  const src=await pageImage(ctx.doc,ctx.n);if(ctx!==preview||seq!==ctx.seq)return;
  ctx.url=src;$('#pageSample').innerHTML=`<img src="${src}" alt="PDF 第 ${ctx.n} 页">`;
 }catch{
  if(ctx!==preview||seq!==ctx.seq)return;
  $('#pageSample').innerHTML='<span class="helper">本页预览失败<br>可以选择其他页</span>';$('input[value=keep]').checked=true
 }finally{if(ctx===preview&&seq===ctx.seq)$('[data-do="apply-pdf"]').disabled=false}
}
async function disposePreview(){
 opToken++;const ctx=preview;preview=null;
 if(ctx)await ctx.task.destroy().catch(()=>{});
}
async function goBackFromPreview(origin){if(origin==='batch')return nextBatch(false);if(origin==='edit')return showEdit();detail(currentId)}
async function cancelPreview(){const origin=preview?.origin;await disposePreview();return goBackFromPreview(origin)}
async function usePDF(){
 const ctx=preview;if(!ctx||locked)return;
 const chosen=$('input[name=cover]:checked',modal)?.value==='pdf';
 if(chosen&&!ctx.url)return say('请先选择一张可用的封面。');
 const {b,doc,file,origin}=ctx;
 const update={file:{name:file.name,size:file.size},total:doc.numPages,page:Math.min(b.page||0,doc.numPages)};
 if(chosen){update.custom=ctx.url;update.coverSource='pdf'}

 if(b.status==='done')update.page=doc.numPages;
 if(origin==='edit'||(origin==='batch'&&!currentId)){
  Object.assign(b,update);
  editing.file=file;editing.dirty=true;await disposePreview();showEdit();return
 }
 locked=true;
 try{
  await change(s=>{Object.assign(lookup(b.id,s),update)},[[b.id,file]]);
  await disposePreview();
  if(origin==='batch')return await nextBatch(true);
  detail(b.id);say('已关联 PDF，共 '+update.total+' 页。');
 }finally{locked=false}
}
async function detachPDF(){
 if(!await confirmBox('取消关联 PDF？','保存修改后会移除书架中的文件副本，原文件、封面、笔记和进度仍会保留。','取消关联',true))return;
 readEdit();delete editing.book.file;editing.file=null;editing.dirty=true;showEdit()
}
