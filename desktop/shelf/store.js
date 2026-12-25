const initial=JSON.parse($('#base').textContent),assets=JSON.parse($('#art').textContent);
const seedMap=new Map(initial.books.map(b=>[b.id,b]));
const DBNAME='StudyDesk.Local.1';
let state=structuredClone(initial),db=null,storageOK=true;
let nav='all',statusTab='all',filterText='',layout='grid',orderBy='book',currentId=null;
const lookup=(id,s=state)=>s.books.find(b=>b.id===id),subject=(id,s=state)=>s.cats.find(c=>c.id===id);
const statuses={want:'想读',reading:'在读',done:'已读'};
const sorts={book:'书单顺序',added:'最近添加',read:'最近阅读',name:'中文书名',title:'英文书名',author:'作者姓名'};
const prefKey='math-books-layout-v1';
const simpleDate=d=>new Date(d).toLocaleDateString('zh-CN',{month:'long',day:'numeric'});
function preferences(load=false){try{if(load){let p=JSON.parse(localStorage.getItem(prefKey)||'{}');if(p.layout==='list')layout='list';if(Object.hasOwn(sorts,p.orderBy))orderBy=p.orderBy}else{const value=JSON.stringify({layout,orderBy});localStorage.setItem(prefKey,value);window.DeskData?.changed(prefKey,value)}}catch{}}
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
async function initDB(){
 if(window.DeskData?.desktop){
  const cached=await DeskData.init();
  db=DeskData;preferences(true);
  if(cached){state=cached;await upgradeStock(cached)}
  return
 }
 const r=indexedDB.open(DBNAME,1);
 r.onupgradeneeded=()=>{r.result.createObjectStore('library');r.result.createObjectStore('pdfs')};
 db=await req(r);db.onversionchange=()=>{db.close();storageOK=false;say('书库已在另一个窗口升级，请刷新页面。')};
 let cached=await req(db.transaction('library').objectStore('library').get('index'));
 if(cached){state=cached;await upgradeStock(cached)}
}
async function pdfFor(id){return libraryFile(id)}
async function localPDF(id){const file=window.DeskData?.desktop?await DeskData.file(id):await req(db.transaction('pdfs').objectStore('pdfs').get(id));if(!file)throw new Error('未找到本地 PDF，请重新关联文件。');return file}
let tail=Promise.resolve();
function change(edit,files=[],replace=false){
 const action=async()=>{
  if(!db||!storageOK)throw new Error('本机资料暂时不能保存，请重新启动学习工作台。');
  const next=structuredClone(state);edit(next);
  next.rev=state.rev+1;
  if(window.DeskData?.desktop){
   await DeskData.save(next,state.rev,files,replace);
   state=next;render();return
  }
  const tx=db.transaction(files.length||replace?['library','pdfs']:['library'],'readwrite');
  const finish=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||new Error('书库已变化。请重新打开书目后再保存。'))});
  const lib=tx.objectStore('library'),check=lib.get('index');
  check.onsuccess=()=>{
   if((check.result?.rev||0)!==state.rev){state=check.result||structuredClone(initial);tx.abort();render();return}
   lib.put(next,'index');
   if(files.length||replace){
    const pdfs=tx.objectStore('pdfs');if(replace)pdfs.clear();
    for(const [id,blob] of files)blob?pdfs.put(blob,id):pdfs.delete(id)
   }
  };
  await finish;state=next;
  render();
 };
 const task=tail.then(action);tail=task.catch(()=>{});return task;
}
async function refresh(){
 if(window.DeskData?.desktop)return;
 if(!db||!storageOK||modal.open||reader.open||ask.open)return;
 await tail;const latest=await req(db.transaction('library').objectStore('library').get('index'));
 if(latest&&latest.rev>state.rev){state=latest;render()}
}
function bookPatch(id,props){return change(s=>{const b=lookup(id,s);if(!b)throw new Error('这本书已不在书库中。');Object.assign(b,props)})}
function colorFor(b){let n=0;const colors=['#254f49','#873f38','#254862','#685130','#584e6b','#31546b','#23465a'];for(let c of b.id)n=(n+c.charCodeAt(0))%127;return b.pending?'#254950':colors[n%colors.length]}
function bookPic(b){return b.custom||assets[b.ref]?.img||''}
function jacket(b){
 let src=bookPic(b);
 return `<span class="jacket">${src?`<img draggable="false" alt="${esc(b.zh||b.title)}封面" src="${esc(src)}">`:`<span class="typographic" style="--cover:${colorFor(b)}">${waves()}<span><strong>${esc(b.zh||b.title||'未命名')}</strong><small>${esc(b.author)}</small></span><em>${esc(b.pending?'书名待核':b.zh&&b.title?b.title:subject(b.cats[0])?.name||'图书馆')}</em></span>`}</span>`
}
function categoryChip(c){return `<span class="chip" style="--cat:${c.color}"><i></i>${esc(c.name)}</span>`}
function glyph(c){return `<span class="glyph" aria-hidden="true" style="--cat:${c.color}">${icon(['real','complex','functional','ode','pde','geometry','group','computing'].includes(c.id)?c.id:c.glyph)}</span>`}
const compatible=t=>String(t||'').replace(/[’'´]/g,'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replaceAll('傅立叶','傅里叶').replace(/[\s·.,:：、_，/&()\-—'’！!]+/g,'');
function searchable(b){return compatible([b.zh,b.title,b.author,b.short,b.subzh,b.subtitle,b.series,b.aliases,b.isbn,b.edition,b.file?.name,...b.cats.map(k=>subject(k)?.name)].filter(Boolean).join(' '))}
const domains={math:'数学',phys:'物理',eng:'工程',both:'数学与物理交叉'};
const physicsIds=new Set('physics mathphys mechanics quantum solid field statphys qft topoph'.split(' '));
const mathIds=new Set(initial.cats.map(c=>c.id).filter(k=>(!physicsIds.has(k)&&!['control','circuits','papers'].includes(k))||k==='mathphys'));
function inDomain(b,k){
 if(k==='eng')return b.cats.some(x=>['control','circuits'].includes(x));
 const m=b.cats.some(x=>mathIds.has(x)),p=b.cats.some(x=>physicsIds.has(x));
 return k==='math'?m:k==='phys'?p:m&&p
}
function entries(){
 let all=state.books.slice(),ctx=subject(nav);
 if(filterText){const direct=/^[a-zA-Z ]+$/.test(filterText)&&filterText.includes(' ')&&all.some(b=>compatible(b.title)===compatible(filterText));const keys=filterText.split(/\s+/).map(compatible).filter(Boolean);all=all.filter(b=>{if(direct)return compatible(b.title)===compatible(filterText);let index=searchable(b);return keys.every(q=>index.includes(q))})}
 else if(domains[nav])all=all.filter(b=>inDomain(b,nav));
 else if(ctx)all=all.filter(b=>b.cats.includes(nav));
 else if(nav==='physical')all=all.filter(b=>b.file);
 else if(nav==='missing')all=all.filter(b=>!b.file);
 else if(nav==='recent')all=all.filter(b=>b.opened);
 else if(nav==='favorite')all=all.filter(b=>b.favorite);
 const by=!filterText&&nav==='recent'?'read':orderBy;
 const rank=b=>b.order;
 const cmp=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
 const sortVal=b=>by==='name'?(b.zh||b.title):by==='title'?(b.title||b.zh):b.author;
 return all.sort((a,b)=>(['author','name','title'].includes(by)?cmp.compare(sortVal(a),sortVal(b)):by==='added'?b.added-a.added:by==='read'?b.opened-a.opened:0)||rank(a)-rank(b))
}
