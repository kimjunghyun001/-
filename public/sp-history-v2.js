(() => {
 'use strict';
 const $=(q,root=document)=>root.querySelector(q);
 const make=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
 const price=new Intl.NumberFormat('ko-KR');
 function describe(o){
   const status=o.status==='CANCELLED'?'전액 취소':o.refund==='PROCESSING'?'환불 처리 확인 중':o.refund==='REQUESTED'?'환불 신청 접수':({PAID:'승인',FAILED:'승인 실패',PENDING:'승인 확인 중'})[o.status]||'상태 확인 필요';
   const date=new Date(o.paidAt||o.created);
   return [status,Number.isFinite(date.getTime())?date.toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):''];
 }
 // Hide only the old history block. Never remove logout or deletion controls.
 function legacy(host){
   const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT);
   let start,end,txt;
   while((txt=walker.nextNode())){
     if(txt.parentElement.closest('#spHistoryV2,script,style'))continue;
     const t=txt.data.replace(/\s/g,'');
     if(!start&&/구독·해지·환불·결제내역/.test(t))start=txt;
     if(start&&t.includes('계정탈퇴')){end=txt;break}
   }
   if(!start||!end)return;
   let box=start.parentElement;
   while(box&&!box.contains(end))box=box.parentElement;
   if(!box||box===start.parentElement&&box===end.parentElement)return;
   const skip=n=>{
     if(n.nodeType===1&&!n.querySelector('[data-sp-hub-logout],#spHistoryV2,input[type=password]')&&!n.matches('[data-sp-hub-logout],#spHistoryV2,input[type=password]')){
       if(n.style.display!=='none')n.style.setProperty('display','none','important');
     }
   };
   // Only hide elements fully between these two text boundaries.
   const range=document.createRange();
   range.setStartBefore(start);range.setEndBefore(end);
   function scan(p){
     for(const n of p.children){
       if(!range.intersectsNode(n))continue;
       if(n.contains(end)){scan(n);continue}
       if(n.contains(start)&&!n.textContent.trim().startsWith(start.data.trim()))scan(n);
       else skip(n);
     }
   }
   scan(box);
 }
 let panel,userKey='',serial=0;
 function clear(){
   serial++;userKey='';
   if(panel){panel.remove();panel=null}
 }
 async function load(){
   const el=panel,seq=++serial;
   const list=$('[data-list]',el),msg=$('[data-msg]',el),btn=$('button',el);
   btn.disabled=true;list.replaceChildren();msg.textContent='결제 내역을 확인하고 있어요.';
   const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),20000);
   try{
     const res=await fetch('/api/sp-pay',{credentials:'same-origin',cache:'no-store',signal:ctl.signal,headers:{'x-sp-pay':'1'}});
     if(res.status===401)throw Error('login');
     if(!res.ok)throw Error();
     const s=await res.json();
     if(!Array.isArray(s.orders)||s.price!==9900)throw Error();
     if(seq!==serial||!el.isConnected)return;
     const fragment=document.createDocumentFragment();
     for(const o of s.orders){
       const [status,when]=describe(o);
       const row=make('div','');
       row.style.cssText='padding:12px 0;border-top:1px solid #dbe3ed;overflow-wrap:anywhere';
       row.append(make('strong',price.format(s.price)+'원 · '+status),make('div',when),make('small','주문번호 '+o.id));
       fragment.append(row);
     }
     list.replaceChildren(fragment);
     msg.textContent=s.pending?'승인 확인 중입니다. 중복 결제하지 마세요.':s.uncertain?'갱신 예약 확인 필요':s.renew?'자동갱신 예약 중':s.active?'이용 중 · 갱신 예약 없음':s.orders.length?'현재 이용 중인 구독 없음':'최근 결제 내역이 없습니다.';
     $('[data-manage]',el).textContent=s.renew||s.uncertain?'자동갱신 해지 및 결제 관리':'결제 관리 및 환불 확인';
     $('[data-time]',el).textContent='최근 최대 12건 · '+new Date().toLocaleTimeString('ko-KR')+' 조회';
   }catch(e){
     if(seq===serial){msg.textContent=e.message==='login'?'로그인 후 다시 확인해 주세요.':'조회하지 못했습니다. 결제 관리에서 확인해 주세요.';$('[data-time]',el).textContent=''}
   }finally{clearTimeout(timer);if(seq===serial)btn.disabled=false}
 }
 function mount(){
   const host=$('#spHubPrivacyV01');
   if(!host){if(panel)clear();return}
   legacy(host);
   const title=$('.sp-privacy-box h4',host);
   if(title&&title.textContent.endsWith(' (베타)'))title.textContent=title.textContent.slice(0,-5);
   const who=$('[data-sp-profile-email]',host)?.textContent.trim()||'';
   const show=!host.hidden&&host.getClientRects().length>0;
   if(!show||who!==userKey||!panel?.isConnected){
     if(panel)clear();
     if(!show)return;
     userKey=who;
     panel=make('section','');panel.id='spHistoryV2';panel.className='sp-privacy-box';
     panel.innerHTML='<h4>결제 및 환불 내역</h4><p data-msg role="status"></p><div data-list></div><small data-time></small><div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:12px 0"><button type="button" style="background:#2159cf;color:white;border:0;padding:10px 14px;border-radius:9px">내역 새로고침</button><a data-manage href="/sp-pay.html">결제 및 구독 관리</a></div><div data-contact></div>';
     $('button',panel).onclick=load;
     const out=$('[data-contact]',panel);
     const email=$('footer [data-spbiz="supportEmail"]')?.textContent.trim();
     if(/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(email)){
       const a=make('a',email);a.href='mailto:'+email;out.append('고객 문의 ',a)
     }else out.textContent='고객 문의는 페이지 하단 고객지원 이메일을 이용해 주세요.';
     const anchor=$('[data-sp-hub-logout]',host);
     if(anchor)anchor.before(panel);else host.append(panel);
     load();
   }
 }
 let queued=false;
 function schedule(){if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;mount()})}}
 new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','style','data-sp-hub-view']});
 window.addEventListener('pagehide',clear);
 window.addEventListener('pageshow',schedule);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();else schedule()});
 document.addEventListener('click',e=>{if(e.target.closest('[data-sp-hub-logout]'))clear()},true);
 schedule();
})();
