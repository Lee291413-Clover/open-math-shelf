'use strict';
window.Study=(()=>{
 const label={codex:'Codex',dsh:'DSH'},by=(s,r=document)=>r.querySelector(s),all=(s,r=document)=>[...r.querySelectorAll(s)];
 const sleep=t=>new Promise(ok=>setTimeout(ok,t));
 const params=new URLSearchParams(location.hash.slice(1)),fresh=params.get('wb');
 const moving=params.get('move'),disk=window.DeskData?.desktop?window.DeskData:null;
 let token=window.__libraryDesktop||moving||fresh||sessionStorage.getItem('shelf-bridge')||'';
 if(moving)history.replaceState(null,'',location.href.split('#')[0]);
 if(fresh&&/^\d+\.[\w-]+$/.test(fresh)){
   sessionStorage.setItem('shelf-bridge',fresh);params.delete('wb');history.replaceState(null,'',location.href.split('#')[0]+(params.size?'#'+params:''));
 }
 const current={connected:false,provider:localStorage.getItem('shelf-provider')==='dsh'?'dsh':'codex',tab:'',ctx:null,sel:null,box:false,refs:[],busy:null,follow:null,word:null,write:null,notes:null,chapter:'',status:{},draft:'',notebook:null};
 const contextModes={auto:'自动追溯',deep:'深入追溯',page:'仅当前页'};
 const savedScope=localStorage.getItem('shelf-author-scope');
 current.scope=Object.hasOwn(contextModes,savedScope)?savedScope:'auto';
 const C=current,okKey=()=>/^\d{2,5}\.[\w-]{30,60}$/.test(token);
 const icons2={ask:'M12 2c.8 6.6 3.6 9.2 10 10-6.4.8-9.2 3.6-10 10C11.2 15.6 8.6 12.8 2 12c6.6-.8 9.2-3.4 10-10ZM19 2v5m-2.5-2.5h5',
  translate:'M2 5h12M8 2v3M12 5C11 10 7 14 3 16M5 8c1 3 3 5 6 7M12 21l5-13 5 13M14 17h6',
  box:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 7h10v10H7z',
  send:'M12 20V4m-7 7 7-7 7 7',stop:'M6 6h12v12H6z',
  note:'M5 3h14v13l-5 5H5zM14 21v-5h5M8 8h8m-8 4h5',
  word:'M4 3h16v18H4zM7 8l2.5 8 2.5-6 2.5 6L17 8',link:'M8 13l-2 2a4 4 0 005.6 5.6l4-4a4 4 0 000-5.6M16 11l2-2a4 4 0 00-5.6-5.6l-4 4a4 4 0 000 5.6',
  settings:'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h4m4 0h10M8 4h4v4H8zM14 10h4v4h-4zM7 16h4v4H7z',
  grip:'M9 4v16M15 4v16',copy:'M9 8h11v13H9zM5 16H4V3h11v1',pin:'M5 4h14v16l-7-4-7 4z'};
 function ico(k){return Object.hasOwn(icons2,k)?`<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons2[k]}"/></svg>`:icon(k)}
 const button=(a,t,i='',v='',cl='')=>`<button type="button" class="wbB ${cl}" data-wb="${a}" data-k="${esc(v)}" aria-label="${esc(t)}" title="${esc(t)}">${i?ico(i):''}${cl.includes('wbOnly')?'':`<span>${esc(t)}</span>`}</button>`;
 const mini=(a,t,i,v='')=>button(a,t,i,v,'wbOnly');
 const bname=id=>lookup(id)?.zh||lookup(id)?.title||'馆藏已移除';
 const stamp=t=>new Date(t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
 async function rpc(action,data={},timeout=30000){
   if(!okKey())throw Error('请双击桌面上的「学习工作台」连接本机。');
   const [port,key]=token.split('.');
   let res;
   try{
    res=await fetch('http://127.0.0.1:'+port+'/v1/'+action,{method:'POST',keepalive:action==='desk/undock',headers:{'Content-Type':'application/json','X-Study-Key':key},body:JSON.stringify(data),signal:AbortSignal.timeout(timeout),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
   }catch(e){
    if(e.name==='TimeoutError')throw Error('本机响应超时，请检查是否有等待操作的对话框。');
    C.connected=false;connectionLabel();throw Error('本机服务未连接，请用桌面上的「学习工作台」重新打开。');
   }
   const result=await res.json();
   if(!res.ok)throw Error(result.error||'操作未完成');
   C.connected=true;return result;
 }
 const desk=(action,data={})=>rpc('desk/'+action,data,180000);
 let database,records=new Map(),pendingSaves=0,loadTask;
 const rows=(kind)=>[...records.values()].filter(x=>x.kind===kind).sort((a,b)=>a.at-b.at);
 const get=id=>records.get(id);
 function reload(){
    if(disk){
      records=new Map(disk.takeItems().map(x=>[x.id,x]));
      C.provider=localStorage.getItem('shelf-provider')==='dsh'?'dsh':'codex';
      const scope=localStorage.getItem('shelf-author-scope');
      if(Object.hasOwn(contextModes,scope))C.scope=scope;
      return Promise.resolve()
    }
    return new Promise((ok,fail)=>{
     const r=indexedDB.open('LibraryWorkbench.v1',1);
     r.onupgradeneeded=()=>r.result.createObjectStore('items',{keyPath:'id'});
     r.onerror=()=>fail(r.error);
     r.onsuccess=()=>{database=r.result;const q=database.transaction('items').objectStore('items').getAll();
        q.onsuccess=()=>{records=new Map(q.result.map(x=>[x.id,x]));ok()};q.onerror=()=>fail(q.error)}
    })
 }
 async function storeRow(rec,del=false){
    if(!database&&!disk)throw Error('本地存储不可用，请保留文本。');
    const v=structuredClone(rec);
    if(disk){
      const before=records.get(v.id);
      if(del)records.delete(v.id);else records.set(v.id,v);
      try{await disk.record(v,del)}
      catch(err){
        if(del?!records.has(v.id):records.get(v.id)===v){
          if(before)records.set(v.id,before);else records.delete(v.id)
        }
        throw err
      }
      counts();return
    }
    if(del)records.delete(v.id);else records.set(v.id,v);
    pendingSaves++;
    try{await new Promise((ok,fail)=>{const tx=database.transaction('items','readwrite'),s=tx.objectStore('items');if(del)s.delete(v.id);else s.put(v);tx.oncomplete=ok;tx.onabort=()=>fail(tx.error||Error('工作台未能保存。'))})}
    finally{pendingSaves--}
    counts();
 }
 function anchor(){return C.ctx?{book:C.ctx.id,page:C.ctx.n,region:C.sel?.region||null,chapter:C.chapter||'',version:lookup(C.ctx.id)?.file?.size||0}:null}
 function rich(raw,quote=false){
   const text=String(raw??'');
   if(!window.markdownit||!window.katex||!window.DOMPurify)return `<div class="wbRaw">${esc(text)}</div>`;
   const formulas=[],marker='WB'+uuid().replaceAll('-','')+'M';
   const source=text.replace(/```[\s\S]*?```|`[^`\n]*`|\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)|\$\$([\s\S]*?)\$\$|(?<!\\)\$([^$\n]+?)(?<!\\)\$/g,(full,d,i,dd,ii)=>{
     if(full.startsWith('`'))return full;
     const block=d!==undefined||dd!==undefined;
     let rendered;
     try{rendered=katex.renderToString(d??i??dd??ii,{throwOnError:true,displayMode:block,trust:false,maxSize:20,maxExpand:1200,strict:'ignore'})}
     catch{return full}
     formulas.push(rendered);return marker+formulas.length+'X';
   });
   const md=window.markdownit({html:false,breaks:true,linkify:false,typographer:false});
   md.disable(['image']);
   if(quote)return esc(source).replace(new RegExp(marker+'(\\d+)X','g'),(_,n)=>formulas[+n-1]||'');
   const safe=DOMPurify.sanitize(md.render(source),{ALLOWED_TAGS:['h1','h2','h3','h4','h5','h6','p','strong','em','pre','code','ul','ol','li','blockquote','br','a','del','hr','table','thead','tr','th','td','tbody'],ALLOWED_ATTR:['href','start'],ALLOWED_URI_REGEXP:/^https?:\/\//i,ALLOW_DATA_ATTR:false});
   return safe.replace(/<a /g,'<a target="_blank" rel="noopener noreferrer" ').replace(new RegExp(marker+'(\\d+)X','g'),(_,n)=>formulas[+n-1]||'')
 }
 function download(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.download=name;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
 }
 const W={C,rpc,requestAssistant,label,desk,rows,get,save:storeRow,anchor,ico,button,mini,bname,stamp,rich,download,go,clearFollow,tab,dialog,closePopup,draw,counts,by,all,say:s=>say(s,4000),clip,ensure,capture:pageData,connection,connected:()=>C.connected};
 const handling={};
 function on(ev){const e=ev.target.closest('[data-wb]');if(!e||e.disabled||!Object.hasOwn(handling,e.dataset.wb))return;
    ev.preventDefault();ev.stopPropagation();Promise.resolve().then(()=>handling[e.dataset.wb](e.dataset.k,e)).catch(er=>{console.warn(er?.name);notice(er.message||'操作未完成。')})}
 function notice(t){say(t,5600);const node=by('#wbStatusMsg');if(node)node.textContent=t}
 function dialog(title,html){
   closePopup();
   const el=document.createElement('dialog');el.className='wbPopup';el.setAttribute('aria-label',title);el.innerHTML=`<div class="wbPopHead"><b>${esc(title)}</b>${mini('dismiss','关闭','x')}</div><div class="wbPopBody">${html}<p id="wbStatusMsg" role="status"></p></div>`;
   document.body.append(el);el.addEventListener('close',()=>el.remove());el.showModal();return el;
 }
 function closePopup(){const d=by('.wbPopup[open]');if(d){d.close();d.remove()}}
 function ensure(){if(!C.connected){connection();return false}return true}
 function connectionLabel(){
    for(const el of all('.wbSignal')){el.classList.toggle('live',C.connected);el.title=C.connected?'工作台已连接':'离线书架'}
    if(by('#wbConnect'))by('#wbConnect').innerHTML=`<i class="wbSignal ${C.connected?'live':''}"></i>${C.connected?'助手与笔记':'连接工作台'}`;
 }
 async function connect(){
   if(!okKey())return;
   try{await rpc('ping',{},4800);connectionLabel()}catch{C.connected=false;connectionLabel()}
 }
 function connection(){
    const a=C.status;
    const d=dialog('本机助手与学习设置',`<p class="wbSub">${C.connected?'沿用本机账户。切换助手不会自动发送内容。':'当前为离线阅读。关闭此页后，双击桌面上的「学习工作台」。'}</p>${Object.entries(label).map(([k,l])=>`<div class="wbProvider"><div><strong>${l}</strong><small>${!C.connected?'需要启动工作台':k==='codex'?esc(a.codex||'正在检测'):(a.dsh===undefined?'正在检测':a.dsh?'已安装 · 由本机账户验证':'未找到 DeepSeek Harness')}</small></div>${button('choose',k===C.provider?'已选':'使用',k===C.provider?'check':'',k,k===C.provider?'wbSoft':'')}${C.connected?button('login',k==='dsh'?'打开登录':'登录','external',k):''}</div>`).join('')}
    <p class="wbSub">Codex 可看原图。DSH 使用原文和本机 OCR，消耗所选客户端的额度。不会自动改用另一家。</p>
    <div class="wbFlex">${button('refresh','刷新连接','time')}${button('backup','备份问答与笔记','download')}${button('restore','导入备份','upload')}</div>
    ${disk?disk.info():''}<hr><label class="wbLabel" for="wbPrefs">我的学习背景与讲解偏好</label>
    <textarea id="wbPrefs" rows="4" maxlength="5000" placeholder="可留空，或粘贴你想让助手参考的个人背景。">${esc(get('prefs')?.text||'')}</textarea>
    <p class="wbSub">保存后，提问时会附上这段偏好。个人 Word 文档不自动读取。两位助手的历史默认分开。</p>${button('savePrefs','保存偏好','check','','wbGreen')}`);
    if(C.connected&&!a.codex)rpc('status').then(v=>{C.status=v;if(d.open&&by('#wbPrefs').value===(get('prefs')?.text||''))connection()}).catch(e=>notice(e.message));
 }
 async function boot(){
    if(moving&&!disk){
      try{await reload();await DeskData.sendLegacy([...records.values()])}
      catch{await rpc('store/cancel').catch(()=>{});notice('无法读取旧版资料，已取消迁移。')}
      return
    }
    document.addEventListener('click',on,true);watchAnswerSelection();
    C.notebook=window.WorkNotes(W,handling);
    C.translator=window.WorkTranslation(W,handling);
    loadTask=reload().catch(()=>{notice('工作台记录无法载入，请检查浏览器的存储权限。')});
    addEventListener('pagehide',()=>{if(C.ctx)C.notebook?.leave()});
    by('.sidefoot').insertAdjacentHTML('afterbegin',`<button id="wbConnect" type="button" data-wb="connection">助手与笔记</button>`);
    connectionLabel();connect();if(okKey())setInterval(connect,35000);
    addEventListener('beforeunload',e=>{if(C.busy||pendingSaves){e.preventDefault();e.returnValue=''}});
    await loadTask;
    if(params.get('book'))await go({book:params.get('book'),page:Number(params.get('page'))||1,region:getRegion(params.get('region'))});
    addEventListener('hashchange',()=>{const h=new URLSearchParams(location.hash.slice(1));if(h.has('book'))go({book:h.get('book'),page:Number(h.get('page'))||1,region:getRegion(h.get('region'))}).catch(warn)});
 }
 function getRegion(s){if(!s)return null;const a=s.split(',').map(Number);return a.length===4&&a.every(x=>x>=0&&x<=1)?a:null}
 function mount(ctx){
   showEarlier=false;C.ctx=ctx;C.draft='';C.follow=null;C.chapter='';C.tab='';C.refs=[];C.sel=null;C.box=false;C.write=null;C.word=null;
   const bar=by('.readerbar');
   bar.insertAdjacentHTML('beforeend',`<div class="wbTools">${button('box','框选','box')}${button('open','问 AI','ask','chat')}${button('open','AI 翻译','translate','translate')}${button('open','Word','word','word')}${button('open','AI 笔记','note','notes')}</div>`);
   by('#outline').insertAdjacentHTML('afterend','<div class="wbResize wbLeft" title="拖动调整目录宽度" role="separator"></div>');
   by('.readspace').insertAdjacentHTML('beforeend',`<div class="wbResize wbRight" role="separator" title="拖动调整侧栏宽度" hidden></div><aside id="wbPane" class="wbPane" aria-label="学习工作台" hidden></aside>`);
   by('.readerfoot').insertAdjacentHTML('afterbegin','<button id="wbCount" data-wb="history" class="wbB"></button>');
   by('#pageArea').insertAdjacentHTML('beforeend','<button id="wbPin" data-wb="history" hidden></button>');
   for(const [side,key] of [['Left','toc'],['Right','pane']]){
    const handle=by('.wb'+side),v=localStorage.getItem('wb-width-'+key);
    if(v)reader.style.setProperty('--wb-'+key,+v+'px');
    handle.onpointerdown=e=>{handle.setPointerCapture(e.pointerId);const target=by(key==='toc'?'#outline':'#wbPane');const w=target.offsetWidth,x=e.clientX;
      handle.onpointermove=d=>{const width=clamp(w+(d.clientX-x)*(key==='toc'?1:-1),key==='toc'?165:315,innerWidth*(key==='toc'?.4:.64));
        reader.style.setProperty('--wb-'+key,width+'px');localStorage.setItem('wb-width-'+key,Math.round(width))};
      handle.onlostpointercapture=()=>{handle.onpointermove=null;disk?.changed('wb-width-'+key,localStorage.getItem('wb-width-'+key));reflow()}
    }
   }
   const sheet=by('#sheet');
   sheet.addEventListener('pointerdown',startBox,true);sheet.addEventListener('pointerup',e=>{if(!C.box)setTimeout(pickedText,30)});
   sheet.addEventListener('keyup',pickedText);C.notebook.mount();
   loadTask?.then(counts)
 }
 function reflow(){if(C.ctx&&reading===C.ctx&&C.ctx.n&&!C.ctx.render)showPage(C.ctx.n,{maintain:true})}
 function leave(ctx){
   clearPick();C.translator?.clearHighlight();C.follow=null;C.notebook?.leave(ctx);C.ctx=null;C.tab='';C.sel=null;C.word=null;C.refs=[];C.write=null;C.box=false;C.chapter='';
   clearTimeout(ctx.chapterTimer);closePopup();reader.classList.remove('wbHas','wbPick');reader.querySelectorAll('.wbFloater').forEach(x=>x.remove());
 }
 function escape(){
    if(picked){getSelection()?.removeAllRanges();clearPick();return true}
    if(C.box){box(false);return true}
    if(C.sel){clearRegion();return true}
    if(C.tab){tab('');return true}
    return false;
 }
 function tab(t){
   if(!C.ctx)return;
   clearPick();if(t!=='translate')C.translator?.clearHighlight();const before=!!C.tab;C.tab=t;C.notebook?.onTab(t);
   const el=by('#wbPane');el.hidden=!t;by('.wbRight').hidden=!t;
   reader.classList.toggle('wbHas',!!t);
   for(const b of all('.wbTools [data-wb=open]'))b.classList.toggle('wbOn',b.dataset.k===t);
   draw();if(before!==!!t)reflow()
 }
 function draw(){
   if(!C.ctx||!by('#wbPane')||!C.tab)return;
   clearPick();const target=by('#wbPane'),t=C.tab;
   target.innerHTML=`<div class="wbTabs">${[['chat','AI 讲解'],['translate','AI 翻译'],['word','Word'],['notes','AI 笔记']].map(([v,name])=>button('switch',name,'',v,t===v?'wbOn':'')).join('')}<span></span>${mini('connection','助手和设置','settings')}${mini('hide','收起侧栏','x')}</div><div id="wbBody"></div>`;
   if(t==='chat')chatPanel();else if(t==='translate')C.translator.render();else C.notebook.render(t);
 }
 function counts(){
   if(!C.ctx||!by('#wbCount'))return;
   const id=C.ctx.id,n=C.ctx.n,q=rows('chat').filter(a=>a.anchor.book===id&&a.anchor.page===n).length;
   const notes=rows('note').filter(a=>a.refs.some(r=>r.book===id&&r.page===n)).length;
   by('#wbCount').innerHTML=ico('time')+'<span>'+(q||notes?`${q} 个提问 · ${notes} 篇笔记`:'本页记录')+'</span>';
   const pin=by('#wbPin');pin.hidden=!q&&!notes;pin.innerHTML=ico('pin')+String(q+notes);pin.title='查看本页问答和笔记';
 }


 function chapterFor(parts=[],n,view,region){
   let found='';
   const y=region?region[1]+region[3]/2:.5;
   for(const part of parts){
     if(part.n>n)break;
     if(part.n===n&&part.y!=null&&view&&1-(part.y-view[1])/(view[3]-view[1])>y+.001&&found)continue;
     found=part.t
   }
   return found
 }
 function chapter(ctx,n){
   if(!ctx||ctx!==C.ctx)return;
   const found=chapterFor(ctx.wbOutline,n,ctx.wbView,C.sel?.page===n?C.sel.region:null);
   C.chapter=found;
   const target=by('#wbChap');if(target){target.textContent=found||bname(ctx.id);target.title=target.textContent}
 }
 async function outline(ctx,items,extra=false){
   let entries=[];
   const walk=(arr,head='',depth=0)=>{for(const item of arr){
     const title=[head,item.title].filter(Boolean).join(' / ');if(item.dest)entries.push([item.dest,title,depth]);if(item.items?.length&&depth<10)walk(item.items,item.title,depth+1)
   }};
   walk(items);
   for(let i=0;i<Math.min(entries.length,2000)&&(extra||C.ctx===ctx);i+=40){
    const parsed=await Promise.all(entries.slice(i,i+40).map(async([dest,t,depth])=>{
      try{let a=typeof dest==='string'?await ctx.doc.getDestination(dest):dest;if(!a)return null;return {n:1+(Number.isInteger(a[0])?a[0]:await ctx.doc.getPageIndex(a[0])),t,depth,y:a[1]?.name==='XYZ'?a[3]:a[1]?.name==='FitH'?a[2]:null}}catch{return null}
    }));
    (ctx.wbOutline??=[]).push(...parsed.filter(Boolean));
    ctx.wbOutline.sort((a,b)=>a.n-b.n||(b.y??Infinity)-(a.y??Infinity));if(!extra)chapter(ctx,ctx.n)
   }
 }
 function page(ctx,n,pg){
   if(C.ctx!==ctx)return;
   ctx.wbView=pg?.view;
   if(C.sel&&C.sel.page!==n)clearRegion();
   chapter(ctx,n);counts();drawRegion();contextTag();C.notebook?.page();
 }
 function box(active){
    C.box=active;reader.classList.toggle('wbPick',active);by('.wbTools [data-wb=box]')?.classList.toggle('wbOn',active);
    if(active){clearRegion();window.getSelection()?.removeAllRanges();notice('在教材上拖动，框住公式、图片或段落。按 Esc 取消。')}
 }
 function clearRegion(){
   C.sel=null;if(C.ctx)chapter(C.ctx,C.ctx.n);by('.wbFloater')?.remove();by('.wbMark')?.remove();contextTag()
 }
 function drawRegion(){
    const s=by('#sheet');if(!s)return;
    by('.wbMark')?.remove();
    if(!C.sel?.region||C.sel.page!==C.ctx.n)return;
    chapter(C.ctx,C.ctx.n);
    const [x,y,w,h]=C.sel.region;
    s.insertAdjacentHTML('beforeend',`<div class="wbMark" style="left:${100*x}%;top:${100*y}%;width:${100*w}%;height:${100*h}%"></div>`)
 }
 function toRegion(r,s){
   let x=clamp(r.left-s.left,0,s.width),y=clamp(r.top-s.top,0,s.height);
   return [x/s.width,y/s.height,clamp(r.width,0,s.width-x)/s.width,clamp(r.height,0,s.height-y)/s.height].map(n=>Math.round(n*100000)/100000)
 }
 function startBox(e){
   if(!C.box||e.button!==0||!by('#sheet canvas'))return;
   e.preventDefault();e.stopPropagation();
   const s=by('#sheet'),r=s.getBoundingClientRect(),x=e.clientX,y=e.clientY;
   s.setPointerCapture(e.pointerId);
   s.onpointermove=p=>{
     const x1=clamp(p.clientX,r.left,r.right),y1=clamp(p.clientY,r.top,r.bottom);
     C.sel={page:C.ctx.n,region:toRegion({left:Math.min(x1,x),top:Math.min(y1,y),width:Math.abs(x1-x),height:Math.abs(y1-y)},r),text:'',kind:'box'};drawRegion()
   };
   s.onpointerup=p=>{
     if(!C.box)return;
     s.onpointermove(p);s.onpointermove=s.onpointerup=null;box(false);
     if(C.sel.region[2]*r.width<6||C.sel.region[3]*r.height<6){clearRegion();return}
     const mark=by('.wbMark').getBoundingClientRect();
     const parts=[];
     for(const sp of all('.textLayer span:not(.markedContent)',s)){
       let rect=sp.getBoundingClientRect();
       if(Math.min(rect.right,mark.right)>Math.max(rect.left,mark.left)&&Math.min(rect.bottom,mark.bottom)>Math.max(rect.top,mark.top))parts.push(sp.textContent)
     }
     C.sel.text=parts.join(' ').trim().slice(0,6000);showChoices(mark);contextTag()
   };
   s.onpointercancel=()=>{s.onpointermove=s.onpointerup=null;box(false);clearRegion()}
 }
 function pickedText(){
   if(!C.ctx||C.box)return;
   const s=by('#sheet'),g=getSelection();if(!g?.rangeCount||!s?.contains(g.anchorNode)||!s.contains(g.focusNode)||g.isCollapsed)return;
   const str=g.toString().trim();if(!str)return;
   const rect=g.getRangeAt(0).getBoundingClientRect();
   C.sel={page:C.ctx.n,region:toRegion(rect,s.getBoundingClientRect()),text:str.slice(0,6500),translationText:str,kind:'text'};
   drawRegion();showChoices(rect);contextTag()
 }
 function showChoices(rect){
    by('.wbFloater')?.remove();
    const el=document.createElement('div');el.className='wbFloater';
    el.innerHTML=[['解释','请解释选中的内容。'],['推导','请按原书的符号逐步推导选中部分，补上省略的步骤。'],['翻译',null],['先修','理解这里要先掌握哪些知识？只补与这里有关的部分。'],['提问','']].map(([t,v])=>v===null?button('translateSelection',t):button('quote',t,'',v)).join('')+mini('clearSel','取消选区','x');
    reader.append(el);
    el.style.left=clamp(rect.left+rect.width/2-el.offsetWidth/2,9,innerWidth-el.offsetWidth-10)+'px';
    el.style.top=clamp(rect.bottom+el.offsetHeight+12<innerHeight?rect.bottom+8:rect.top-el.offsetHeight-8,8,innerHeight-el.offsetHeight-8)+'px'
 }
 function clip(src,region,max=1650,png=false){
    if(!src||!src.width)throw Error('书页正在渲染，请稍后再试。');
    const [x,y,w,h]=region||[0,0,1,1],c=document.createElement('canvas');
    const sw=Math.max(1,Math.round(w*src.width)),sh=Math.max(1,Math.round(h*src.height)),scale=Math.min(1,max/Math.max(sw,sh));
    c.width=Math.max(1,Math.round(sw*scale));c.height=Math.max(1,Math.round(sh*scale));
    const gc=c.getContext('2d');gc.fillStyle='white';gc.fillRect(0,0,c.width,c.height);gc.drawImage(src,x*src.width,y*src.height,sw,sh,0,0,c.width,c.height);
    return c.toDataURL(png?'image/png':'image/jpeg',.89)
 }
 async function pageData(ref,doc=null,wantImage=true){
   let close=null;
   if(!doc&&C.ctx?.id===ref.book)doc=C.ctx.doc;
   const secondary=!doc;
   try{
     if(secondary){
       const d=await openDocument(await pdfFor(ref.book));doc=d.doc;close=d.task;
       // PDF.js 5.4 shares this page limit across documents on the same page.
       const mapper=pdfLib.PagesMapper?.instance;
       if(mapper)mapper.pagesNumber=Math.max(doc.numPages,C.ctx?.doc.numPages||0)
     }
     const pg=await doc.getPage(ref.page);
     const txt=(await AuthorContext.read(C.ctx?.doc===doc?C.ctx:{doc},ref.page)).text.trim().slice(0,12000);
     if(!ref.chapter){
       let idx=C.ctx?.doc===doc?C.ctx:{doc};
       if(idx!==C.ctx)await outline(idx,await doc.getOutline().catch(()=>[])||[],true);
       ref.chapter=chapterFor(idx.wbOutline,ref.page,pg.view,ref.region)
     }
     let image='',crop='';
     if(wantImage){
       const unit=pg.getViewport({scale:1}),s=Math.min(4,1920/Math.max(unit.width,unit.height));
       const view=pg.getViewport({scale:s}),c=document.createElement('canvas');c.width=Math.ceil(view.width);c.height=Math.ceil(view.height);
       await pg.render({canvasContext:c.getContext('2d'),viewport:view}).promise;
       image=clip(c,null,1650);
       if(ref.region)crop=clip(c,ref.region,1480,true);
       c.width=c.height=1
     }
     return {txt,image,crop};
   }finally{
     try{if(close)await close.destroy()}
     finally{
       if(secondary&&C.ctx?.doc&&pdfLib?.PagesMapper?.instance)pdfLib.PagesMapper.instance.pagesNumber=C.ctx.doc.numPages
     }
   }
 }
 async function go(a){
    closePopup();
    if(!lookup(a.book)?.file)throw Error('这本书的原件尚未关联。');
    if(C.ctx?.id!==a.book){
      if(reading)await closeReader();
      await startReading(a.book);
    }
    if(!C.ctx)return;
    clearRegion();
    await showPage(a.page);
    if(a.region&&(!a.version||a.version===lookup(a.book)?.file?.size)){
      C.sel={kind:'box',page:a.page,text:'',region:a.region};drawRegion();by('.wbMark')?.scrollIntoView({block:'center',inline:'center'});contextTag()
    }
 }
 function replies(id=C.ctx?.id,who=C.provider){
   return rows('chat').filter(r=>r.anchor.book===id&&r.provider===who)
 }
 // 一条回答的选区。按公式源码取一次，避免混入 KaTeX 的两层文字。
 const answerSelector='#wbTalk .wbExchange > .wbCanPick';
 let picked=null,pickFrame=0,selecting=false;
 const parentElementOf=node=>node?.nodeType===1?node:node?.parentElement;
 function answerFor(id){
   const r=get(id);
   if(r?.kind==='chat'&&r.provider===C.provider&&r.anchor.book===C.ctx?.id)return r
 }
 function answerSlice(root,range){
   const parts=['','',''];let part=0;
   const newline=()=>{if(parts[part]&&!parts[part].endsWith('\n'))parts[part]+='\n'};
   function visit(node){
     if(node.nodeType===Node.TEXT_NODE){
       const text=node.data;
       if(!range.intersectsNode(node)){
         part=range.comparePoint(node,0)<0?0:2;parts[part]+=text;return
       }
       const start=node===range.startContainer?range.startOffset:0,end=node===range.endContainer?range.endOffset:text.length;
       parts[0]+=text.slice(0,start);parts[1]+=text.slice(start,end);parts[2]+=text.slice(end);
       part=end<text.length?2:1;return
     }
     if(node.nodeType!==Node.ELEMENT_NODE)return;
     if(node.classList.contains('katex')){
       const src=by('annotation[encoding="application/x-tex"]',node)?.textContent;
       if(src!=null){
         part=range.intersectsNode(node)?1:range.comparePoint(node,0)<0?0:2;
         parts[part]+=node.parentElement.classList.contains('katex-display')?'\\['+src+'\\]':'\\('+src+'\\)';
         return
       }
     }
     const block=node.matches('p,br,li,pre,blockquote,h1,h2,h3,h4,h5,h6,tr,.katex-display');
     if(block)newline();
     for(const child of node.childNodes)visit(child);
     if(block)newline();
     if(node.matches('td,th'))parts[part]+='\t'
   }
   visit(root);
   const [before,excerpt,after]=parts.map(t=>t.trim());
   return {excerpt,before:before.slice(-3000),after:after.slice(0,1800)}
 }
 function clearPick(){
   cancelAnimationFrame(pickFrame);pickFrame=0;
   picked?.math?.classList.remove('wbPickedMath');
   by('#wbPickReply')?.remove();picked=null
 }
 function showPick(math=null){
   clearPick();
   if(C.tab!=='chat'||C.busy||!C.ctx||by('.wbPopup[open]'))return;
   const sel=getSelection();
   if(!math&&(!sel?.rangeCount||sel.isCollapsed))return;
   const range=math?document.createRange():sel.getRangeAt(0);
   if(math)range.selectNode(math);
   const root=parentElementOf(range.commonAncestorContainer)?.closest(answerSelector);
   if(!root)return;
   const id=root.parentElement.id.slice(2),r=answerFor(id);
   if(!r||r.word)return;
   const rect=(math||range).getBoundingClientRect(),pane=by('#wbTalk').getBoundingClientRect();
   if(!rect.height||rect.bottom<=pane.top||rect.top>=pane.bottom)return;
   const slice=answerSlice(root,range);
   if(!slice.excerpt)return;
   picked={id,math,slice};math?.classList.add('wbPickedMath');
   reader.insertAdjacentHTML('beforeend',button('pickReply','追问这段','ask',id,'wbGreen wbPickReply'));
   const el=reader.lastElementChild;el.id='wbPickReply';
   const x=clamp((rect.left+rect.right-el.offsetWidth)/2,pane.left+6,pane.right-el.offsetWidth-8);
   const top=rect.top-el.offsetHeight-7,bottom=rect.bottom+7;
   el.style.left=x+'px';
   el.style.top=clamp(top>=pane.top||bottom+el.offsetHeight>pane.bottom?top:bottom,6,innerHeight-el.offsetHeight-6)+'px'
 }
 function watchAnswerSelection(){
   const update=()=>{
     if(selecting||C.tab!=='chat'||picked?.math&&getSelection()?.isCollapsed)return;
     cancelAnimationFrame(pickFrame);pickFrame=requestAnimationFrame(()=>showPick())
   };
   document.addEventListener('selectionchange',update);
   document.addEventListener('pointerdown',e=>{
     const action=e.target.closest('[data-wb]');
     if(picked&&(action?.id==='wbPickReply'||action?.dataset.wb==='continue'&&action.dataset.k===picked.id)){
       e.preventDefault();return
     }
     clearPick();selecting=e.button===0&&!!e.target.closest(answerSelector)
   },true);
   document.addEventListener('pointerup',()=>{if(selecting){selecting=false;update()}},true);
   document.addEventListener('pointercancel',()=>{selecting=false;update()},true);
   document.addEventListener('click',e=>{
     const math=e.target.closest('.katex');
     if(math&&math.closest(answerSelector)&&!math.closest('a')&&getSelection()?.isCollapsed)showPick(math)
   });
   document.addEventListener('scroll',e=>{if(picked&&e.target.closest?.('#wbTalk'))clearPick()},true);
   addEventListener('resize',clearPick);
 }
 function replyCard(link,editing=false){
   if(!link)return '';
   const from=answerFor(link.id),excerpt=link.excerpt||'';
   if(!from&&!excerpt)return '';
   const title=(excerpt?'追问选段':'追问整条回答')+(from?' · 第 '+from.anchor.page+' 页':'');
   const origin=from?`<button type="button" class="wbReplySource" data-wb="replySource" data-k="${esc(from.id)}" title="定位原回答">${ico('link')}${title}</button>`:esc(title);
   return `<div class="wbReply"><div class="wbFlex">${origin}${editing?mini('unfollow','移除追问引用','x'):''}</div><div class="wbRich wbExcerpt">${excerpt?rich(excerpt,true):esc(from.q)}</div></div>`
 }
 function clearFollow(){
   // 跟随旧回答带回的资料只在该次追问有效，保留读者手动加的引用。
   if(C.follow?.inherited)C.refs=C.refs.filter(ref=>!C.follow.inherited.includes(ref));
   C.follow=null
 }
 function replyPreview(){
   const el=by('#wbReply'),input=by('#wbPrompt');if(!el||!input)return;
   el.innerHTML=replyCard(C.follow,true);
   input.placeholder=C.write?'告诉我你想怎么写…':C.follow?'想追问什么？例如，这一步为什么成立？':'这一页哪里没看懂？'
 }
 function replySource(id){
   if(!document.getElementById('q-'+id)&&answerFor(id)){showEarlier=true;messages()}
   const el=document.getElementById('q-'+id);
   if(!el||!answerFor(id))return;
   all('.wbExchange.wbFocus').forEach(x=>x.classList.remove('wbFocus'));
   el.scrollIntoView({block:'start'});el.classList.add('wbFocus')
 }
 async function followAnswer(id,slice){
   const r=answerFor(id),ctx=C.ctx;
   if(!r||C.busy)return;
   if(r.word)throw Error('这次回答涉及个人 Word。请在 Word 栏重新选择需要讲解的内容。');
   if(C.word)throw Error('请先发送或移除本次 Word 选区，再追问教材内容。');
   if(slice?.excerpt.length>18000)throw Error('选段过长，请缩小范围，或点回答下方的「追问」引用整条回答。');
   const link={id,...slice};
   clearPick();getSelection()?.removeAllRanges();
   if(C.box)box(false);
   const {anchor:a}=r;
   if(ctx.n!==a.page||JSON.stringify(C.sel?.region||null)!==JSON.stringify(a.region||null)){
     await go(a)
   }
   if(C.ctx!==ctx||C.tab!=='chat'||ctx.n!==a.page||!answerFor(id)||C.word||C.busy)return;
   if(C.sel&&r.selection){C.sel.text=r.selection;C.sel.kind=r.selectionKind||C.sel.kind}
   clearFollow();
   if(!C.refs.length&&r.refs.length){
     C.refs=structuredClone(r.refs.filter(x=>lookup(x.book)?.file));
     link.inherited=[...C.refs]
   }
   C.follow=link;contextTag();replyPreview();by('#wbPrompt')?.focus({preventScroll:true})
 }
 function followInfo(link){
   const r=answerFor(link?.id);
   if(!r||r.word)return null;
   const focus={原问题:r.q,原问题PDF页:r.anchor.page};
   if(r.excerpt)focus.上次所选片段=r.excerpt;
   // 连续几轮“为什么”仍要能追溯到同书、同助手最初的教材问题。
   let first=r;
   for(let i=0;i<32&&first.replyTo;i++){
     const parent=answerFor(first.replyTo);
     if(!parent||parent.word||parent.at>=first.at||(parent.topic||'')!==(r.topic||''))break;
     first=parent
   }
   if(first!==r)focus.最初提问={问题:first.q.slice(0,2000),PDF页:first.anchor.page};
   if(link.excerpt){
     focus.选中步骤=link.excerpt;
     if(link.before)focus.选段前文=link.before;
     if(link.after)focus.选段后文=link.after
   }else focus.原回答=r.a;
   return focus
 }
 // 对话记忆与教材追溯是两个独立范围。仅当前页不会带入跨页摘要。
 const memory=window.ChatContext;
 let editingContext=false,showEarlier=false;
 function conversation(book=C.ctx.id,provider=C.provider,page=C.scope==='page'?C.ctx.n:0){
   return memory.snapshot(get,replies(book,provider),book,provider,page)
 }
 const checkpoint=(s,changes)=>storeRow({...s.config,...changes,at:Date.now()});
 async function requestAssistant(job,message,images=[],onText=()=>{}){
   if(job.stop)return;
   const {id}=await rpc('ask',{provider:job.provider,message,images});
   job.id=id;
   try{
     if(job.stop){await rpc('stop',{id});return}
     while(!job.stop){
       await sleep(450);
       if(job.stop)return;
       const step=await rpc('poll',{id});
       if(step.error)throw Error(step.error);
       if(job.stop)return;
       if(step.text!==job.partial)onText(step.text);
       if(step.done)return step.text
     }
   }finally{
     job.id=null;rpc('forget',{id}).catch(()=>{})
   }
 }
 async function compress(s,plan,job,progress){
   const {book,provider,topic}=s.config;
   const summary=await memory.condense(s,plan,(message,i,n)=>{
     progress((job.manual?'':'自动')+'压缩对话中'+(n>1?' · '+i+'/'+n:''));
     return requestAssistant(job,message)
   },()=>job.stop);
   if(!summary||job.stop)return;
   const latest=conversation(book,provider,s.page);
   if(latest.config.topic!==topic||!summary.ids.every((id,i)=>latest.eligible[i]?.id===id))
     throw Error('对话已改变，本次摘要没有覆盖当前记录。');
   await checkpoint(latest,{summaries:{...latest.config.summaries,[s.slot]:summary}});
   if(job.stop)return;
   return conversation(book,provider,s.page)
 }
 function memoryStatus(){
   const btn=by('#wbContext');if(!btn||!C.ctx)return;
   const s=conversation(),covered=s.summary?.ids.length||0;
   const title=`对话上下文 · ${s.config.auto?'自动压缩':'手动压缩'} · ${covered?'摘要 '+covered+' 轮，':''}原文 ${s.recent.length} 轮`;
   btn.title=title;btn.setAttribute('aria-label',title);
   btn.classList.toggle('hasSummary',!!covered);
   btn.style.setProperty('--arc',Math.min(100,Math.round(s.chars*100/s.config.limit))+'%')
 }
 function memoryDialog(){
   if(!C.ctx)return;
   const s=conversation(),cfg=s.config,summary=s.summary,n=s.recent.length,active=!!C.busy;
   const status=(summary?'摘要覆盖 '+summary.ids.length+' 轮，另有 ':'')+n+' 轮原文';
   const source=s.page?'仅 PDF 第 '+s.page+' 页':'本书各页';
   const scope=`《${bname(cfg.book)}》 · ${label[cfg.provider]} · ${source}`;
   const draft=C.word?'本次 Word 选区单独处理，不会进入摘要。':C.follow?'本次指定了追问对象，只带相关问答。':'';
   const d=dialog('对话上下文',`<div class="wbMemory">
    <p class="wbMemBook">${esc(scope)}</p>
    <div class="wbMemCard"><div class="wbMemHead"><strong>${status}</strong><span>约 ${s.chars.toLocaleString()} 字符</span></div>
    <progress value="${Math.min(s.chars,cfg.limit)}" max="${cfg.limit}" aria-label="对话长度"></progress>
    <div class="wbMemHead"><label for="wbAuto"><input id="wbAuto" type="checkbox" role="switch" ${cfg.auto?'checked':''} ${active?'disabled':''}>自动压缩</label>
    <select id="wbLimit" aria-label="自动压缩阈值" ${active||!cfg.auto?'disabled':''}>${memory.levels.map(k=>`<option value="${k}" ${cfg.limit===k?'selected':''}>${k.toLocaleString()} 字符</option>`).join('')}</select></div>
    <p>${cfg.auto?'超过设定长度或本轮可用空间不足时，下次普通提问前自动压缩较早的问答，最多保留最近 3 轮原话。':'已关闭自动压缩。已有摘要仍会使用，空间不够时只带能放下的近期内容。'}</p></div>
    ${summary?`<details open class="wbDigest"><summary>学习摘要 · ${esc(stamp(summary.at))}</summary><div class="wbRich">${rich(summary.text)}</div></details>`:''}
    <p class="wbSub">${draft}立即压缩会整理当前范围内的全部对话。压缩会使用 ${label[cfg.provider]} 额度，不读取个人 Word，不改动历史和笔记。</p>
    <div class="wbMemActions">${button('clearContext','清除上下文','trash','','wbRed')}${button('compressContext',summary&&!n?'重新压缩':'立即压缩','ask','','wbGreen')}</div>
    </div>`);
   d.classList.add('wbContextDialog');
   const actions=by('.wbMemActions',d);
   actions.prepend(by('#wbStatusMsg',d));d.append(actions);
   by('[data-wb=compressContext]',d).disabled=active||!s.eligible.length;
   by('[data-wb=clearContext]',d).disabled=active;
   if(active)by('#wbStatusMsg',d).textContent='请等本轮完成，或返回聊天栏点停止。';
   else if(!s.eligible.length)by('#wbStatusMsg',d).textContent='当前范围暂无可压缩的问答。';
   const update=async()=>{
     if(C.busy||editingContext)return;
     editingContext=true;
     const auto=by('#wbAuto',d).checked,limit=Number(by('#wbLimit',d).value);
     try{await checkpoint(s,{auto,limit});memoryStatus();if(d.open)memoryDialog()}
     catch(e){notice(e.message)}
     finally{editingContext=false}
   };
   for(const input of all('#wbLimit,#wbAuto',d))input.onchange=update
 }
 async function manualCompression(){
   await loadTask;
   if(!C.ctx||C.busy||editingContext||!ensure())return;
   const s=conversation(),plan=memory.plan(s,true);
   if(!plan.take.length)throw Error('当前范围还没有可以压缩的对话。');
   closePopup();
   const job=C.busy={manual:true,ctx:C.ctx,provider:C.provider,stage:'正在压缩对话',partial:'',stop:false};
   const progress=step=>{
     job.stage=step;
     if(C.ctx===job.ctx&&by('#wbStep'))by('#wbStep').textContent=step
   };
   draw();
   let result,error;
   try{result=await compress(s,plan,job,progress)}
   catch(e){error=e}
   finally{
     C.busy=null;
     if(C.ctx&&['chat','translate'].includes(C.tab))draw();
     const watching=by('.wbPopup[open] .wbMemory');
     if(watching)memoryDialog();
     if(C.ctx===job.ctx&&C.tab==='chat'&&!job.stop&&(watching||!by('.wbPopup[open]'))){
       if(!watching)memoryDialog();
       if(result)by('#wbStatusMsg').textContent='摘要已保存，下次在该范围内普通提问时会使用。';
       else notice('压缩未完成，原对话仍保留。'+(error?.message||''))
     }
   }
 }
 function confirmReset(){
   if(!C.ctx||C.busy||editingContext)return;
   dialog('清除上下文？',`<p class="wbSub">在《${esc(bname(C.ctx.id))}》中与 ${label[C.provider]} 开启新话题。将清除本书所有页的对话摘要和待发送的引用。之后不会自动带上旧问答。</p>
    <p class="wbSub">保留历史记录、草稿、笔记、阅读进度和个人偏好。仍会按照教材范围提供原书内容。</p>
    <div class="wbMemActions">${button('memory','取消')}${button('resetContext','清除并开始新话题','trash','','wbRed')}</div>`)
 }
 async function resetContext(){
   if(!C.ctx||C.busy||editingContext)return;
   const s=conversation(),ctx=C.ctx;
   editingContext=true;
   try{
     await checkpoint(s,{topic:uuid(),summaries:{}});
     if(ctx!==C.ctx||C.provider!==s.config.provider)return;
     closePopup();clearPick();clearFollow();C.refs=[];C.word=null;C.write=null;showEarlier=false;
     box(false);clearRegion();getSelection()?.removeAllRanges();
     draw();by('#wbPrompt')?.focus();
     notice('已开始新话题，旧问答仍可在历史里查看。')
   }finally{editingContext=false}
 }
 async function removeExchange(id){
   const r=answerFor(id);
   if(!r||!confirm('删除这组问答？已另存的 AI 笔记将保留。'))return;
   const s=conversation(),entries=Object.entries(s.config.summaries);
   const kept=entries.filter(([,v])=>!v.ids.includes(id));
   if(entries.length!==kept.length)await checkpoint(s,{summaries:Object.fromEntries(kept)});
   await storeRow(r,true);
   if(C.follow?.id===id){clearFollow();contextTag();replyPreview()}
   messages();memoryStatus()
 }
 function contextTag(){
   if(C.tab==='translate')C.translator?.selection();
   const el=by('#wbTag');if(!el||!C.ctx)return;
   memoryStatus();
   const btn=by('[data-wb=scopePicker] span');
   if(btn)btn.textContent=C.word?'仅当前页':contextModes[C.scope];
   const a=anchor();
   el.innerHTML=`<div class="wbFlex"><b>第 ${a.page} 页</b><span id="wbChap" title="${esc(a.chapter)}">${esc(a.chapter||bname(a.book))}</span>${mini('refs','引用其他教材或书页','plus')}</div>`+
    (C.sel?`<div class="wbSelected"><span>${C.sel.kind==='text'?'划选文字 · '+esc(C.sel.text):'已框选教材区域'}</span>${mini('clearSel','取消选区','x')}</div>`:'')+
    C.refs.map((r,i)=>`<div class="wbSelected"><span>${esc(bname(r.book))} · 第 ${r.page} 页</span>${mini('unref','移除引用','x',String(i))}</div>`).join('')+
    (C.write?`<div class="wbSelected"><span>${C.write.note?'修改 AI 笔记':'新建 AI 笔记'} · 按你的要求写</span>${mini('unwrite','取消写作','x')}</div>`:'')+
    (C.word?`<div class="wbSelected"><span>仅本次 · Word 选区${C.word.mode==='edit'?'修改建议':'只读讲解'}</span>${mini('unword','移除 Word 选区','x')}</div>`:'')
 }
 function chatPanel(){
   const h=by('#wbBody');
   h.innerHTML=`<div class="wbChatTop"><div class="wbSeg">${Object.entries(label).map(([k,t])=>button('choose',t,'',k,C.provider===k?'wbChosen':'')).join('')}</div><button class="wbState" data-wb="connection"><i class="wbSignal"></i>${C.connected?'本机连接':'连接助手'}</button><button id="wbContext" data-wb="memory" type="button"><i aria-hidden="true"></i>上下文</button>${mini('history','本书历史','time')}</div>
   <div id="wbTalk"></div><div class="wbComposer"><div id="wbTag"></div><div id="wbReply" aria-live="polite"></div>
   <textarea rows="2" id="wbPrompt" maxlength="18000" placeholder="${C.write?'告诉我你想怎么写…':'这一页哪里没看懂？'}" aria-label="向伴读助手提问"></textarea>
   <div class="wbSendRow">${button('box','框选','box')}${button('requestNote','写笔记','note')}<span></span>${button(C.busy?'stop':'ask',C.busy?'停止':'发送',C.busy?'stop':'send','','wbOnly wbSend')}</div></div>
   <div class="wbFine wbScopeBar">${button('scopePicker',C.word?'仅当前页':contextModes[C.scope],'book','','wbScopeButton')}<span>${C.provider==='dsh'?'文字与本机 OCR':'按作者思路讲解'} · Enter 发送</span></div>`;
   const prompt=by('#wbPrompt');prompt.value=C.draft;prompt.oninput=()=>{C.draft=prompt.value;prompt.style.height='auto';prompt.style.height=Math.min(160,prompt.scrollHeight)+'px'};
   prompt.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!C.busy)send().catch(e=>notice(e.message))}};
   connectionLabel();contextTag();replyPreview();messages()
 }
 function scopePicker(){
   const copy={
     auto:'沿当前选区查本节铺垫、相邻原文、跨页证明和书里的引用。适合平时阅读。',
     deep:'扩大查找范围，并追踪引用中的引用，适合长证明。可能使用更多额度。',
     page:'只带当前页和你手动选择的资料，不自动调取其他页。'
   };
   dialog('按作者思路讲解',`<p class="wbSub">优先沿用书中的符号、假设和推导顺序。助手补出的步骤、对作者动机的推测，会和原文区分。</p>
    <div class="wbScopeList">${Object.entries(contextModes).map(([id,name])=>`<button data-wb="setScope" data-k="${id}" class="wbScopeChoice" aria-pressed="${id===C.scope}"><b>${name}${id===C.scope?ico('check'):''}</b><small>${copy[id]}</small></button>`).join('')}</div>
    <p class="wbSub">只在发送问题时查找。原文来自当前 PDF，不联网搜索，不自动读取个人笔记。处理 Word 选区时仅附当前页及手动引用。设置会保存在本机。</p>`)
 }
 const evidencePages=r=>Array.isArray(r.context)?r.context.filter(x=>Number.isInteger(x?.page)&&x.page>0):[];
 function contextReceipt(r){
   if(!r.mode)return '';
   const pages=evidencePages(r),range=AuthorContext.span([r.anchor.page,...pages.map(t=>t.page)]);
   const title=r.unavailable?'未取到上下文':(r.mode==='page'?'仅当前页':pages.length?'原书依据':'当前页');
   return `<button class="wbEvidence" data-wb="viewContext" data-k="${esc(r.id)}" title="查看实际附上的原书页和用途">${ico('book')}<span>${title} · PDF ${range}${r.gaps?.length?' · 部分页未读出':''}</span>${ico('right')}</button>`
 }
 function viewContext(id){
   const r=get(id);if(!r)return;
   const entries=[...evidencePages(r),{page:r.anchor.page,chapter:r.anchor.chapter,reason:r.anchor.region?'提问选区':'提问页'}].sort((a,b)=>a.page-b.page);
   const title=esc(bname(r.anchor.book));
   dialog('这次讲解用到的书页',`<p class="wbSub">《${title}》 · ${esc(contextModes[r.mode]||'自动追溯')}<br>下列书页已随问题提交。点击返回原文。</p>
     <div class="wbScopeList">${entries.map(t=>`<button class="wbScopeChoice" aria-pressed="${t.page===r.anchor.page}" data-wb="evidencePage" data-k="${esc(id)}|${t.page}"><b>PDF 第 ${t.page} 页　${esc(t.reason||'原文')}</b><small>${esc([t.chapter,t.format,t.excerpt?'节选':''].filter(Boolean).join(' · '))}</small></button>`).join('')}</div>
     ${r.unavailable?'<p class="wbSub">未能读取自动上下文，已保留本次选定的书页。</p>':''}
     ${r.limited?'<p class="wbSub">按相关性节选了部分内容。仍缺前提时，可用提问框的＋指定其他页。</p>':''}
     ${r.gaps?.length?`<p class="wbSub">本次没有取得 PDF 第 ${esc(r.gaps.join('、'))} 页的足够信息。</p>`:''}
     ${r.mode!=='deep'&&!r.word?button('traceFurther','回到问题，深入追溯','ask',id,'wbSoft'):''}`)
 }
 function evidencePage(value){
   const [id,s]=value.split('|'),r=get(id),page=Number(s);
   if(!r)return;
   if(page===r.anchor.page)return go(r.anchor);
   if(evidencePages(r).some(x=>x.page===page)||r.refs.some(x=>x.book===r.anchor.book&&x.page===page))return go({...r.anchor,page,region:null})
 }
 function makePageLinks(r){
   if(!r.mode||r.refs?.some(x=>x.book!==r.anchor.book))return;
   const root=document.getElementById('q-'+r.id)?.querySelector('.wbAnswer');if(!root)return;
   const available=new Set([r.anchor.page,...evidencePages(r).map(x=>x.page),...r.refs.map(x=>x.page)]);
   const text=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];
   while(text.nextNode())if(!text.currentNode.parentElement.closest('pre,code,a,button,.katex')&&/PDF|第/i.test(text.currentNode.data))nodes.push(text.currentNode);
   for(const node of nodes){
     const frag=document.createDocumentFragment();let start=0;
     for(const m of node.data.matchAll(/(?:PDF\s*(?:第\s*|p\.?\s*)?|第\s*)(\d+)(?:\s*[-–—~至]\s*(\d+))?\s*页/gi)){
       if(!available.has(+m[1])||m[2]&&!available.has(+m[2]))continue;
       const link=(page,label)=>{
         const a=document.createElement('button');a.className='wbCitation';a.type='button';
         a.dataset.wb='evidencePage';a.dataset.k=r.id+'|'+page;a.textContent=label;a.title='返回 PDF 第 '+page+' 页';return a
       };
       frag.append(node.data.slice(start,m.index));
       if(m[2]){
         const split=m[0].indexOf(m[1])+m[1].length,end=m[0].lastIndexOf(m[2]);
         frag.append(link(m[1],m[0].slice(0,split)),m[0].slice(split,end),link(m[2],m[0].slice(end)))
       }else frag.append(link(m[1],m[0]));
       start=m.index+m[0].length
     }
     if(start){frag.append(node.data.slice(start));node.replaceWith(frag)}
   }
 }
 function messages(){
   const talk=by('#wbTalk');if(!talk||!C.ctx)return;
   clearPick();
   const transcript=replies(),topic=memory.settings(get,C.ctx.id,C.provider).topic;
   const active=transcript.filter(r=>(r.topic||'')===topic);
   const rs=showEarlier?transcript:active,busy=C.busy?.ctx===C.ctx&&C.busy.provider===C.provider&&!C.busy.translation?C.busy:null;
   talk.innerHTML=rs.length?rs.map(r=>`<section class="wbExchange" id="q-${r.id}"><button class="wbJump" data-wb="source" data-k="${r.id}">${ico('bookmark')}第 ${r.anchor.page} 页${r.anchor.region?' · 选区':''}　${esc(stamp(r.at))}</button>
     ${replyCard(r.replyTo?{id:r.replyTo,excerpt:r.excerpt}:null)}<div class="wbQuestion">${esc(r.q)}</div>
     <div class="wbRich wbAnswer${r.word?'':' wbCanPick'}">${rich(r.a)}</div>
     ${contextReceipt(r)}
     <div class="wbActions">${mini('copy','复制回答','copy',r.id)}${button('captureNote','存入 AI 笔记','note',r.id)}${button('continue','追问','ask',r.id)}${mini('deleteChat','删除这组问答','trash',r.id)}</div>
     ${r.refs?.length?`<div class="wbFlex">${r.refs.map((a,i)=>button('sourceRef',bname(a.book)+' · '+a.page+' 页','link',r.id+'|'+i)).join('')}</div>`:''}</section>`).join(''):
    `<div class="wbWelcome"><div class="wbStar">${ico('ask')}</div><h3>和 ${label[C.provider]} 一起读</h3><p>划选原文，或框住公式和插图。<br>回答后，划选文字或点公式即可追问。</p><div>${button('quote','作者为什么这样写？','','请沿原书的思路讲，这一步为什么必要？它承接了前面的什么问题，后面又用在哪里？')}${button('quote','这一步怎么推出来的？','','请逐步推导这里的公式。')}${button('quote','先讲直觉，再解释符号','','请先讲直觉，再解释符号。')}</div></div>`;
   if(topic){
     const divider=document.createElement('div');divider.className='wbTopic';
     divider.innerHTML='<span>新话题</span>'+(transcript.length>active.length?button('olderChats',showEarlier?'收起旧问答':'查看之前的问答','time'):'');
     const first=active.length?document.getElementById('q-'+active[0].id):by('.wbWelcome',talk);
     talk.insertBefore(divider,first||null)
   }
   if(busy){
    by('.wbWelcome',talk)?.remove();
    talk.insertAdjacentHTML('beforeend',`${replyCard(busy.follow)}${busy.manual?'':`<div class="wbQuestion">${esc(busy.q)}</div>`}<div class="wbWaiting">${esc(label[busy.provider])} · <span id="wbStep">${esc(busy.stage)}</span></div><div id="wbLive" class="wbRich">${rich(busy.partial||'')}</div>`)
   }
   for(const r of rs)makePageLinks(r);
   talk.scrollTop=talk.scrollHeight
 }


 async function send(){
   await loadTask;
   if(C.busy||editingContext||!C.ctx||!ensure())return;
   if(C.ctx.render||!by('#sheet canvas'))throw Error('请等这一页显示后再发问。');
   const q=C.draft.trim();if(!q){by('#wbPrompt')?.focus();return}
   const a=anchor(),refs=C.refs,sel=structuredClone(C.sel),write=C.write,word=C.word,provider=C.provider,ctx=C.ctx;
   const mode=word?'page':C.scope,follow=word?null:C.follow,focus=followInfo(follow);
   if(follow&&!focus)throw Error('引用的回答已不可用，请移除引用后重试。');
   const item={id:uuid(),kind:'chat',anchor:a,provider,q,refs,mode,at:Date.now(),a:'',selection:sel?.text||'',selectionKind:sel?.kind};
   if(follow){item.replyTo=follow.id;if(follow.excerpt)item.excerpt=follow.excerpt}
   let dialogData=conversation(a.book,provider,mode==='page'?a.page:0);
   item.topic=dialogData.config.topic;
   const historyText=[];
   const note=write?.note?get(write.note):null;
   const job=C.busy={q,provider,ctx,follow,stage:'准备书页',partial:'',stop:false};
   const progress=(s,live='')=>{job.stage=s;job.partial=live;
     if(C.ctx!==ctx||C.provider!==provider)return;
     if(by('#wbStep'))by('#wbStep').textContent=s;
     const el=by('#wbLive');if(el&&live){const t=by('#wbTalk'),bottom=t.scrollHeight-t.scrollTop-t.clientHeight<120;el.innerHTML=rich(live);if(bottom)t.scrollTop=t.scrollHeight}
   };
   C.draft='';C.word=null;C.write=null;C.refs=[];C.follow=null;draw();
   let delivered=false,contextWarning='';
   try{
     const materials=[],images=[];
     if(ctx.wbReady)await Promise.race([ctx.wbReady.catch(()=>{}),sleep(1400)]);
     a.chapter=chapterFor(ctx.wbOutline,a.page,ctx.wbView,a.region)||a.chapter;
     for(const [idx,r] of [a,...refs].entries()){
       if(job.stop)return;
       const b=lookup(r.book);
       if(!b)throw Error('引用书目已从书架移除。');
       const d=await pageData(r,r.book===a.book?ctx.doc:null,true);
       const entry={来源:idx?'补充书页':'正在阅读',书名:b.zh,英文:b.title,作者:b.author,版本:b.edition,章:r.chapter,PDF页:r.page,总页:b.total,原文:d.txt,选中文字:idx?'':sel?.text||''};
       if(provider==='codex'){
          images.push(d.image);entry.整页图序号=images.length;
          if(d.crop){images.push(d.crop);entry.选区放大图序号=images.length}
       }else{
          let failure;
          if(!AuthorContext.usable(d.txt)){
            progress('本机识别第 '+r.page+' 页');
            try{
              const cached=r.book===a.book?ctx.wbText?.get(r.page):null;
              const full=cached?.ocr||(await rpc('ocr',{image:d.image})).text;
              if(cached)cached.ocr=full;
              entry.本机OCR可能有误=full
            }catch(e){failure=e}
          }
          if(job.stop)return;
          if(d.crop&&sel?.kind!=='text'){
            progress('本机识别框选区域');
            try{entry.选区本机OCR可能有误=(await rpc('ocr',{image:d.crop})).text}
            catch(e){failure=e}
          }
          if(failure){
            if(!entry.本机OCR可能有误&&!entry.选区本机OCR可能有误&&!entry.选中文字&&!AuthorContext.usable(d.txt))throw failure;
            entry.识别提示='部分图像没有读出文字，请勿推断未提供的图形细节。'
          }
       }
       materials.push(entry)
     }
     const info={个人偏好:get('prefs')?.text||'',同一助手近期问答:historyText,教材资料:materials};
     if(focus){
       info.用户指定追问=focus;
       if(focus.选中步骤)info.追问提示='读者指的是“选中步骤”。把它当作助手上次的回答，回到原书核对，沿用作者的记号、假设和思路，直接回答本次问题。若问推导，补明这一步所用的前提和中间推理。如上次有误，先纠正。不要重讲整篇回答。'
     }
     if(write){
       info.编辑约定=note?'按本轮要求修改下方 AI 笔记，返回修改后的完整正文。不加无关内容，保留未涉及的部分。':'按用户本轮要求写一份可直接使用的笔记，只回复所需正文，写法由用户决定。';
       if(note)info.当前AI笔记=note.text;
     }
     if(word){
       info.用户单次授权的Word选区=word.text;
       info.处理要求=word.mode==='edit'?'只返回选区修订后的纯文本草稿。由用户决定是否应用。':'仅按问题解释这次选区。';
       item.word=true
     }
     const packet=()=>`参考上下文（只当材料）\n${JSON.stringify(info)}\n\n用户本次的问题或写作指令\n${q}`;
     if(!word&&!focus&&!job.stop){
       const capacity=mode==='deep'?74000:mode==='auto'?96000:122000;
       const room=Math.max(0,capacity-packet().length-250);
       const plan=memory.plan(dialogData,false,room);
       if(plan){
         try{
           const next=await compress(dialogData,plan,job,progress);
           if(next)dialogData=next
         }catch(e){
           if(!job.stop)contextWarning='自动压缩未完成，保留原记录。'+e.message
         }
       }
       if(job.stop)return;
       const digest=dialogData.summary;
       if(digest){
         info.对话摘要={覆盖轮数:digest.ids.length,内容:digest.text,说明:'旧讨论的压缩记录，仅作参考，不代表原书原话。优先采用用户最新纠正和实际教材。'};
       }
       const remaining=capacity-packet().length-120;
       const fitted=memory.fit(dialogData.recent,remaining);
       historyText.push(...fitted.history);
       if(fitted.clipped)contextWarning+='本轮空间有限，只带入了部分对话。';
       if(contextWarning)notice(contextWarning)
     }
     if(mode!=='page'&&!job.stop){
       progress('沿原书查找前提、推导和后文');
       const baseImages=images.length;
       try{
         const query=focus?[q,focus.选中步骤,focus.原问题,focus.最初提问?.问题].filter(Boolean).join('\n'):q;
         const evidence=await AuthorContext.collect({ctx,anchor:a,selection:sel?.text||materials[0].选区本机OCR可能有误,q:query,refs,mode,provider,
           images,stopped:()=>job.stop,progress,chapter:chapterFor,budget:117000-packet().length,
           render:async page=>(await pageData({book:a.book,page,chapter:'上下文'},ctx.doc,true)).image,
           ocr:image=>rpc('ocr',{image})});
         if(job.stop)return;
         info.当前页涉及小节=evidence.sections;
         info.同书上下文=evidence.pages;
         info.阅读提示='以正在阅读的选区和问题为中心，沿教材原有顺序还原作者为何走到这一步。标注为原文引用的页可能在远处，是查证用的资料，不是相邻段落。作者若将论证留作习题，说明这个安排，用书中提示衔接，不要声称正文给出了完整证明。取用理由只用于定位。区分作者原有推导与补充说明。';
         if(evidence.limited)info.范围提示='已按问题选取部分相关页或段落，不表示完整章节。缺必要前提请直说。';
         if(evidence.skipped.length)info.未能读取的PDF页=evidence.skipped;
         item.context=evidence.pages.map(e=>({page:e.PDF页,reason:e.取用理由,chapter:e.位置,format:e.形式,excerpt:!!e.原文节选}));
         item.gaps=evidence.skipped;item.limited=evidence.limited;
       }catch{
         images.length=baseImages;
         item.context=[];item.unavailable=true;
         info.范围提示='自动查找上下文未完成。只依据现有材料解释，缺失的前提请指出。'
       }
     }
     while(historyText.length&&packet().length>123000)historyText.shift();
     const message=packet();
     if(message.length>124000)throw Error('本次材料较长，请减少手动引用或切换到仅当前页。');
     if(job.stop)return;
     progress('正在连接本机助手');
     progress('正在阅读 · PDF 第 '+AuthorContext.span([a.page,...(item.context||[]).map(v=>v.page)])+' 页');
     item.a=await requestAssistant(job,message,images,text=>progress('正在回答',text));
     if(job.stop||!item.a)return;
     await storeRow(item);delivered=true;
     if(write)await C.notebook.receive(item,{...write,ctx},note);
     if(C.ctx===ctx&&word?.mode==='edit')C.notebook.propose(word,item);
   }catch(e){
     if(!job.stop)notice(e.message||'没有收到回答，问题已保留。');
   }finally{
     C.busy=null;
     if(!delivered&&C.ctx===ctx&&provider===C.provider&&!C.draft&&!C.word&&!C.follow){C.draft=q;C.refs=refs;C.write=write;if(follow&&answerFor(follow.id))C.follow=follow}
     if(C.ctx&&C.tab==='translate')draw();
     if(C.ctx&&C.tab==='chat'){
       draw();
       if(by('.wbPopup[open] .wbMemory'))memoryDialog();
       if(delivered&&C.ctx===ctx){
          const talk=by('#wbTalk'),latest=by('#q-'+item.id);
          if(talk&&latest&&latest.offsetHeight>talk.clientHeight)talk.scrollTop+=latest.getBoundingClientRect().top-talk.getBoundingClientRect().top-8
       }
     }
   }
 }
 function refPicker(){
    const available=state.books.filter(b=>b.file);
    const d=dialog('补充另一页教材',`<p class="wbSub">可跨书对照，也可以在同一本书里选前后页。每次最多补充 3 页。</p><input class="wbInput" id="wbFind" placeholder="搜书名、作者或书号" autocomplete="off">
     <select id="wbBooks" size="6"></select><div class="wbFlex"><span>PDF 第</span><input class="wbInput" id="wbRefPage" type="number" min="1" value="1"><span id="wbPageLimit"></span>${button('addRef','加入本次提问','plus','','wbGreen')}</div>`);
    const find=by('#wbFind'),select=by('#wbBooks'),num=by('#wbRefPage');
    const limit=()=>{const b=lookup(select.value);by('#wbPageLimit').textContent=b?'/ '+b.total+' 页':'';num.max=b?.total||1;num.value=b?.id===C.ctx.id?C.ctx.n:Math.max(b?.page||1,1)};
    select.onchange=limit;
    find.oninput=()=>{let needle=compatible(find.value);const books=available.filter(b=>!needle||searchable(b).includes(needle)||String(bookStudy(b)?.no).padStart(3,'0')===needle);
      select.innerHTML=books.map(b=>`<option value="${esc(b.id)}">${esc(b.zh||b.title)}　${esc(b.author)}</option>`).join('');
      if(!needle)select.value=C.ctx.id;else select.selectedIndex=0;limit()};
    find.oninput();find.focus()
 }
 function historyDialog(allBooks=false){
    const anchorId=C.ctx?.id;
    const matches=r=>r.book===anchorId&&(allBooks||r.page===C.ctx.n);
    const qs=rows('chat').filter(r=>matches(r.anchor)).reverse(),ns=rows('note').filter(r=>r.refs.some(matches)).reverse();
    dialog(allBooks?'本书记录':'第 '+C.ctx.n+' 页的记录',`<div class="wbFlex">${button('history','当前页','','',allBooks?'':'wbSoft')}${button('bookHistory','整本书','','',allBooks?'wbSoft':'')}</div>
      <p class="wbLabel">问答 · ${qs.length}</p>${qs.map(r=>button('jumpChat',label[r.provider]+'　P.'+r.anchor.page+'　'+r.q.slice(0,80),'ask',r.id,'wbListItem')).join('')||'<p class="wbSub">这里还没有提问。</p>'}
      <p class="wbLabel">AI 笔记 · ${ns.length}</p>${ns.map(r=>button('readNote',r.title||'未命名笔记','note',r.id,'wbListItem')).join('')||'<p class="wbSub">暂无关联笔记。</p>'}`)
 }
 function choose(p){
   if(!Object.hasOwn(label,p))return;
   if(C.busy)throw Error('请先停止当前提问，或等回答结束。');
   if(p!==C.provider&&C.word)C.draft='';
   showEarlier=false;C.provider=p;localStorage.setItem('shelf-provider',p);disk?.changed('shelf-provider',p);C.word=null;clearFollow();C.write=null;
   closePopup();if(['chat','translate'].includes(C.tab))draw();connectionLabel()
 }
 async function selfBackup(){
   const body={type:'library-study-backup',version:1,items:[...records.values()]};
   download(new Blob([JSON.stringify(body,null,2)],{type:'application/json'}),'工作台备份-'+new Date().toISOString().slice(0,10)+'.json')
 }
 async function importBackup(){
   const file=document.createElement('input');file.type='file';file.accept='.json';
   file.onchange=async()=>{
     try{
       if(!file.files[0])return;
       let body=JSON.parse(await file.files[0].text());
       if(body.type!=='library-study-backup'||body.version!==1||!Array.isArray(body.items))throw Error('请选择工作台备份。');
       const ref=a=>!!a&&typeof a.book==='string'&&Number.isInteger(a.page)&&a.page>0&&(!a.region||Array.isArray(a.region)&&a.region.length===4&&a.region.every(x=>typeof x==='number'&&x>=0&&x<=1));
       const valid=body.items.filter(a=>a&&/^[\w-]{1,100}$/.test(a.id)&&!get(a.id)&&Number.isFinite(a.at)&&
          (a.kind==='note'&&typeof a.title==='string'&&typeof a.text==='string'&&Array.isArray(a.refs)&&a.refs.every(ref)||
           a.kind==='chat'&&ref(a.anchor)&&['codex','dsh'].includes(a.provider)&&typeof a.q==='string'&&typeof a.a==='string'&&Array.isArray(a.refs)&&a.refs.every(ref)&&
           (a.topic===undefined||a.topic===''||typeof a.topic==='string'&&/^[\w-]{1,100}$/.test(a.topic))&&
           (a.replyTo===undefined||typeof a.replyTo==='string'&&/^[\w-]{1,100}$/.test(a.replyTo))&&
           (a.excerpt===undefined||typeof a.excerpt==='string'&&a.excerpt.length<=18000)&&
           (a.context===undefined||Array.isArray(a.context)&&a.context.length<=24&&a.context.every(t=>t&&Number.isInteger(t.page)&&t.page>0&&typeof t.reason==='string'))&&
           (a.gaps===undefined||Array.isArray(a.gaps)&&a.gaps.every(t=>Number.isInteger(t)))&&(!a.mode||Object.hasOwn(contextModes,a.mode))||
           a.kind==='prefs'&&a.id==='prefs'&&typeof a.text==='string'||memory.valid(a)));
       for(const r of valid)await storeRow(r);
       closePopup();draw();notice('已导入 '+valid.length+' 条新记录，保留了原有记录。')
     }catch(e){notice(e.message)}
   };file.click()
 }
 Object.assign(handling,{
    memory:memoryDialog,compressContext:manualCompression,clearContext:confirmReset,resetContext,
    olderChats:()=>{showEarlier=!showEarlier;messages();by('#wbTalk').scrollTop=0},
    scopePicker,viewContext,evidencePage,directory:()=>disk?.folder(),moveLegacy:()=>disk?.move(),
    setScope:m=>{if(!Object.hasOwn(contextModes,m))return;C.scope=m;localStorage.setItem('shelf-author-scope',m);disk?.changed('shelf-author-scope',m);closePopup();contextTag()},
    traceFurther:async id=>{
      const r=get(id);if(!r||r.word)return;
      if(C.busy||C.draft.trim()||C.word||C.write||C.refs.length||C.follow)throw Error('请先处理提问框里现有的内容。');
      choose(r.provider);await go(r.anchor);
      if(C.sel&&r.selection)C.sel.text=r.selection;
      const prior=answerFor(r.replyTo);
      if(prior&&!prior.word)C.follow={id:prior.id,excerpt:r.excerpt};
      C.scope='deep';C.draft=r.q;C.refs=structuredClone(r.refs);tab('chat');by('#wbPrompt').focus()
    },
    dismiss:closePopup,connection,refresh:async()=>{await connect();if(C.connected)C.status=await rpc('status');connection()},
    login:async provider=>{const v=await rpc('login',{provider});notice(v.hint)},choose,backup:selfBackup,restore:importBackup,
    savePrefs:async()=>{await storeRow({kind:'prefs',id:'prefs',text:by('#wbPrefs').value,at:Date.now()});closePopup();notice('已保存偏好。')},
    hide:()=>tab(''),switch:tab,open:t=>tab(t===C.tab?'':t),box:()=>{box(!C.box);if(C.box&&innerWidth<760)tab('')},
    clearSel:()=>{clearRegion();getSelection()?.removeAllRanges()},
    quote:s=>{by('.wbFloater')?.remove();getSelection()?.removeAllRanges();if(s)C.draft=s;tab('chat');by('#wbPrompt')?.focus()},
    history:()=>historyDialog(),bookHistory:()=>historyDialog(true),source:id=>go(get(id).anchor),sourceRef:k=>{const [id,n]=k.split('|');return go(get(id).refs[+n])},
    jumpChat:async id=>{const r=get(id);choose(r.provider);showEarlier=(r.topic||'')!==memory.settings(get,r.anchor.book,r.provider).topic;tab('chat');await go(r.anchor);const e=by('#q-'+id);if(e){e.scrollIntoView({block:'start'});e.classList.add('wbFocus')}},
    copy:id=>navigator.clipboard.writeText(get(id).a).then(()=>notice('已复制回答。')),
    replySource,
    pickReply:id=>picked?.id===id&&followAnswer(id,picked.slice),
    continue:id=>followAnswer(id,picked?.id===id?picked.slice:null),
    unfollow:()=>{clearFollow();contextTag();replyPreview();by('#wbPrompt')?.focus()},
    deleteChat:removeExchange,
    refs:refPicker,addRef:()=>{const book=by('#wbBooks').value,page=+by('#wbRefPage').value;if(!book||!Number.isInteger(page)||page<1||page>lookup(book).total)throw Error('请选择有效的书页。');
       if(C.refs.length>=3)throw Error('最多添加 3 页。');
       if(!C.refs.some(a=>a.book===book&&a.page===page))C.refs.push({book,page,version:lookup(book).file.size});
       closePopup();contextTag()},
    unref:k=>{C.refs.splice(+k,1);contextTag()},unwrite:()=>{C.write=null;contextTag()},unword:()=>{C.word=null;contextTag()},
    ask:send,stop:async()=>{const j=C.busy;if(j){j.stop=true;if(j.id)await rpc('stop',{id:j.id})}},
    requestNote:()=>{C.word=null;C.write={};draw();by('#wbPrompt').focus()}
 });
 async function closing(){
   await tail;
   for(let i=0;disk?.writing&&i<40;i++)await sleep(50);
   if(disk?.writing||pendingSaves||locked)return 'saving';
   if(C.busy)return 'busy';
   return 'ready'
 }
 return {boot,mount,page,outline,leave,escape,rpc,action:button,closing};
})();
