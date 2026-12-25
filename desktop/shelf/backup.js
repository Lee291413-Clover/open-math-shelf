function manage(){
 closeNav();view='manage';currentId=null;
 const withPDF=state.books.filter(b=>b.file),totalSize=withPDF.reduce((n,b)=>n+b.file.size,0);
 present(bar('书库管理')+`<div class="content">
 <section class="manager-block"><div class="split"><h3>本地书库</h3><span class="helper">${state.books.length} 本书　·　${withPDF.length} 份 PDF${totalSize?'　·　'+fsize(totalSize):''}</span></div>
 <p class="helper">${window.DeskData?.desktop?'进度、收藏、笔记和新增 PDF 均独立保存在本机。':'新增的图书、笔记、收藏和进度只保存在当前浏览器。'}换设备前请备份资料。</p>${window.DeskData?.desktop?DeskData.info():''}
 <div class="row wrap">${btn('export','导出完整备份','download','solid')}${btn('restore','恢复备份','upload')}${btn('catalog','导出双语书单','books','text')}</div>
 <p class="helper">完整备份含书目、封面、笔记、进度及已关联的 PDF。双语书单可在 Obsidian 中阅读，不包含 PDF 或笔记。</p>
 <p class="helper">问答与 AI 笔记请在「助手与笔记」中单独备份，个人 Word 文档请单独保存。</p></section>
 <section class="manager-block"><div class="split"><h3>学科分类</h3>${btn('manage-cat','新增分类','plus','soft')}</div>
 <div class="catmanage">${state.cats.map(c=>{const n=state.books.filter(b=>b.cats.includes(c.id)).length;return `<div class="split"><span class="row">${glyph(c)}${esc(c.name)} <small class="helper">${n} 本</small></span><div class="row">${ib('rename-cat','重命名分类','edit',`data-id="${c.id}"`)}${n?'':ib('remove-cat','删除空分类','trash',`data-id="${c.id}"`)}</div></div>`}).join('')}</div></section>
 <section class="manager-block"><details><summary>使用说明与书目来源</summary><ol class="helper">
 <li>点击有 PDF 的封面直接阅读，点书名查看详情与笔记。</li>
 <li>新书默认标记为“想读”。同一本书可以属于多个分类，全部图书中只计算一次。</li>
 <li>按 / 搜索全库，也可以用作者姓氏、别名、ISBN 或学科分类查找。按 Esc 退出详情。</li>
 <li>把 PDF 拖到书封即可关联，也可从“导入 PDF”一次选择多本。默认取 PDF 首页，可改选其他页。把图片拖到书封上可更换封面，保存后优先使用这张图片。</li>
 <li>内置阅读器用方向键 ← → 或 Page Up、Page Down 翻页，自动记录页码。在其他阅读软件中翻页不会回写进度。</li>
 <li>可以只填中文或英文书名，双语书名均可检索。</li>
 </ol></details><div>${btn('licenses','第三方组件许可','','text')}</div></section></div>`,'manage');
}
function licenses(){
 const files=getPack(),notes=Object.keys(files).filter(k=>k.includes('LICENSE')).map(k=>k+'\n\n'+fflate.strFromU8(files[k])).join('\n\n\n');
 saveFile(new Blob(['PDF.js 5.4.624 · Mozilla and contributors\nfflate 0.8.2 · Arjun Barrett\n\n'+notes],{type:'text/plain;charset=utf-8'}),'软件许可.txt')
}
const md=v=>String(v??'').replace(/[\r\n]/g,' ').replace(/[\\|`*\[\]<>_]/g,ch=>'\\'+ch);
function isoDay(){
 const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
function mdList(s,full){
 const lines=['# 图书馆','','共 '+s.books.length+' 本，按 '+s.cats.length+' 个分类排列。同书跨分类时共用一份记录。',''];
 for(const c of s.cats){
  lines.push('## '+md(c.name),'','| 封面 | 中文书名 | English title | 作者 |'+(full?' 进度 |':''),'| --- | --- | --- | --- |'+(full?' --- |':''));
  const seq=[];
  const index=b=>seq.includes(b.id)?seq.indexOf(b.id):seq.length+b.order;
  for(const b of s.books.filter(x=>x.cats.includes(c.id)).sort((a,b)=>index(a)-index(b))){
   const cover=bookPic(b)?'!['+md(b.zh||b.title)+'](covers/'+b.id+'.jpg)':'待核封面';
   const name=md(b.zh)+(b.pending?'（待核）':'');
   const zh=full&&b.file?'['+(name||'打开 PDF')+'](pdf/'+b.id+'.pdf)':name;
   const en=md(b.title)+(b.subtitle?' · '+md(b.subtitle):'');
   lines.push('| '+cover+' | '+zh+' | '+en+' | '+md(b.author)+' |'+(full?' '+md(statuses[b.status]+(b.page?' · '+b.page+(b.total?'/'+b.total:'')+' 页':''))+' |':''))
  }
  lines.push('')
 }
 return lines.join('\n')
}
function buildZip(){
 const chunks=[];let failed=null;
 const zip=new fflate.Zip((err,dat)=>{if(err)failed=err;else chunks.push(dat)});
 const put=(name,data)=>{const entry=new fflate.ZipPassThrough(name);zip.add(entry);entry.push(data,true);if(failed)throw failed};
 const file=async(name,blob)=>{
  const entry=new fflate.ZipPassThrough(name);zip.add(entry);
  const unit=2*1024*1024;
  for(let i=0;i<blob.size;i+=unit){
   entry.push(new Uint8Array(await blob.slice(i,i+unit).arrayBuffer()),i+unit>=blob.size);
   if(failed)throw failed
  }
 };
 return {put,file,end(){zip.end();if(failed)throw failed;return new Blob(chunks,{type:'application/zip'})}}
}
async function exportLibrary(full){
 if(locked)return;
 locked=true;
 try{
  await tail;const s=structuredClone(state);
  const size=s.books.reduce((sum,b)=>sum+(b.file?.size||0),0);
  if(full&&size>4150000000)throw new Error('PDF 总量超过单个 ZIP 的容量，请先导出双语书单并保留原文件。');
  pdfBusy(full?'正在打包本地书库':'正在导出双语书单');
  const archive=buildZip();
  const manifest={format:'mathshelf/1',saved:new Date().toISOString(),data:s};
  if(full)archive.put('library.json',fflate.strToU8(JSON.stringify(manifest)));
  archive.put('图书馆.md',fflate.strToU8(mdList(s,full)));
  for(const b of s.books){
   if(bookPic(b))archive.put('covers/'+b.id+'.jpg',decode64(bookPic(b).split(',')[1]));
   if(full&&b.file){$('.busy .helper').textContent=b.file.name;await archive.file('pdf/'+b.id+'.pdf',await pdfFor(b.id))}
  }
  const result=archive.end();saveFile(result,(full?'图书馆-完整备份-':'图书馆-双语书单-')+isoDay()+'.zip');
  say(full?'完整备份已生成。':'双语书单已生成。')
 }finally{locked=false;manage()}
}
function checkedData(raw){
 const validId=k=>typeof k==='string'&&/^[a-z0-9][a-z0-9-]{0,74}$/i.test(k);
 const check=ok=>{if(!ok)throw new Error('备份中的书目数据不完整，未修改原书库。')};
 check(raw?.format==='mathshelf/1'&&raw.data?.version===1);
 const s=raw.data;
 check(Array.isArray(s.books)&&Array.isArray(s.cats)&&s.books.length<=10000&&s.cats.length<=1000);
 const cats=new Set(),ids=new Set();
 for(const c of s.cats){
  check(validId(c.id)&&!cats.has(c.id)&&!Object.hasOwn(navLabels,c.id)&&typeof c.name==='string'&&c.name.length>0&&c.name.length<=100&&/^#[0-9a-f]{6}$/i.test(c.color)&&typeof c.glyph==='string');
  cats.add(c.id);if(!['wave','wave2','∫','ℂ','‖','tag','ode','pde','geometry','group','computing','analysis','algebra','linear','topology','algtop','mathphys','discrete','asymptotic','physics'].includes(c.glyph))c.glyph='tag'
 }
 for(const b of s.books){
  check(validId(b.id)&&!ids.has(b.id)&&typeof b.zh==='string'&&typeof b.title==='string'&&!!(b.zh||b.title)&&typeof b.author==='string'&&typeof b.note==='string'&&Object.hasOwn(statuses,b.status));
  check(Array.isArray(b.cats)&&b.cats.length&&b.cats.every(k=>cats.has(k)));
  check(!b.ref||seedMap.has(b.ref));
  if(b.custom)check(typeof b.custom==='string'&&b.custom.startsWith('data:image/jpeg;base64,')&&!/[^a-z0-9+/=]/i.test(b.custom.slice(23))&&b.custom.length<6000000);
  for(let f of ['page','total','added','opened','order'])check(Number.isSafeInteger(b[f])&&b[f]>=0);
  if(b.file)check(typeof b.file.name==='string'&&Number.isSafeInteger(b.file.size)&&b.file.size>0);
  ids.add(b.id)
 }
 return s
}
async function readArchive(file){
 const bytes=async (start,length)=>new Uint8Array(await file.slice(start,start+length).arrayBuffer());
 const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
 const dataError=()=>new Error('请选择从书库导出的完整备份 ZIP，原书库未修改。');
 const end=dv(await bytes(Math.max(0,file.size-22),22));
 if(end.byteLength!==22||end.getUint32(0,true)!==0x06054b50)throw dataError();
 const count=end.getUint16(10,true),len=end.getUint32(12,true),pos=end.getUint32(16,true);
 if(len>16000000||pos+len>file.size)throw dataError();
 const index=await bytes(pos,len),d=dv(index),entries=new Map();
 for(let k=0,p=0;k<count;k++){
  if(p+46>len||d.getUint32(p,true)!==0x02014b50||d.getUint16(p+10,true)!==0)throw dataError();
  const n=d.getUint16(p+28,true),key=fflate.strFromU8(index.subarray(p+46,p+46+n)),start=d.getUint32(p+42,true),size=d.getUint32(p+20,true),crc=d.getUint32(p+16,true);
  if(entries.has(key)||start+size>pos)throw dataError();
  entries.set(key,{start,size,crc});
  p+=46+n+d.getUint16(p+30,true)+d.getUint16(p+32,true)
 }
 const table=Uint32Array.from({length:256},(_,i)=>{let t=i;for(let j=0;j<8;j++)t=t&1?0xedb88320^(t>>>1):t>>>1;return t});
 const extract=async(name,type)=>{
  const e=entries.get(name);if(!e)throw dataError();
  const h=dv(await bytes(e.start,30));if(h.byteLength!==30||h.getUint32(0,true)!==0x04034b50)throw dataError();
  const off=e.start+30+h.getUint16(26,true)+h.getUint16(28,true);
  if(off+e.size>pos)throw dataError();
  const content=file.slice(off,off+e.size,type);let crc=-1;
  const reader=content.stream().getReader();
  for(;;){let {done,value}=await reader.read();if(done)break;for(let j=0;j<value.length;j++)crc=(crc>>>8)^table[(crc^value[j])&255]}
  if(((crc^-1)>>>0)!==e.crc)throw new Error('备份文件损坏，未修改原书库。');
  return content
 };
 if(!entries.has('library.json')||entries.get('library.json').size>250000000)throw dataError();
 const catalog=checkedData(JSON.parse(await (await extract('library.json','application/json')).text()));
 const files=[];
 for(const b of catalog.books){
  if(!b.file)continue;
  const filename='pdf/'+b.id+'.pdf';
  if(entries.get(filename)?.size!==b.file.size)throw dataError();
  const blob=await extract(filename,'application/pdf');
  if(stockFor(b)&&await sameVolume(blob,stock[b.id]))b.file.restored=true;
  else{delete b.file.asset;delete b.file.restored}
  files.push([b.id,blob])
 }
 return {catalog,files}
}
async function restoreLibrary(f){
 if(locked)return;
 locked=true;
 try{
  pdfBusy('正在校验备份',f.name);
  const {catalog,files}=await readArchive(f);
  const ok=await confirmBox('恢复这份书库？','备份包含 '+catalog.books.length+' 本书、'+files.length+' 份 PDF。确认后会替换当前书库的书目、进度、笔记及 PDF 副本。','恢复并替换',true);
  if(!ok)return manage();
  const volumes=new Map(files);
  await mergeStock(catalog,volumes,true);
  await change(s=>{s.books=catalog.books;s.cats=catalog.cats;s.release=catalog.release},[...volumes],true);
  endModal();navigate('all');say('已恢复 '+catalog.books.length+' 本书。')
 }catch(e){manage();warn(e)}
 finally{locked=false}
}
