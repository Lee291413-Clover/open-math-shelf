'use strict';
// The desktop renderer uses SQLite, even on first run. Never substitute web storage
// for an unavailable disk, or a new WebView profile would look like a new library.
window.DeskData=(()=>{
 const desktop=!!window.__libraryDesktop;
 const prefs=['math-books-layout-v1','shelf-provider','shelf-author-scope','wb-width-toc','wb-width-pane'];
 let saved={},items=[],directory='',writing=0,canMove=false,loaded=false;
 let queue=Promise.resolve();
 function serial(task){
   writing++;
   const next=queue.then(task).finally(()=>{writing--});
   queue=next.catch(()=>{});
   return next
 }
 const run=(op,data={},timeout=45000)=>window.Study.rpc('store/'+op,data,timeout);
 const currentPrefs=()=>Object.fromEntries(prefs.map(k=>[k,localStorage.getItem(k)]).filter(([,v])=>v!==null));
 function restorePrefs(values){
   for(const key of prefs)if(Object.hasOwn(values,key))localStorage.setItem(key,values[key])
 }
 async function init(){
   const data=await run('load',{},90000);
   items=data.items;directory=data.directory;canMove=false;
   restorePrefs(data.settings);
   saved=currentPrefs();loaded=true;
   return data.catalog
 }
 function changed(key,value){
   if(value===saved[key]||!desktop||!loaded)return;
   saved[key]=value;
   serial(()=>run('settings',{[key]:value})).catch(()=>{delete saved[key];say('偏好未能写入本机。')})
 }
 async function upload(blob){
   let key=null;
   for(let offset=0,step=3*1024*1024;offset<blob.size;offset+=step){
     const encoded=await new Promise((ok,fail)=>{
       const reader=new FileReader();
       reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=()=>fail(reader.error);
       reader.readAsDataURL(blob.slice(offset,offset+step))
     });
     key=(await run('upload',{offset,key,size:blob.size,data:encoded})).key
   }
   return key
 }
 async function write(op,body){
   const blob=new Blob([JSON.stringify(body)]);
   return run(op,blob.size>12*1024*1024?{payloadFile:await upload(blob)}:body,120000)
 }
 async function save(catalog,expected,files,replace,extra={}){
   writing++;
   try{
     const uploaded=[];
     for(const [k,file] of files)uploaded.push([k,file?await upload(file):null]);
     await write('save',{catalog,expected,files:uploaded,replace,...extra});
     canMove=false
   }finally{writing--}
 }
 async function file(id){
   const chunks=[];let offset=0;
   for(;;){
     const part=await run('file',{id,offset});
     if(!part.size)return null;
     const data=decode64(part.data);
     if(!data.length||offset+data.length>part.size)throw Error('本机 PDF 未读取完整。');
     chunks.push(data);offset+=data.length;
     if(offset===part.size)return new Blob(chunks,{type:'application/pdf'})
   }
 }
 function record(item,del){
   return serial(()=>write('record',{item,delete:del}))
 }
 function info(){
   return `<div class="wbLocal"><strong>资料保存在本机</strong><p>清理浏览器不会删除阅读进度、问答、AI 笔记或新增 PDF。个人 Word 文档仍保留在你选择的位置。</p><div class="wbFolder">${esc(directory)}</div><div class="wbFlex">${Study.action('directory','打开数据目录','external')}${canMove?Study.action('moveLegacy','从旧版迁入','upload'):''}</div></div>`
 }
 async function move(){
   if(!canMove)throw Error('桌面版已有记录，请用备份功能导入。');
   if(!confirm('仅本次打开旧图书馆，将原浏览器中的书目、进度、问答、AI 笔记和新增 PDF 复制到本机。原资料保留，不读取 Word 文件。继续吗？'))return;
   const progress=byId('wbStatusMsg');
   let result=await run('move');
   while(result.state==='pending'){
     if(progress)progress.textContent='正在从旧图书馆迁入，请稍候…';
     await new Promise(resolve=>setTimeout(resolve,700));result=await run('move-state')
   }
   if(result.state==='done'){location.reload();return}
   if(result.state==='empty')throw Error('该浏览器未找到旧资料。请检查是否使用了原来的浏览器配置。');
   throw Error('未完成迁入，旧资料保持不变。')
 }
 const byId=id=>document.getElementById(id);
 async function sendLegacy(rows){
   const head=document.createElement('div');
   head.className='wbMoving';head.textContent='正在把旧版资料复制到学习工作台…';document.body.append(head);
   try{
     await run('ready');
     if(!storageOK||!db)throw Error('旧版资料暂时无法读取。');
     const ids=await req(db.transaction('pdfs').objectStore('pdfs').getAllKeys());
     if(!state.rev&&!ids.length&&!rows.length){
       await run('empty');head.textContent='本配置里没有找到旧版资料，可以关闭此窗口。';return
     }
     const files=[];
     for(const id of ids){
       const b=lookup(id);
       if(b?.file)files.push([id,await localPDF(id)])
     }
     await save(state,0,files,false,{items:rows,settings:currentPrefs()});
     head.textContent='迁入完成，旧版资料已保留。可关闭此窗口。'
   }catch(e){head.textContent='未能迁入。'+e.message;await run('cancel').catch(()=>{});return}
   setTimeout(()=>window.close(),1000)
 }
 return {desktop,init,save,file,record,changed,info,move,sendLegacy,folder:()=>run('directory'),
   takeItems:()=>{const a=items;items=[];return a},get writing(){return !!writing}}
})();
