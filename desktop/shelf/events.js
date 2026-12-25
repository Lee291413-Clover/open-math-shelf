async function attemptClose(){
 if(locked||ask.open)return;
 if(view==='detail'){
  if(touched()&&!await storeRecord())return;
  endModal()
 }else if(view==='zoom')detail(currentId);
 else if(view==='edit')await cancelEdit();
 else if(view==='preview')await cancelPreview();
 else if(view==='failed')await goBackFromPreview(modal.dataset.origin);
 else if(view==='busy'){say('正在处理文件，请稍候。');return}
 else{importList=[];batch=null;endModal()}
}
async function star(id,current=false){
 const b=lookup(id);if(!b)return;const had=b.favorite;
 await bookPatch(id,{favorite:!had});
 if(current&&view==='detail'){let btn=$('[data-do=like]');btn.setAttribute('aria-pressed',String(!had));btn.classList.toggle('liked',!had);btn.setAttribute('aria-label',btn.title=had?'收藏':'取消收藏')}
 say(had?'已取消收藏':'已加入我的收藏',1500);
}
async function picked(files,mode){
 if(!files?.length)return;
 if(mode==='general')return importMap(files);
 return previewPDF(files[0],mode)
}
const actions={
 'open-nav':openNav,'close-nav':closeNav,
 'save-original':()=>detailGo(async()=>{const id=currentId,b=lookup(id);if(b?.file)saveFile(await pdfFor(id),b.file.name)}),
 nav:id=>navigate(id),all:()=>navigate('all'),filter:id=>{statusTab=id;render()},unfilter:()=>{statusTab='all';render()},
 sort:sortMenu,order:id=>{orderBy=id;hideMenu();preferences();render()},
 grid:()=>{layout='grid';preferences();render()},list:()=>{layout='list';preferences();render()},
 clear:()=>{filterText='';$('#search').value='';statusTab='all';render();$('#search').focus()},
 book:id=>detail(id),open:id=>{currentId=id;return openStock(id)},star:id=>star(id),like:()=>star(currentId,true),
 new:()=>editor(),edit:()=>detailGo(()=>editor(currentId)),enlarge:()=>detailGo(enlarge),'return-detail':()=>detail(currentId),
 'cancel-edit':cancelEdit,delete:deleteBook,status:id=>setStatus(id),
 'save-record':()=>detailGo(()=>{endModal();say('阅读记录已保存')}),
 'pick-image':()=>$('#imageUpload').click(),'default-cover':()=>{readEdit();editing.book.custom='';editing.dirty=true;showEdit()},
 'add-cat':()=>categoryAdd('edit'),'new-cat':()=>categoryAdd('nav'),'manage-cat':()=>categoryAdd('manage'),
 'rename-cat':id=>categoryChange(id),'remove-cat':id=>categoryChange(id,true),
 import:importHome,'pick-files':()=>choosePDF('general'),attach:()=>detailGo(()=>choosePDF('direct')),'choose-edit':()=>{readEdit();choosePDF('edit')},detach:detachPDF,
 'drop-map':id=>{importList.splice(Number(id),1);if(!importList.length)return importHome();drawMap()},
 'start-batch':beginBatch,'prev-cover':()=>paintSample(preview.n-1,true),'next-cover':()=>paintSample(preview.n+1,true),
 'apply-pdf':usePDF,'cancel-preview':cancelPreview,'fail-back':()=>goBackFromPreview(modal.dataset.origin),
 'exit-reader':closeReader,read:()=>detailGo(()=>startReading(currentId)),native:()=>detailGo(()=>nativeRead(currentId)),
 'read-native':()=>onPhysicalOpen(lookup(reading.id)),prev:()=>showPage(reading.target-1),next:()=>showPage(reading.target+1),
 in:()=>zoom('in'),out:()=>zoom('out'),fit:()=>zoom('fit'),finish:finishBook,
 toc:()=>{const el=$('#outline');el.hidden=!el.hidden;$('#tocBtn').classList.toggle('on',!el.hidden);return showPage(reading.target,{maintain:true})},jump:jumpOutline,
 manage:()=>manage(),export:()=>exportLibrary(true),catalog:()=>exportLibrary(false),restore:()=>{$('#restoreFile').value='';$('#restoreFile').click()},
 licenses:()=>licenses(),close:attemptClose,
};
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-do]');
 if(!e.target.closest('#popup,#order'))hideMenu();
 if(!el||el.disabled||locked)return;
 const fn=actions[el.dataset.do];if(typeof fn!=='function')return;
 try{await fn(el.dataset.id,el)}catch(err){warn(err)}
});
let pressedOutside=false;
modal.addEventListener('pointerdown',e=>{pressedOutside=e.target===modal&&outside(e,modal)});
function outside(e,el){const r=el.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom}
modal.addEventListener('click',e=>{if(e.target===modal&&pressedOutside&&outside(e,modal))attemptClose().catch(warn);pressedOutside=false});
modal.addEventListener('cancel',e=>{e.preventDefault();attemptClose().catch(warn)});
reader.addEventListener('cancel',e=>{e.preventDefault();if(window.Study?.escape())return;closeReader().catch(warn)});
document.addEventListener('keydown',e=>{
 if(ask.open)return;
 if(reader.open)return readerKey(e);
 if(modal.open)return;
 if(e.key==='Escape'){if(popup.matches(':popover-open'))hideMenu();else if(document.body.classList.contains('nav-open'))closeNav();else if(filterText)actions.clear();else $('#search').blur()}
 if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.matches('input,textarea,select')){
  e.preventDefault();closeNav();$('#search').focus();$('#search').select()
 }
});
fileInput.onchange=()=>picked([...fileInput.files],selectMode).catch(warn);
$('#restoreFile').onchange=e=>{const f=e.target.files?.[0];if(f)restoreLibrary(f).catch(warn)};
let dragCount=0;
function resetDrag(){dragCount=0;$('#drag-hint').hidden=true;$$('.book.drop,.dragging').forEach(x=>x.classList.remove('drop','dragging'))}
function filesDrag(e){return e.dataTransfer?.types?.includes('Files')}
document.addEventListener('dragenter',e=>{if(filesDrag(e)){e.preventDefault();dragCount++}});
document.addEventListener('dragover',e=>{
 if(!filesDrag(e))return;
 e.preventDefault();
 if(ask.open||reader.open||locked)return;
 const tile=e.target.closest('.book'),hint=$('#drag-hint');
 $$('.book.drop').forEach(el=>{if(el!==tile)el.classList.remove('drop')});
 if(tile&&!modal.open)tile.classList.add('drop');
 if(!modal.open){hint.hidden=false;const b=tile&&lookup(tile.dataset.id);const image=e.dataTransfer.items?.[0]?.type.startsWith('image/');hint.innerHTML=icon('upload')+esc(b?(image?'更换封面 · ':'关联到')+'《'+(b.zh||b.title)+'》':image?'请拖到对应书目的封面上':'松开以导入 PDF')}
 else $('.container-drop')?.classList.add('dragging');
});
document.addEventListener('dragleave',()=>{if(--dragCount<=0)resetDrag()});
document.addEventListener('dragend',resetDrag);
document.addEventListener('drop',async e=>{
 const files=Array.from(e.dataTransfer?.files||[]);
 e.preventDefault();resetDrag();
 if(!files.length||locked||reader.open||ask.open)return;
 const tile=e.target.closest('.book');
 try{
  if(files.length===1&&/^image\/(jpeg|png|webp)$/.test(files[0].type)){
   if(!modal.open&&tile)editor(tile.dataset.id);
   else if(modal.open&&view==='detail'){if(!await storeRecord())return;editor(currentId)}
   if(!modal.open||view!=='edit')return say('请将封面图片拖到对应图书上。');
   return await chooseCoverImage(files[0])
  }
  if(modal.open&&view!=='import'){
   if(view==='detail'&&files.length===1&&await storeRecord())return await previewPDF(files[0],'direct');
   if(view==='edit'&&files.length===1){readEdit();return await previewPDF(files[0],'edit')}
   return say('请先完成当前操作。')
  }
  if(files.length===1&&tile){currentId=tile.dataset.id;return await previewPDF(files[0],'direct')}
  importMap(files)
 }catch(err){warn(err)}
});
window.addEventListener('resize',()=>{
 hideMenu();if(innerWidth>950)closeNav();
 if(!reading)return;clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(reading)showPage(reading.target,{maintain:true})},140)
});
window.addEventListener('beforeunload',e=>{if(locked||(view==='edit'&&editing?.dirty)||touched()){e.preventDefault();e.returnValue=''}});
boot().catch(warn);
