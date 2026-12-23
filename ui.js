const $=(s,ctx=document)=>ctx.querySelector(s), $$=(s,ctx=document)=>Array.from(ctx.querySelectorAll(s));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
const uuid=()=>crypto.randomUUID?.()||'id-'+Math.random().toString(36).slice(2)+Date.now();
const icons={
 physics:'M4 4h16M12 4v3l6 10M16 19a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M3 15q4 6 10 6M7 15H3v4',
 asymptotic:'M2 19h20M3 4c3 10 6 12 18 12M3 9v10',
 discrete:'M6 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M22 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M14 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0M6 5h12M5 7l6 10M19 7l-6 10',
 analysis:'M2 12h5l1.6-6 1.8 12L12 3l1.8 18 1.6-13 1.6 7 1-3h4',
 algebra:'M5 4h14M5 20h14M6 4l8 8-8 8M19 4v3M19 20v-3',
 linear:'M6 3H3v18h3M18 3h3v18h-3M8 8h1M15 8h1M8 16h1M15 16h1M11 12h2',
 topology:'M3 15C-2 6 11 1 17 5s7 13-1 15c-5 2-10 0-13-5ZM7 12c2.5 3 7 3 10-1M9 13c2-2 4-2 6 0',
 algtop:'M3 18 12 3 21 18H3ZM3 18l9-6 9 6M12 3v9M8 10l8 0',
 mathphys:'M12 11h.1M3 6C6 0 25 14 21 18S0 11 3 6ZM3 18C-1 13 18 1 21 6S6 23 3 18Z',
 ode:'M3 19C4 18 10 0 15 6S17 19 21 15M4 13l-2 2M8 5l-2 2M15 13l2 2M19 6l2 2',
 pde:'M5 5Q15 -2 17 10C20 22 4 25 4 16C4 10 12 7 17 13',
 geometry:'M2 14 9 5Q16 10 22 5L15 19Q7 21 2 14ZM5 10Q11 15 19 11M11 18 15 7',
 group:'M12 2 21 7v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
 computing:'M7 6 1.8 12 7 18M17 6l5.2 6-5.2 6M14 4l-4 16',
 plus:'M12 5v14M5 12h14',minus:'M5 12h14',x:'M6 6l12 12M6 18L18 6',check:'M4 12l5 5L20 6',chevron:'M6 9l6 6 6-6',right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',menu:'M3 5h18M3 12h18M3 19h18',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5.5 5.5',
 books:'M3 4v16M7 4v16M11 2v18M15.5 5 21 20M2 20.5h20',
 time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
 heart:'M20.4 5.7C18.2 3.6 14.7 3.1 12 6.3 9.3 3.1 5.8 3.6 3.6 5.7c-2.3 2.3-2.2 6.1.4 8.7l8 7.1 8-7.1c2.6-2.6 2.7-6.4.4-8.7Z',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.8M3 12h.8M3 19h.8',
 sort:'M3 5h12M3 11h9M3 17h5M17.5 6v14m-4-4 4 4 4-4',
 upload:'M12 16V3m-5 5 5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
 download:'M12 3v13m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
 file:'M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 0v6h5M8 12h7M8 16h5',
 database:'M20.5 5.7a8.5 3.6 0 1 1-17 0 8.5 3.6 0 1 1 17 0ZM3.5 5.7v12.6c0 4.7 17 4.7 17 0V5.7M3.5 12c0 4.7 17 4.7 17 0',
 wave:'M1 12c2-9 5-9 8 0s6 9 8 0 4-7 6-2',wave2:'M1 12h3l2-6 3 13 4-17 3 19 2-12 2 3h3',
 real:'M17 4c-2-3-5-2-5.6 2.7l-1.3 10.6C9.5 22 7 23 5 20M8 12h7',
 complex:'M4 20 20 4M4 4v16h16M16 4h4v4M8 20a4 4 0 0 0-4-4',
 functional:'M4 4v16M20 4v16M8 8l8 8M8 16l8-8',
 tag:'M2 12V3h9l10.5 10.5-8.5 8L2 12ZM7 7h.5v.5H7z',
 edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4M4 16l4 4',
 trash:'M3 6h18M5 6l1 15h12l1-15M9 6V3h6v3M10 10v7M14 10v7',
 book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14',
 external:'M13 4h7v7M10 14 20 4M10 5H4v15h15v-6',
 picture:'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M16 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
 back:'M20 12H4m7-7-7 7 7 7',zoom:'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4',more:'M5 12h.4M12 12h.4M19 12h.4',
 folder:'M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5M12 7v.2',
 bookmark:'M6 3h12v18l-6-4-6 4z',
};
function icon(k){return `<svg aria-hidden="true" viewBox="0 0 24 24" class="i"><path d="${icons[k]||icons.tag}"/></svg>`}
function fillIcons(ctx=document){$$('[data-icon]',ctx).forEach(x=>x.innerHTML=icon(x.dataset.icon))}
function wire(){
 let rings='';
 for(let i=0;i<43;i++)rings+=`<ellipse cx="${(112+54*Math.cos(i*.102-3.8)).toFixed(2)}" cy="${(67+21*Math.sin(i*.102-3.8)).toFixed(2)}" rx="20" ry="39" transform="rotate(${(i*3.5-68).toFixed(1)} ${(112+54*Math.cos(i*.102-3.8)).toFixed(2)} ${(67+21*Math.sin(i*.102-3.8)).toFixed(2)})"/>`;
 return `<svg viewBox="0 0 224 138" fill="none" stroke="currentColor" stroke-width=".68"><g transform="rotate(-16 112 67)">${rings}</g></svg>`;
}
function waves(){
 let d='';
 for(let i=0;i<22;i++)d+=`<path d="M-5 ${30+i*2.8} C26 ${70+i*2},60 ${5+i*4.2},99 ${40+i*3} S136 ${112-i*4.4},207 ${9+i*2.45}"/>`;
 return `<svg viewBox="0 0 200 120" stroke="currentColor" stroke-width="1" fill="none">${d}</svg>`;
}
const modal=$('#modal'),ask=$('#ask'),popup=$('#popup'),reader=$('#reader');
function hideMenu(){if(popup.matches(':popover-open'))popup.hidePopover();$('#order').setAttribute('aria-expanded','false')}
function showMenu(el,html){
 hideMenu();popup.innerHTML=html;popup.showPopover();const r=el.getBoundingClientRect(),w=popup.offsetWidth,h=popup.offsetHeight;
 popup.style.left=Math.max(8,Math.min(innerWidth-w-12,r.right-w))+'px';popup.style.top=clamp(r.bottom+6,8,innerHeight-h-8)+'px';
}
let toastTimer;
function say(s,delay=3000){const x=$('#toast');clearTimeout(toastTimer);if(x.matches(':popover-open'))x.hidePopover();x.textContent=s;x.showPopover();toastTimer=setTimeout(()=>{if(x.matches(':popover-open'))x.hidePopover()},delay)}
function warn(e){console.error(e);say(e?.name==='QuotaExceededError'?'本地空间不足，未保存。请先备份书库并腾出空间。':e?.message||'操作未完成，请重试。',5400)}
function present(html,style=''){
 hideMenu();modal.className=style;modal.innerHTML=html;
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
 if(document.activeElement===document.body||document.activeElement===modal)modal.focus({preventScroll:true});
}
function btn(action,label,i='',style='outline',extra=''){return `<button type="button" class="btn ${style}" data-do="${action}" ${extra}>${i?icon(i):''}${esc(label)}</button>`}
function ib(action,label,i,extra=''){return `<button type="button" class="icon" data-do="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${icon(i)}</button>`}
function bar(title,close='close',other=''){return `<header class="bar"><h2 id="modalTitle">${esc(title)}</h2><div class="row">${other}${ib(close,'关闭','x')}</div></header>`}
function confirmBox(title,body,yes='确认',danger=false,field=null){
 return new Promise(resolve=>{
  ask.innerHTML=`<form id="question"><h3 id="askTitle">${esc(title)}</h3><p>${esc(body)}</p>${field?`<input class="field" id="askText" aria-label="${esc(title)}" type="${field.type||'text'}" placeholder="${esc(field.hint)}" maxlength="${field.max||80}" value="${esc(field.value||'')}" required autofocus>`:''}<div class="row end"><button class="btn outline" type="button" id="no">取消</button><button class="btn solid ${danger?'danger':''}" type="submit">${esc(yes)}</button></div></form>`;
  let answer=null;ask.onclose=()=>resolve(answer);
  $('#question').onsubmit=e=>{e.preventDefault();answer=field?$('#askText').value.trim():true;if(answer)ask.close()};
  $('#no').onclick=()=>ask.close();ask.showModal();
  if(field)$('#askText').focus();
 });
}
function saveFile(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
function closeNav(){document.body.classList.remove('nav-open');$('#veil').hidden=true}
function openNav(){document.body.classList.add('nav-open');$('#veil').hidden=false;$('.brand .mobile').focus()}
