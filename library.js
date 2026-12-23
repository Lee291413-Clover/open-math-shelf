const stock=JSON.parse($('#holdings').textContent);
function stockFor(book){
 const k=book?.file?.asset;
 return k&&Object.hasOwn(stock,k)&&k===book.id&&book.file.size===stock[k].size?stock[k]:null
}
function volumeURL(book){
 const item=stockFor(book);if(!item)return '';
 return item.path.split('/').map(encodeURIComponent).join('/')+'#page='+Math.max(1,book.page||0)
}
let pendingAsset;
async function sameVolume(file,item){
 if(!file||file.size!==item.size)return false;
 if(!crypto.subtle)return false;
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
 return Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')===item.sha256
}
function receiveVolume(k,bytes,index=0){
 const p=pendingAsset;
 if(!p||k!==p.key)return;
 try{
  if(index!==p.chunks.length)throw new Error('阅读数据的顺序不正确。');
  p.chunks.push(decode64(bytes))
 }catch(e){p.reject(e)}
}
function stockBlob(k){
 if(pendingAsset?.key===k)return pendingAsset.promise;
 if(pendingAsset)return pendingAsset.promise.catch(()=>{}).then(()=>stockBlob(k));
 const {resolve,reject,promise}=Promise.withResolvers();
 const p=pendingAsset={key:k,resolve,reject,promise,chunks:[]};
 const count=stock[k].parts||1;
 const loadPart=index=>{
  const el=p.el=document.createElement('script');
  el.src='阅读数据/'+k+(count>1?'.'+(index+1):'')+'.js';el.async=true;
  el.onerror=()=>reject(new Error('未找到阅读数据，请用书目中的“原文件”打开馆藏 PDF。'));
  el.onload=()=>{
   el.remove();if(pendingAsset!==p)return;
   if(p.chunks.length!==index+1)return reject(new Error('阅读数据不完整，请恢复备份。'));
   if(index+1<count)return loadPart(index+1);
   try{
    const pdf=new Blob(p.chunks,{type:'application/pdf'});
    if(pdf.size!==stock[k].size)throw new Error('书库中的阅读数据不完整。');
    resolve(pdf)
   }catch(e){reject(e)}
  };
  document.head.append(el)
 };
 const tidy=()=>{p.el?.remove();p.chunks.length=0;if(pendingAsset===p)pendingAsset=null};
 promise.then(tidy,tidy);loadPart(0);
 return promise
}
async function libraryFile(id){
 const b=lookup(id);
 if(!stockFor(b))return localPDF(id);
 if(b.file.restored){
  const saved=await localPDF(id).catch(()=>null);
  if(saved)return saved
 }
 return stockBlob(id)
}
async function mergeStock(){}
async function upgradeStock(){}
async function openStock(id){
 if(!id||reader.open||modal.open)return;
 try{await startReading(id)}catch(e){detail(id);throw e}
}
function directPDF(b){
 if(stockFor(b)?.lfs)return btn('save-original','保存原件','download','outline');
 return stockFor(b)&&!b.file.restored?`<a class="open-original" title="直接打开馆藏 PDF" aria-label="打开馆藏 PDF 原件" target="_blank" rel="noopener" href="${esc(volumeURL(b))}">${icon('external')}<span>原文件</span></a>`:ib('native','用浏览器打开 PDF','external')
}
function onPhysicalOpen(b){
 const url=volumeURL(b);if(!url||b.file.restored||stockFor(b)?.lfs)return nativeRead(b.id);
 window.open(url,'_blank','noopener')
}

