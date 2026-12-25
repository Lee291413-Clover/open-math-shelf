'use strict';
// Use only the open PDF. Text cache is in memory and is released with the reader.
globalThis.AuthorContext=(()=>{
 const tidy=s=>s.replace(/([A-Za-z])-\s*\n\s*(?=[a-z])/g,'$1').replace(/[ \t]+/g,' ').trim();
 const usable=s=>(s.match(/[\p{L}\p{N}]/gu)||[]).length>=40;
 const bound=(n,l,r)=>Math.max(l,Math.min(r,n));
 const endsSection=/(?:^|\/)\s*(?:\d+\.?\s*)?(?:exercises?|problems?|references|bibliography|index|solutions?|习题|练习|参考文献|索引|答案)\b/i;
 const proofStart=/(?:^|[.。!?\n:：]\s*)(?:proof(?:\s+of\b[^\n:]{0,55})?\b|证明(?:如下)?[。．.：:\s]|证[。．.：:])/gi;
 const proofEnd=/[□∎◼▢❑]|(?:Q\.?\s*E\.?\s*D\.?)(?=\s|$)|(?:completes?|concludes?|ends?) (?:our|the|this) proof|证毕|证完|得证|证明完毕/gi;
 const statement=/(?:^|\n|[。.!?]\s+)\s*(?:theorem|proposition|lemma|corollary|定理|命题|引理|推论)\s*\d/gi;
 const lastIndex=(s,rx)=>[...s.matchAll(rx)].at(-1)?.index??-1;
 const continuation=(left,right)=>{
   const a=left.replace(/\s*\d{1,4}\s*$/,'').trimEnd();
   const b=right.replace(/^[^\n]{0,85}\d{1,4}\s*\n/,'').trimStart();
   if(!a||!b||/^(?:chapter|exercises?|problem\s*\d|第.{1,6}[章节]|习题)\b/i.test(b))return false;
   return (!/[.?!。？！…□∎]\s*$/.test(a)&&/^[a-z\u3400-\u9fff=(（,，]/.test(b))||
      /^(?:hence\b|therefore\b|thus\b|consequently\b|it follows\b|which\b|where\b|因此|所以|由此|可见|从而|于是|其中|故)/i.test(b)
 };
 function isBreak(t){return endsSection.test(t)||/(?:习题|练习|参考文献|索引|答案)\s*$/.test(t)}
 function point(view,y){return y==null||!view?0:bound((view[3]-y)/(view[3]-view[1]),0,1)}
 // Limit retained data even after many separate questions in a very long book.
 async function read(ctx,n){
   const cache=ctx.wbText??=new Map();
   if(cache.has(n))return cache.get(n);
   const pg=await ctx.doc.getPage(n);
   const c=await pg.getTextContent().catch(()=>({items:[]})),lines=[];
   let text='';
   for(const x of c.items){
     if(typeof x.str!=='string')continue;
     const y=point(pg.view,x.transform?.[5]);
     if(!lines.length||Math.abs(y-lines.at(-1).y)>.009)lines.push({y,at:text.length});
     text+=x.str+(x.hasEOL?'\n':' ');
     if(text.length>=36000)break
   }
   const out={text,lines,view:pg.view};
   if(cache.size>=46)cache.delete(cache.keys().next().value);
   cache.set(n,out);return out
 }
 function atHeight(p,y){
   if(!p.lines.length)return 0;
   return p.lines.reduce((a,b)=>Math.abs(a.y-y)<=Math.abs(b.y-y)?a:b).at
 }
 // Explicit, numbered in-book references. Look for the statement, not every mention.
 const types=[
  ['公式',String.raw`(?:equations?|eqs?\.?|公式|方程|等式|式)`],
  ['定理',String.raw`(?:theorem|thm\.?|定理)`],
  ['引理',String.raw`(?:lemma|lem\.?|引理)`],
  ['命题',String.raw`(?:proposition|prop\.?|命题)`],
  ['推论',String.raw`(?:corollary|cor\.?|推论)`],
  ['定义',String.raw`(?:definition|def\.?|定义)`],
  ['图',String.raw`(?:figure|fig\.?|图)`],
  ['习题',String.raw`(?:exercise|习题|练习)`],
  ['例',String.raw`(?:example|例题|例)`],
  ['小节',String.raw`(?:section|sec\.?|节|\u00a7)`]
 ];
 const num=String.raw`(\d{1,4}(?:[.．]\d{1,4}){0,4}[a-z]?)(?![\d.．]\d)`;
 function targets(s){
   const ids=new Map();
   s=s.normalize('NFKC');
   for(const [type,prefix] of types){
     const re=new RegExp('(?:^|[^a-z])'+prefix+'\\s*[(]?\\s*'+num,'gi');
     for(const m of s.matchAll(re))ids.set(type+m[1],{type,prefix,id:m[1]});
   }
   for(const m of s.matchAll(/(?:由|见|代入|结合|from|using|by)\s*\((\d+(?:\.\d+){0,3})\)/gi)){
     ids.set('公式'+m[1],{type:'公式',id:m[1]})
   }
   return [...ids.values()]
 }
 function locate(s,t){
   const id=t.id.replaceAll('.','[.．]');
   const re=t.type==='公式'?
     new RegExp('[(（]\\s*'+id+'\\s*[)）](?=\\s*(?:\\n|$))','i'):
     new RegExp('(?:^|\\n|[。.!?]\\s+)\\s*'+t.prefix+'\\s*[(（]?'+id+'(?![.．]?\\d)','i');
   return s.search(re)
 }
 function linkLabel(id){
   const [tag,...rest]=typeof id==='string'?id.split('.'):[];
   const map={section:'小节',subsection:'小节',subsubsection:'小节',theorem:'定理',lemma:'引理',definition:'定义',
      proposition:'命题',figure:'图',exercise:'习题',footnote:'脚注',Hfootnote:'脚注',equation:'公式',table:'表'};
   if(!map[tag])return '原文引用';
   const label=rest.join('.');
   // Many LaTeX PDF destinations include hidden counters. Never invent a printed number from them.
   return map[tag]+(tag.endsWith('section')&&/^\d+(\.\d+){0,4}$/.test(label)?' '+label:'')
 }
 async function cited(ctx,a,scope,deep,stopped){
   const pg=await ctx.doc.getPage(a.page),out=[];
   const y=a.region?.[1]??0,z=a.region?y+a.region[3]:1;
   if(!a.region&&/(?:index|bibliography|references|contents|索引|目录|参考文献)\s*$/i.test(scope.current?.t||''))return [];
   const anns=await pg.getAnnotations({intent:'display'}).catch(()=>[]);
   for(const x of anns){
     if(!x.dest||x.url||!x.rect||typeof x.dest==='string'&&/^(?:cite|bib|index|refere?nce|toc)[.:_-]/i.test(x.dest))continue;
     const at=point(pg.view,(x.rect[1]+x.rect[3])/2),gap=Math.max(y-at,at-z,0);
     if(a.region&&(gap>(deep?.21:.125)||at<scope.top-.012||at>scope.bottom+.012))continue;
     out.push({key:x.dest,gap,label:linkLabel(x.dest)})
   }
   out.sort((a,b)=>a.gap-b.gap);
   const seen=new Set(),found=[];
   for(const item of out.slice(0,24)){
     if(stopped())break;
     try{
       const d=typeof item.key==='string'?await ctx.doc.getDestination(item.key):item.key;
       if(!Array.isArray(d)||d[0]==null)continue;
       const n=1+(Number.isInteger(d[0])?d[0]:await ctx.doc.getPageIndex(d[0]));
       if(n===a.page||seen.has(n)||n<1||n>ctx.doc.numPages)continue;
       seen.add(n);
       found.push({n,label:item.label,y:d[1]?.name==='XYZ'?d[3]:d[1]?.name==='FitH'?d[2]:null});
       if(found.length>=(deep?6:4))break
     }catch{/* A malformed internal destination must not prevent reading the surrounding text. */}
   }
   return found
 }
 function section(parts,a,view){
   const n=a.page,y=a.region?a.region[1]+a.region[3]/2:.5;
   const start=parts.findLastIndex(v=>v.n<n||(v.n===n&&point(view,v.y)<=y));
   const current=parts[start],next=parts[start+1];
   const top=current?.n===n?point(view,current.y):0;
   const bottom=next?.n===n?point(view,next.y):1;
   const parent=current&&parts.slice(0,start).findLast(v=>v.depth<current.depth);
   const stop=parts.slice(start+1).find(v=>v.depth<=(parent?.depth??current?.depth));
   return {start,current,next,parent,stop,top,bottom}
 }
 function fragment(p,limit,focus){
   const raw=p.text;
   if(raw.length<=limit)return {text:tidy(raw),short:false};
   const n=bound(Math.floor(focus-limit*.43),0,raw.length-limit),end=n+limit;
   return {text:(n?'[…] ':'')+tidy(raw.slice(n,end))+(end<raw.length?' […]':''),short:true}
 }
 function exercisePart(src,focus,cap){
   const labels=[...src.text.matchAll(/(?:^|\n|\s)(?:exercise|习题|练习)\s*[\d一二三四五六七八九十]+(?:[.．]\d+)*/gi)];
   if(!labels.length)return null;
   const label=labels.reduce((a,b)=>Math.abs(a.index-focus)<Math.abs(b.index-focus)?a:b);
   if(Math.abs(label.index-focus)>800)return null;
   const j=labels.indexOf(label),end=labels[j+1]?.index??src.text.length;
   if(end-label.index<35)return null;
   return {text:tidy(src.text.slice(label.index,Math.min(end,label.index+cap))),short:true}
 }
 function span(pages){
   const sorted=[...new Set(pages)].sort((a,b)=>a-b),out=[];
   for(let i=0;i<sorted.length;i++){
     const start=sorted[i];
     while(sorted[i+1]===sorted[i]+1)i++;
     out.push(start===sorted[i]?String(start):start+'–'+sorted[i])
   }
   return out.join('、')
 }

 async function collect({ctx,anchor:a,selection,q,refs,mode,provider,images,stopped,progress,render,ocr,chapter,budget}){
   const deep=mode==='deep',n=a.page,total=ctx.doc.numPages,parts=ctx.wbOutline||[];
   const limit=deep?15:8,reach=deep?22:10,capacity=Math.max(0,Math.min(deep?41000:21200,budget));
   const manual=new Set(refs.filter(r=>r.book===a.book).map(r=>r.page));
   const pending=new Map(),gaps=new Set();
   const get=async i=>{
     if(i<1||i>total||stopped())return null;
     try{return await read(ctx,i)}catch{ return null }
   };
   const mark=(i,rank,why,extra={})=>{
     if(!Number.isInteger(i)||i<1||i>total||i===n||manual.has(i))return;
     const old=pending.get(i);
     if(!old||old.rank<rank)pending.set(i,{...old,n:i,rank,why,...extra});
     else if(extra.link){Object.assign(old,extra);old.why+=' · '+why}
   };
   const current=await get(n)||{view:ctx.wbView,lines:[],text:''};
   const sectionHere=section(parts,a,current.view);
   const {current:head,next,parent,stop,top,bottom}=sectionHere;
   const minY=a.region?a.region[1]:0,maxY=a.region?minY+a.region[3]:1;
   const selectedLines=current.lines.map((x,i)=>x.y>=Math.max(0,minY-.105,top-.015)&&x.y<=Math.min(1,maxY+.105,bottom+.015)?
      current.text.slice(x.at,current.lines[i+1]?.at):'').join(' ');
   const focusText=a.region?(selection||'')+'\n'+selectedLines:(current.ocr||current.text);
   const interest=targets(q+'\n'+focusText).slice(0,deep?10:5);
   const center=atHeight(current,(minY+maxY)/2);
   const sections=[...new Set([chapter(parts,n,current.view,[0,minY,1,0]),
     ...parts.filter(p=>p.n===n&&point(current.view,p.y)>=minY&&point(current.view,p.y)<=maxY).map(p=>p.t)].filter(Boolean))];
   mark(n-1,126,'衔接上文');mark(n+1,125,'衔接下文');
   const linked=await cited(ctx,a,sectionHere,deep,stopped).catch(()=>[]);
   for(const [idx,x] of linked.entries())mark(x.n,119-idx,'原文引用'+(x.label==='原文引用'?'':' · '+x.label),{link:true,dest:x.y});
   if(deep&&!stopped()){
     // At most two supporting destinations one step farther along the same argument.
     const known=new Set([n,n-1,n+1,...manual,...linked.map(x=>x.n)]);
     let extra=0;
     for(const first of linked.slice(0,2)){
       if(extra>=2||stopped())break;
       const p=await get(first.n);if(!p)continue;
       const y=first.y==null?.5:point(p.view,first.y);
       const source={page:first.n,region:[0,Math.max(0,y-.04),1,.25]};
       const inner=await cited(ctx,source,section(parts,source,p.view),false,stopped).catch(()=>[]);
       for(const x of inner){
         if(known.has(x.n)||/脚注|习题/.test(x.label))continue;
         mark(x.n,89,'第 '+first.n+' 页引用的'+(x.label==='原文引用'?'资料':x.label),{link:true,dest:x.y});
         known.add(x.n);extra++;break
       }
     }
   }
   // Keep both the local subsection and the point where its parent introduces the problem.
   const scopeStart=head?.n??n,scopeEnd=next?.n??n;
   const rootStart=parent?.n??scopeStart,rootEnd=stop?.n??scopeEnd;
   if(head&&!isBreak(head.t)){
     if(n-scopeStart<=reach*2)mark(scopeStart,99,'本节开头',{dest:head.y});
     if(parent&&n-rootStart<=reach&&rootStart<scopeStart)mark(rootStart,84,'本节问题的引入',{dest:parent.y});
     for(let i=1;i<=(deep?7:4);i++){
       if(n-i>=scopeStart)mark(n-i,94-i,'同节上文');
       else if(n-i>=rootStart&&parent?.depth>=1)mark(n-i,76-i,'前面的铺垫');
       if(n+i<scopeEnd||n+i===scopeEnd&&!isBreak(next.t)&&next.y!=null)mark(n+i,92-i,'同节下文');
       else if(parent?.depth>=1&&n+i<rootEnd&&!parts.some(t=>t.n>n&&t.n<=n+i&&isBreak(t.t)))mark(n+i,73-i,'后续推演')
     }
   }
   // Follow a proof across page breaks even when the PDF has no bookmarks.
   let start=null,end=null,prior=current.text.slice(0,center),after=current.text.slice(center);
   if(!a.region)prior=current.text;
   const lastOpen=lastIndex(prior,proofStart),lastEnd=lastIndex(prior,proofEnd);
   const seek=lastEnd<0||lastEnd<lastOpen;
   if(lastOpen>lastEnd){start=n;after=current.text.slice(lastOpen)}
   const proofQuery=/(证[明法]|推导|论证|引理|定理|prove|proof|lemma|theorem|deriv)/i.test(q+' '+focusText.slice(0,250));
   const scan=!usable(current.text);
   const range=scan?deep?4:2:deep?12:5;
   const previous=new Map([[n,current]]);
   for(let i=n-1;i>=Math.max(n-reach,1)&&!stopped();i--){
     if(start!=null||!seek||i<n-range&&!proofQuery)break;
     const p=await get(i);
     if(!p)break;
     previous.set(i,p);
     const open=lastIndex(p.text,proofStart),close=lastIndex(p.text,proofEnd);
     if(open>close){start=i;break}
     if(close>=0||isBreak(chapter(parts,i,p.view,null))&&!isBreak(head?.t||''))break;
     if(!scan&&i<rootStart-1&&head&&!(proofQuery&&i>=n-range))break
   }
   if(start!=null){
     const open=start===n?lastOpen:lastIndex(previous.get(start).text,proofStart);
     const before=previous.get(start).text.slice(0,open);
     if(lastIndex(before,statement)<0&&open<650)mark(start-1,104,'证明前的命题');
     if(lastIndex(after,proofEnd)>=0)end=n;
     for(let i=n+1;end==null&&i<=Math.min(total,n+reach)&&!stopped();i++){
       const p=await get(i);if(!p)break;
       const close=p.text.search(proofEnd),newStart=p.text.search(statement);
       if(close>=0){end=i;break}
       if(newStart>=0||parts.some(t=>t.n===i&&t.depth<=(head?.depth??-1))){end=i;break}
       if(!proofQuery&&i>=n+range)break
     }
     mark(start,112,'证明起点',{at:open});
     if(end)mark(end,108,'证明收束处',{at:Math.max(0,(await get(end))?.text.search(proofEnd)??0)});
     for(let i=start;i<=(end||Math.min(n+(deep?6:3),total));i++)mark(i,102-Math.abs(i-n),'跨页推导')
   }
   // Follow explicit numbers in unlinked books. Only search a bounded local area.
   const wanted=interest.filter(t=>locate(current.text,t)<0&&!linked.some(x=>x.label===t.type+' '+t.id));
   const explicit=targets(q);
   const searchCap=deep?28:12;
   // Numbered bookmarks can lead far beyond the local search range, without opening the intervening pages.
   for(let j=wanted.length-1;j>=0;j--){
     const t=wanted[j];
     const re=t.type==='小节'
        ?new RegExp('^(?:(?:section|第)\\s*)?'+t.id.replaceAll('.','[.．]')+'(?![.．]?\\d)(?:\\s|[章节.:：]|$)','i')
        :null;
     const heading=parts.find(p=>{
       const text=p.t.split(' / ').at(-1).normalize('NFKC').trim();
       return re?re.test(text):locate(text,t)===0
     });
     if(heading){
       mark(heading.n,111,'目录定位 · '+t.type+' '+t.id,{dest:heading.y});
       wanted.splice(j,1)
     }
   }
   for(let dist=1;dist<=searchCap&&wanted.length&&!stopped();dist++){
     for(const i of [n-dist,n+dist]){
       if(i<1||i>total||scan&&dist>range)continue;
       const p=await get(i);if(!p)continue;
       for(let j=wanted.length-1;j>=0;j--){
         const t=wanted[j],at=locate(p.ocr||p.text,t);
         if(at<0)continue;
         const name=t.type+' '+t.id;
         const deliberate=explicit.some(v=>v.type===t.type&&v.id===t.id);
         mark(i,deliberate?123:110,(deliberate?'提问提到的':'文中提到的')+name,{at});
         wanted.splice(j,1)
       }
     }
   }
   // A continuation can cross headings. Stop at exercises or a clear unrelated chapter.
   for(const dir of [-1,1]){
     let prev=current;
     for(let dist=1;dist<=(deep?6:3)&&!stopped();dist++){
       const i=n+dir*dist,p=await get(i);if(!p)break;
       if(dist>1&&parts.some(t=>t.n===i&&isBreak(t.t)))break;
       const continued=dir<0?continuation(p.text,prev.text):continuation(prev.text,p.text);
       if(dist>1){
         if(continued)mark(i,82-dist,'跨页衔接');
         else if(scan&&dist<=(deep?3:2))mark(i,80-dist,'相邻扫描页');
         else if(!head&&dist<=(deep?4:2))mark(i,64-dist,'附近原文');
         else if(!pending.has(i))break
       }
       prev=p
     }
   }
   // If a later section reuses the same numbered equation or definition, include that application.
   if(interest.length&&!scan){
     for(let i=n+2;i<=Math.min(n+(deep?9:4),total)&&!stopped();i++){
       if(parts.some(t=>t.n===i&&isBreak(t.t)))break;
       const p=await get(i);if(!p)break;
       const same=targets(p.text).find(x=>interest.some(t=>x.id===t.id&&x.type===t.type));
       if(same){
         mark(i,90,'后文再次用到'+same.type+' '+same.id);
         if(!deep)break
       }
     }
   }
   const choice=[...pending.values()].sort((a,b)=>b.rank-a.rank||Math.abs(a.n-n)-Math.abs(b.n-n));
   const included=[],discarded=choice.length>limit;
   let remaining=capacity,scans=0,bytes=images.reduce((sum,s)=>sum+s.length,0);
   let illustration=null;
   for(const [index,c] of choice.entries()){
     if(included.length>=limit||stopped())break;
     if(remaining<500){gaps.add(c.n);break}
     const p=await get(c.n);if(!p){gaps.add(c.n);continue}
     let source=p,sourceType='文字',pic=0;
     if(!usable(p.text)){
       if(scans>=(deep?6:4)){gaps.add(c.n);continue}
       scans++;
       try{
         if(provider==='codex'){
           if(images.length>=8)throw Error();
           const image=await render(c.n);
           if(!image||bytes+image.length>21e6)throw Error();
           pic=images.push(image);bytes+=image.length;sourceType='页图'
         }else{
           progress('本机识别上下文 · 第 '+c.n+' 页');
           const text=p.ocr||(await ocr(await render(c.n))).text;
           if(!text?.trim())throw Error();
           p.ocr=text;source={...p,text};sourceType='本机 OCR'
         }
       }catch{gaps.add(c.n);continue}
     }
     const dest=c.dest!=null?point(p.view,c.dest):null;
     const focus=c.at??(dest!=null?atHeight(p,dest):c.n<n?source.text.length:0);
     const left=Math.min(choice.length-index,limit-included.length);
     const size=Math.min(remaining,Math.max(1050,Math.min(c.link?4400:5400,Math.floor(remaining/left*1.42))));
     const cropExercise=c.link&&Math.abs(c.n-n)>1&&c.why.includes('习题');
     const piece=(cropExercise&&exercisePart(source,focus,size))||fragment(source,size,focus);
     if(!piece.text&&!pic){gaps.add(c.n);continue}
     remaining-=piece.text.length;
     const title=chapter(parts,c.n,p.view,dest!=null?[0,dest,1,0]:null);
     const label=c.why;
     const entry={PDF页:c.n,位置:title,取用理由:label,形式:sourceType};
     if(pic)entry.整页图序号=pic;
     if(piece.text)entry[piece.short?'原文节选':'原文']=piece.text;
     if(!pic&&provider==='codex'&&c.link&&/公式|图|定理/.test(label)&&!illustration)illustration=entry;
     included.push(entry)
   }
   if(illustration&&images.length<8&&!stopped()){
     try{
       const img=await render(illustration.PDF页);
       if(img&&bytes+img.length<=21e6){
         illustration.整页图序号=images.push(img);illustration.形式='文字和页图'
       }
     }catch{/* Original text is still available. */}
   }
   included.sort((a,b)=>a.PDF页-b.PDF页);
   return {pages:included,sections,limited:discarded||gaps.size>0||included.some(e=>e.原文节选),skipped:[...gaps].slice(0,8)}
 }
 return {read,collect,span,usable};
})();
