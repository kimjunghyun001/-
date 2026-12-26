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
const $=id=>scope.getElementById(id),say=t=>$('notice').textContent=t;
const query=new URLSearchParams(loc.search);
if(loc.search)history.replaceState(null,'',loc.pathname);
let state,card=null,busy=false,family=false;
const proofKey='sp-payer-v1';
function proof(){try{return sessionStorage.getItem(proofKey)||''}catch{return ''}}
// sp-flow-v2
function stopReason(s){
 if(s.checkoutPaused)return '신규 구독이 잠시 중단됐어요.';
 if(!s.verified&&!s.ready)return '가입 이메일을 먼저 인증해 주세요.';
 if(s.ready)return '';
 if(s.guardianNeeded&&s.canPayForStudent)return '';
 if(s.guardianNeeded)return '이 계정은 법정대리인 동의 확인이 필요해요. 아직 청구되지 않았어요.';
 if(s.canIdentify&&!s.approved)return '';
 if(!s.approved&&s.identityAvailable===false)return '현재 서비스에서 신규 본인인증을 지원하지 않아 카드 등록을 시작할 수 없어요.';
 return '이 계정은 아직 결제에 필요한 확인이 끝나지 않았어요.';
}
const reference='scorepath-issue-v1';
const fail=t=>{throw Error(t)};
async function api(path='',data){
 const r=await fetch('/api/sp-pay'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json','x-sp-pay':'1',...(proof()?{'x-sp-payer':proof()}:{})},body:data?JSON.stringify(data):undefined,cache:'no-store',credentials:'same-origin'});
 if(r.status===401){$('panel').hidden=true;fail('홈에서 로그인 후 다시 열어 주세요.')}
 const d=await r.json();if(!r.ok)fail(d.error||'다시 확인하세요.');return d
}
const date=t=>new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
function draw(s){
 if(state&&(state.ref!==s.ref||state.mode!==s.mode||state.policy!==s.policy||s.active)){
  $('terms').checked=$('renew').checked=false;$('name').value='';card=null
 }
 state=s;
 window.dispatchEvent(new CustomEvent('sp-family-state',{detail:s}));
 const pilot=s.mode==='pilot',last=s.orders.find(p=>p.id===s.last);
 $('panel').hidden=false;
 $('summary').textContent=s.active?'이용 종료 '+date(s.end)+(s.renew?' · 자동갱신 예약됨':' · 갱신 예약 미확인 또는 해지됨'):s.pending?'승인 결과 확인 중':'현재 이용 중인 유료 이용권이 없어요.';
 const detail=pilot?'실운영 점검용으로 9,900원이 실제로 한 번 청구됩니다. 자동 갱신은 없으며 취소는 직접 진행해야 합니다.':'첫 결제 9,900원, 이후 30일마다 9,900원이 자동 결제됩니다. 다음 결제 전에 아래에서 해지할 수 있습니다.';
 $('finalText').textContent=detail;
 $('pay').textContent=pilot?'9,900원 실제 결제 · 1회':'9,900원 결제 및 자동갱신 시작';
 $('renewLabel').hidden=pilot;
 const allow=s.ready&&!s.active&&!s.pending&&!s.uncertain&&!s.renew;
 if(card&&(!allow||card.issueId!==s.issue))card=null;
 $('offer').hidden=!allow||!!s.issue;
 $('confirm').hidden=!card;
 $('hold').hidden=!(s.pending||s.uncertain||s.issue||!s.ready&&!s.active);
 $('discard').hidden=!s.issue;
 $('why').textContent=s.pending?'승인 결과 확인 전에는 결제를 다시 시도할 수 없습니다.':s.uncertain?'갱신 예약 상태 확인이 필요합니다. 고객지원에 문의하세요.':s.issue?card?'등록한 카드로 결제하거나 등록 절차를 종료하세요.':'미완료된 등록이 있습니다. 다시 시작하려면 등록을 종료하세요.':!s.approved?'구독을 시작하려면 아래 안내를 확인해 주세요.':'현재 이 계정의 신규 결제는 열려 있지 않습니다.';
 const idle=!s.active&&!s.pending&&!s.uncertain&&!s.renew&&!s.issue;
 const display=idle&&!pilot;
 const canStart=display&&!s.ready&&(s.canIdentify||s.canPayForStudent);
 const mail=display&&!s.verified&&!s.ready;
 const showPlan=display||(pilot&&allow&&!s.issue);
 $('banner').hidden=showPlan;
 $('offer').hidden=!showPlan;
 $('period').textContent=pilot?' / 1회':' / 30일';
 $('details').textContent=pilot?detail:'첫 결제 9,900원 · 이후 30일마다 자동결제 · 다음 결제 전 해지 가능';
 $('emailStep').hidden=!mail;
 $('spIdPanel').hidden=!canStart||!readIdentity();
 const reason=stopReason(s);
 $('agreements').hidden=!!reason;
 $('holder').hidden=$('provider').hidden=!!reason;
 if(allow&&!$('name').value&&s.holderHint)$('name').value=s.holderHint;
 $('family').hidden=!(showPlan&&!s.ready&&!s.guardianNeeded&&s.canPayForStudent);
 $('issue').hidden=mail;
 $('issue').disabled=!showPlan;
 $('issue').textContent=reason?'구독 조건 보기':s.guardianNeeded?(s.payerReady?'보호자 카드 등록':'보호자가 직접 구독하기'):pilot?'카드 등록하기':'구독하기';
 $('footnote').textContent=reason||(s.guardianNeeded?'보호자에게 이 화면을 보여 주세요. 본인인증과 결제는 보호자가 직접 진행해 주세요.':'카드 등록 후 최종 결제를 누르면 청구돼요.');
 if(showPlan||card)$('hold').hidden=true;
 $('historyHelp').hidden=!s.orders.length&&!s.pending&&!s.active&&!s.uncertain&&!s.renew;
 $('sync').textContent=idle?'구독 상태 새로고침':'결제 상태 다시 확인';
 $('sync').hidden=!!(idle&&!s.orders.length&&!reason);
 $('history').hidden=$('sync').hidden;
 $('discard').hidden=!s.issue||!!card;
 $('stop').hidden=!(s.renew||s.uncertain);
 $('refund').hidden=!last||last.status!=='PAID'||!!last.refund||!!s.pending;
 $('refund').textContent=last?.pilot?'실결제 9,900원 전액 취소':'최근 결제 환불 신청';
 if(s.familyBusy){$('discard').hidden=true;$('why').textContent='보호자가 결제를 진행 중이에요.'}
 $('rows').textContent=s.orders.length?'':'최근 결제 내역이 없습니다.';
 for(const p of s.orders){
  const row=document.createElement('p'),order=document.createElement('code');
  row.textContent=date(p.paidAt||p.created)+' · 9,900원 · '+({PAID:'승인',FAILED:'승인 실패',CANCELLED:'전액 취소',PENDING:'확인 중'}[p.status]||'확인 필요')+({REQUESTED:' · 환불 신청됨',PROCESSING:' · 환불 처리 확인 중'}[p.refund]||'');
  order.textContent=p.id;row.append(document.createElement('br'),order);$('rows').append(row)
 }
}
async function run(fn){
 if(busy)return;busy=true;$('panel').inert=true;say('처리 중…');
 let note='';
 try{note=await fn()||''}catch(e){note=e.message}
 try{draw(await api())}catch(e){$('panel').hidden=true;note=note||e.message}
 say(note);busy=false;$('panel').inert=false
}
const action=(id,fn)=>$(id).onclick=()=>run(fn);
function receive(k,issueId){if(!k||!issueId)fail('카드 등록을 완료하지 못했습니다.');card={billingKey:k,issueId};sessionStorage.removeItem(reference)}
const identityStorage='scorepath-id-start-v1';
function readIdentity(){try{return sessionStorage.getItem(identityStorage)}catch{return null}}
function forgetIdentity(){try{sessionStorage.removeItem(identityStorage)}catch{}}
async function finishIdentity(id){
 if(!id||id!==readIdentity())fail('인증을 시작한 창에서 다시 시도해 주세요.');
 const result=await api('/identity/finish',{identityVerificationId:id,proof:proof()});
 forgetIdentity();
 if(result.guardianNeeded)return '보호자가 직접 구독하기를 눌러 성인 법정대리인이 진행해 주세요.';
 if(result.payer)return '보호자 인증 완료. 10분 안에 카드 등록과 결제를 마쳐 주세요.';
 if(!result.verified)fail('인증 결과를 다시 확인해 주세요.');
 return '인증을 마쳤어요. 구독하기를 눌러 약관을 확인해 주세요.'
}
action('spIdRetry',()=>finishIdentity(readIdentity()));
async function identify(){
 if(!(family?state?.canPayForStudent:state?.canIdentify))fail('구독 상태를 새로고침해 주세요.');
 if(!window.PortOne)await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.portone.io/v2/browser-sdk.js';script.onload=resolve;script.onerror=()=>reject(Error('본인인증 창을 열 수 없어요.'));document.head.append(script)});
 if(typeof window.PortOne?.requestIdentityVerification!=='function')fail('인증 창을 열 수 없어요. 새로고침해 주세요.');
 if(family){
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  sessionStorage.setItem(proofKey,Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join(''))
 }else sessionStorage.removeItem(proofKey);
 const q=await api('/identity/start',{confirm:true,...(family?{payer:true,proof:proof(),terms:true,renew:true,policy:state.policy,price:9900,guardianConsent:'sp-guardian-v1'}:{})});
 sessionStorage.setItem(identityStorage,q.identityVerificationId);
 const r=await window.PortOne.requestIdentityVerification({...q,redirectUrl:loc.origin+loc.pathname+'?spiv=1'});
 if(r===undefined)return '';
 if(r.code){forgetIdentity();fail('본인인증이 완료되지 않았어요. 결제되지 않았습니다.')}
 return finishIdentity(r.identityVerificationId)
}
const modal=$('purchase');
function resetAgreement(){ $('payer').checked=false; $('terms').checked=$('renew').checked=false }
$('decline').onclick=()=>{resetAgreement();modal.close()};
modal.oncancel=resetAgreement;
$('family').onclick=()=>openPurchase(true);
$('issue').onclick=()=>openPurchase(false);
function openPurchase(requestFamily){
 if(busy||!state||$('issue').disabled||modal.open||$('offer').hidden)return;
 const reason=stopReason(state);
 family=!!(requestFamily||state.payerReady||state.guardianNeeded&&!state.ready);
 $('payerLine').hidden=!family;$('payer').required=family;
 $('purchaseTitle').textContent=family?'보호자가 직접 구독하기':'스코어패스 Pro 구독';
 if(family)$('name').value='';
 $('accept').hidden=!!reason;
 $('decline').textContent=reason?'닫기':'취소';
 $('accept').textContent=state.ready?'동의하고 카드 등록':'동의하고 본인인증';
 resetAgreement();
 const recurring=state.mode==='public';
 $('chargeTerms').textContent=recurring?'오늘 9,900원, 이후 해지할 때까지 30일마다 9,900원이 결제됩니다. 다음 결제 전에 구독을 해지할 수 있어요.':'오늘 9,900원 한 번만 결제합니다. 자동 갱신은 없습니다.';
 $('stepInfo').textContent=reason||(family&&!state.ready?'보호자 본인이 이름을 입력하고 휴대폰 인증 후 본인 카드로 결제해 주세요.':state.ready?'동의하면 KPN 카드 등록창이 열려요. 등록 후 최종 결제를 눌러야 청구돼요.':'휴대폰으로 본인인증 후 결제 가능한 경우 KPN 카드 등록창으로 이어집니다. 최종 결제 전에는 청구되지 않아요.');
 $('terms').required=true;$('renew').required=recurring;$('name').required=true;
 modal.showModal()
};
$('acceptForm').onsubmit=e=>{
 e.preventDefault();
 if(!modal.open||busy||!state||stopReason(state)||!$('terms').checked||state.mode==='public'&&!$('renew').checked)return;
 if(family&&!$('payer').checked)return;
 if(!$('name').value.trim()){$('name').focus();return}
 modal.close();
 return run(async()=>{
 if(!state||state.active||state.pending||state.issue||state.renew||state.uncertain)fail('구독 상태를 확인해 주세요.');
 if(!$('terms').checked||state.mode==='public'&&!$('renew').checked)fail('필수 동의 두 항목을 확인해 주세요.');
 if(!state.ready){
  const before=state;
  const msg=await identify();
  if(!msg)return '';
  const next=await api();
  if(!next.ready||!!next.payerReady!==family)return stopReason(next)||msg;
  if(!before.ref||next.ref!==before.ref||next.mode!==before.mode||next.policy!==before.policy||next.price!==9900||next.checkoutPaused)fail('계정 또는 구독 조건이 바뀌었어요. 조건을 다시 확인해 주세요.');
  state=next;
 }
 if(!state?.ready||state.active||state.pending||state.renew||state.uncertain||state.issue)fail('구독 상태를 다시 확인해 주세요.');
 const name=$('name').value.trim();
 if(!name)fail('카드 소유자 이름을 입력해 주세요.');
 if(!window.PortOne)await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.portone.io/v2/browser-sdk.js';script.onload=resolve;script.onerror=()=>reject(Error('결제창 로드 실패'));document.head.append(script)});
 const latest=await api();
 if(!latest.ready||latest.checkoutPaused||latest.active||latest.renew||latest.issue||latest.uncertain||latest.pending||!!latest.payerReady!==family||latest.ref!==state.ref||latest.mode!==state.mode||latest.policy!==state.policy||latest.price!==9900)fail('구독 상태가 변경됐어요. 다시 확인해 주세요.');
 const q=await api('/intent',{...(family?{proof:proof(),guardianConsent:'sp-guardian-v1'}:{}),noticeVersion:'sp-notice-v1',name,price:9900,mode:state.mode,policy:state.policy,terms:true,renew:state.mode==='public'});
 sessionStorage.setItem(reference,q.issueId);
 const r=await window.PortOne.requestIssueBillingKey({...q,redirectUrl:loc.origin+loc.pathname});
 if(r===undefined)return;
 if(r.code){await api('/reset',{issueId:q.issueId});fail('카드 등록이 완료되지 않았습니다.')}
 receive(r.billingKey,q.issueId);return '카드 등록 완료. 아직 결제하지 않았습니다.'
})};
action('discard',async()=>{await api('/reset',{issueId:state.issue});card=null;sessionStorage.removeItem(reference);return '등록 절차를 종료했어요. 포트원에 발급된 키는 삭제되지 않아요.'});
$('backCard').onclick=$('discard').onclick;
action('pay',async()=>{
 if(!state.ready||!card||state.issue!==card.issueId)fail('등록을 다시 확인하세요.');
 const payload={...card,proof:proof(),charge:9900};card=null;$('confirm').hidden=true;
 const r=await api('/pay',payload);sessionStorage.removeItem(proofKey);return r.paid?'9,900원 승인 확인. 아래에서 결제 내역을 확인하세요.':'미승인 또는 처리 중입니다. 아래에서 내역을 확인하세요.'
});
async function emailAction(path,body){
 const r=await fetch('/api/scorepath-commerce/preflight/'+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','x-scorepath-check':'1'},body:JSON.stringify(body)});
 const data=await r.json().catch(()=>null);
 if(!r.ok||!data?.ok)fail(data?.error||'인증을 완료하지 못했어요. 다시 시도해 주세요.')
}
action('sendCode',async()=>{
 await emailAction('send',{});
 $('emailCode').value='';
 $('sendCode').disabled=true;
 setTimeout(()=>{$('sendCode').disabled=false},60000);
 return '메일로 보낸 6자리 번호를 10분 안에 입력해 주세요.'
});
action('verifyCode',async()=>{
 const code=$('emailCode').value.trim();
 if(!/^[0-9]{6}$/.test(code))fail('숫자 6자리를 입력해 주세요.');
 await emailAction('verify',{code});$('emailCode').value='';return '이메일 인증 완료'
});
action('sync',async()=>{
 if(state.pending||state.uncertain||state.active||state.renew||state.orders.length)await api('/sync',{});
 return ''
});
action('stop',async()=>{if(confirm('다음 자동결제를 해지할까요?')){await api('/stop',{pid:state.last});return '자동 갱신을 중단했습니다.'}});
action('refund',async()=>{
 const p=state.orders.find(x=>x.id===state.last);
 if(confirm(p.pilot?'이 9,900원 결제를 전액 취소하고 이용권을 종료할까요?':'환불 심사를 요청할까요? 갱신 해지는 별도로 진행하세요.')){
 const r=await api('/refund',{pid:p.id});return r.cancelled?'포트원에서 전액 취소를 확인했습니다.':'환불 요청이 접수됐습니다.'}
});
run(async()=>{
 if(query.has('spiv')||query.has('identityVerificationId')){
  if(query.has('code')){forgetIdentity();return '본인인증이 완료되지 않았어요.'}
  return finishIdentity(query.get('identityVerificationId'))
 }
 if(query.has('billingKey')){receive(query.get('billingKey'),sessionStorage.getItem(reference));query.delete('billingKey');return '최종 결제 조건을 확인하세요.'}if(query.has('code'))return '카드 등록 상태를 확인하세요.'})
})();

})(document.currentScript?.spOne);
