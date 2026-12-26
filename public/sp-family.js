// SP_ONE_SCREEN_V1
;((container)=>{
 'use strict';
 if(container?.ctl.signal.aborted)return;
 const scope=container?.scope||document,signal=container?.ctl.signal;
 const listen=(obj,...args)=>obj.addEventListener(...args,...(signal?[{signal}]:[]));
 const repeat=(fn,delay)=>{
  if(signal?.aborted)return;
  const timer=setInterval(fn,delay);
  signal?.addEventListener('abort',()=>clearInterval(timer),{once:true});return timer
 };
 const loc=container?new URL(container.path,location.origin):location;
 const up=()=>container?container.host.scrollTo(0,0):window.scrollTo(0,0);
 const refresh=()=>signal?.aborted?undefined:container?window.dispatchEvent(new PopStateEvent('popstate')):location.reload();
'use strict';
(()=>{
 const $=id=>scope.getElementById(id);
 const store='sp-family-v1',frag=new URLSearchParams(loc.hash.slice(1)),q=new URLSearchParams(loc.search);
 if(loc.search||loc.hash)history.replaceState(null,'',loc.pathname);
 const rand=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
 let ctx={},status,offer,busy=false;
 const memo=()=>sessionStorage.setItem(store,JSON.stringify(ctx));
 const say=t=>$('note').textContent=t;
 const date=x=>new Date(x).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
 const base=loc.origin+loc.pathname;
 function show(id){
  $('body').hidden=false;
  for(const name of ['verify','order','manage'])$(name).hidden=id!==name
 }
 async function api(op,extra={}){
  const data=['sync','status','stop','refund'].includes(op)?{key:ctx.key,manage:ctx.manage}:{link:ctx.link,secret:ctx.secret};
  const res=await fetch('/api/sp-family/'+op,{method:'POST',headers:{'Content-Type':'application/json','x-sp-family':'1'},body:JSON.stringify({...data,...extra}),cache:'no-store',credentials:'same-origin'});
  if(res.status===401)throw Error('보호자 계정 로그인 버튼을 눌러 주세요.');
  const x=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(x.error||'처리 결과를 확인할 수 없어요.');
  return x
 }
 const run=async fn=>{
  if(busy)return;
  busy=true;$('body').inert=true;say('처리 중…');
  try{say(await fn()||'')}catch(e){say(e.message||'요청을 처리할 수 없어요.')}
  finally{busy=false;$('body').inert=false}
 };
 const click=(id,fn)=>$(id).onclick=()=>run(fn);
 async function view(){
  offer=await api('view');
  $('student').textContent=offer.tag+' · 요청번호 '+offer.code;
  $('info').textContent=(offer.identity?'휴대폰 인증은 별도 회원가입이 필요 없어요.':'이미 성인 확인을 마친 스코어패스 보호자 계정이 필요해요.')+' 링크 만료 '+date(offer.until);
  $('mobile').hidden=!offer.identity;
  show(offer.verified?'order':'verify');
  $('buy').disabled=offer.busy;
  if(offer.busy)return '진행 중인 카드 등록이 있어요. 등록을 마치거나 만료 후 다시 진행하세요.'
 }
 async function sdk(){
  if(!window.PortOne)await new Promise((ok,no)=>{const el=document.createElement('script');el.src='https://cdn.portone.io/v2/browser-sdk.js';el.onload=ok;el.onerror=()=>no(Error('인증창을 열 수 없어요.'));document.head.append(el)});
  return window.PortOne
 }
 async function finish(id){
  if(!id||id!==ctx.id)throw Error('인증을 시작한 창에서 다시 확인해 주세요.');
  await api('finish',{id});delete ctx.id;memo();return view()
 }
 click('mobile',async()=>{
  const port=await sdk(),data=await api('begin');ctx.id=data.identityVerificationId;memo();
  const r=await port.requestIdentityVerification({...data,redirectUrl:base+'?step=id'});
  if(!r)return;
  if(r.code)return '인증을 완료하지 않았어요.';
  return finish(r.identityVerificationId)
 });
 click('account',async()=>{await api('account');return view()});
 async function copy(){
  const url=base+'#m='+ctx.key.slice(7)+'.'+ctx.manage;
  try{await navigator.clipboard.writeText(url);return '관리 링크를 복사했어요. 개인 메모에 보관해 주세요.'}
  catch{prompt('관리 링크를 복사해서 보관하세요.',url);return '관리 링크를 다른 사람에게 공유하지 마세요.'}
 }
 click('save',copy);click('copy',copy);
 async function manage(op='status',extra={}){
  show('manage');$('refund').hidden=$('stop').hidden=true;
  status=await api(op,extra);
  $('student').textContent='요청번호 '+status.code;
  $('status').textContent=status.pending?'승인 확인 중':status.active?'Pro 이용 중':'이용 중인 구독 없음';
  $('period').textContent=status.uncertain?'예약 상태 확인 필요':status.end?(status.renew?'다음 결제 예정 ':'이용 종료 ')+date(status.end):'';
  $('stop').hidden=!(status.renew||status.uncertain);
  const last=status.orders[0];$('refund').hidden=last?.status!=='PAID'||!!last.refund||status.pending;
  $('history').replaceChildren();
  for(const o of status.orders){
   const li=document.createElement('li');
   li.textContent=date(o.paidAt||o.created)+' · 9,900원 · '+(o.refund==='REQUESTED'?'환불 접수':({PAID:'승인',PENDING:'처리 중',CANCELLED:'취소',FAILED:'실패'})[o.status]||'확인 필요');
   $('history').append(li)
  }
 }
 click('sync',()=>manage('sync'));
 click('stop',async()=>{if(status?.last&&confirm('다음 자동결제를 해지할까요?')){await manage('stop',{confirm:true,pid:status.last});return '자동결제를 해지했어요.'}});
 click('refund',async()=>{if(status?.last&&confirm('최근 결제 환불을 신청할까요? 자동갱신 해지는 별도입니다.')){await manage('refund',{confirm:true,pid:status.last});return '환불 신청을 접수했어요.'}});
 async function reset(){
  if(ctx.issueId)await api('reset',{issueId:ctx.issueId});
  delete ctx.issueId;memo();await view();return '카드 등록이 취소됐어요.'
 }
 async function pay(k){
  if(!k||!ctx.issueId)throw Error('카드 등록을 시작한 창에서 확인하세요.');
  const issueId=ctx.issueId;delete ctx.issueId;ctx.sent=true;memo();
  let ok=false;
  try{ok=(await api('pay',{billingKey:k,issueId,manage:ctx.manage,charge:9900})).paid}catch{}
  try{await manage()}catch{return '다시 결제하지 마세요. 저장한 관리 링크와 학생 계정의 결제 상태를 확인하세요.'}
  return ok||status.active?'승인 완료. 학생 계정에서 Pro를 사용할 수 있어요.':'결제 결과를 확인해 주세요. 다시 시도하기 전에 내역을 확인하세요.'
 }
 $('form').onsubmit=e=>{
  e.preventDefault();
  return run(async()=>{
   if(!offer?.verified||!$('form').reportValidity()||ctx.sent)return;
   const port=await sdk();
   const data=await api('intent',{guardian:$('guardian').checked,renew:$('renew').checked,terms:$('terms').checked,
    manage:ctx.manage,policy:offer.policy,version:offer.version,code:offer.code,price:9900,name:$('name').value.trim()});
   ctx.issueId=data.issueId;memo();$('buy').disabled=true;
   const r=await port.requestIssueBillingKey({...data,redirectUrl:base+'?step=card'});
   if(!r)return;
   if(r.code)return reset();
   return pay(r.billingKey)
  })
 };
 run(async()=>{
  if(frag.has('r')){
   const link=frag.get('r');
   if(!/^[a-f0-9]{64}$/.test(link))throw Error('올바른 요청 링크를 열어 주세요.');
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([link])));
   const key='family:'+Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
   ctx={link,key,secret:rand(),manage:rand()};memo();return view()
  }
  if(frag.has('m')){
   const m=frag.get('m');if(!/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(m))throw Error('관리 링크를 확인하세요.');
   ctx={key:'family:'+m.slice(0,64),manage:m.slice(65),sent:true};memo();return manage()
  }
  ctx=JSON.parse(sessionStorage.getItem(store)||'{}');
  if(ctx.sent)return manage();
  if(!ctx.link)throw Error('학생에게 받은 결제 링크 또는 개인 관리 링크로 접속해 주세요.');
  if(q.has('code')){if(ctx.issueId)return reset();await view();return '인증이 취소됐어요.'}
  if(q.has('identityVerificationId'))return finish(q.get('identityVerificationId'));
  if(q.has('billingKey'))return pay(q.get('billingKey'));
  return view()
 })
})();

})(document.currentScript?.spOne);
