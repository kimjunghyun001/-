'use strict';
(()=>{
const $=id=>document.getElementById(id),say=t=>$('notice').textContent=t;
const query=new URLSearchParams(location.search);
if(location.search)history.replaceState(null,'',location.pathname);
let state,card=null,busy=false;
const reference='scorepath-issue-v1';
const fail=t=>{throw Error(t)};
async function api(path='',data){
 const r=await fetch('/api/sp-pay'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json','x-sp-pay':'1'},body:data?JSON.stringify(data):undefined,cache:'no-store',credentials:'same-origin'});
 if(r.status===401){$('panel').hidden=true;fail('홈에서 로그인 후 다시 열어 주세요.')}
 const d=await r.json();if(!r.ok)fail(d.error||'다시 확인하세요.');return d
}
const date=t=>new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
function draw(s){
 state=s;
 const pilot=s.mode==='pilot',last=s.orders.find(p=>p.id===s.last);
 $('panel').hidden=false;
 $('summary').textContent=s.active?'이용 종료 '+date(s.end)+(s.renew?' · 자동갱신 예약됨':' · 갱신 예약 미확인 또는 해지됨'):s.pending?'승인 결과 확인 중':'현재 이용 중인 유료 이용권이 없어요.';
 const detail=pilot?'실운영 점검용으로 9,900원이 실제로 한 번 청구됩니다. 자동 갱신은 없으며 취소는 직접 진행해야 합니다.':'첫 결제 9,900원, 이후 30일마다 9,900원이 자동 결제됩니다. 다음 결제 전에 아래에서 해지할 수 있습니다.';
 $('title').textContent=pilot?'지정 계정 · 1회 실결제 점검':'스코어패스 정기구독';
 $('details').textContent=detail+' 카드 등록 후 최종 결제 버튼을 눌러야 청구됩니다.';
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
 const waiting=!!(s.verified&&!s.canIdentify&&!s.guardianNeeded&&!s.ready&&!s.approved&&!s.pending&&!s.active&&!s.issue&&!s.uncertain&&!s.renew);
 $('planPreview').hidden=!waiting;
 if(waiting){
  $('hold').hidden=true;
  const ref=/^[a-f0-9]{24}$/.test(s.ref||'')?'계정 문의번호 '+s.ref:'';
  $('spRequest').hidden=!!s.reviewPending;
  $('spContact').href=$('askPlan').href='mailto:scorepath.support@gmail.com?subject='+encodeURIComponent('스코어패스 구독 문의')+'&body='+encodeURIComponent('구독을 시작하려면 어떤 절차가 필요한가요?\n'+ref);
 }
 $('gate').textContent=s.verified?'구독 안내 보기':'이메일 인증하기';
 $('historyHelp').hidden=!s.orders.length&&!s.pending&&!s.active&&!s.uncertain&&!s.renew;
 $('sync').textContent=waiting?'구독 상태 새로고침':'결제 상태 다시 확인';
 $('gate').hidden=waiting||s.reviewPending||s.approved||s.active||!!s.pending;
 // SP_IDENTITY_FLOW_V1
 const showIdentity=(s.canIdentify||s.guardianNeeded)&&s.verified&&!s.approved&&!s.active&&!s.ready&&!s.pending&&!s.issue&&!s.renew&&!s.uncertain;
 $('spIdPanel').hidden=!showIdentity;
 if(showIdentity){
  if($('planPreview'))$('planPreview').hidden=true;
  $('hold').hidden=true;
  $('spIdGuardian').hidden=!s.guardianNeeded;
  $('spIdStart').hidden=!!s.guardianNeeded;
  $('spIdTitle').textContent=s.guardianNeeded?'구독 전 보호자 동의':'스코어패스 정기구독';
  $('spIdSupport').href='mailto:scorepath.support@gmail.com?subject='+encodeURIComponent('스코어패스 구독 문의')+'&body='+encodeURIComponent('구독 절차를 안내해 주세요. '+(/^[a-f0-9]{24}$/.test(s.ref||'')?'문의번호 '+s.ref:''));
  $('spIdRetry').hidden=!readIdentity();
 }
 $('stop').hidden=!(s.renew||s.uncertain);
 $('refund').hidden=!last||last.status!=='PAID'||!!last.refund||!!s.pending;
 $('refund').textContent=last?.pilot?'실결제 9,900원 전액 취소':'최근 결제 환불 신청';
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
 const result=await api('/identity/finish',{identityVerificationId:id});
 forgetIdentity();
 if(result.guardianNeeded)return '본인인증이 끝났어요. 보호자 동의 안내를 확인해 주세요.';
 if(!result.verified)fail('인증 결과를 다시 확인해 주세요.');
 return '본인인증이 끝났어요. 이용 조건을 확인하고 카드를 등록해 주세요.'
}
action('spIdRetry',()=>finishIdentity(readIdentity()));
action('spIdentify',async()=>{
 if(!state?.canIdentify)fail('구독 상태를 새로고침해 주세요.');
 if(!window.PortOne)await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.portone.io/v2/browser-sdk.js';script.onload=resolve;script.onerror=()=>reject(Error('본인인증 창을 열 수 없어요.'));document.head.append(script)});
 if(typeof window.PortOne?.requestIdentityVerification!=='function')fail('인증 창을 열 수 없어요. 새로고침해 주세요.');
 const q=await api('/identity/start',{confirm:true});
 sessionStorage.setItem(identityStorage,q.identityVerificationId);
 const r=await window.PortOne.requestIdentityVerification({...q,redirectUrl:location.origin+location.pathname+'?spiv=1'});
 if(r===undefined)return '';
 if(r.code){forgetIdentity();fail('본인인증이 완료되지 않았어요. 결제되지 않았습니다.')}
 return finishIdentity(r.identityVerificationId)
});
action('issue',async()=>{
 const name=$('name').value.trim();
 if(!name||!$('terms').checked||state.mode==='public'&&!$('renew').checked)fail('이름과 필수 동의를 확인하세요.');
 if(!window.PortOne)await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.portone.io/v2/browser-sdk.js';script.onload=resolve;script.onerror=()=>reject(Error('결제창 로드 실패'));document.head.append(script)});
 const q=await api('/intent',{name,price:9900,mode:state.mode,policy:state.policy,terms:true,renew:state.mode==='public'});
 sessionStorage.setItem(reference,q.issueId);
 const r=await window.PortOne.requestIssueBillingKey({...q,redirectUrl:location.origin+location.pathname});
 if(r===undefined)return;
 if(r.code){await api('/reset',{issueId:q.issueId});fail('카드 등록이 완료되지 않았습니다.')}
 receive(r.billingKey,q.issueId);return '카드 등록 완료. 아직 결제하지 않았습니다.'
});
action('discard',async()=>{await api('/reset',{issueId:state.issue});card=null;sessionStorage.removeItem(reference);return '등록 요청을 종료했어요. 포트원에 이미 발급된 키는 삭제되지 않아요.'});
action('pay',async()=>{
 if(!card||state.issue!==card.issueId)fail('등록을 다시 확인하세요.');
 const payload={...card,charge:9900};card=null;$('confirm').hidden=true;
 const r=await api('/pay',payload);return r.paid?'9,900원 승인 확인. 아래에서 결제 내역을 확인하세요.':'미승인 또는 처리 중입니다. 아래에서 내역을 확인하세요.'
});
action('spRequest',async()=>{
 const r=await fetch('/api/scorepath-commerce/preflight/review',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','x-scorepath-check':'1'},body:'{}'});
 const result=await r.json().catch(()=>null);
 if(!r.ok||!result?.ok)fail('요청을 접수할 수 없어요. 구독 문의를 이용해 주세요.');
 return '구독 상담을 요청했어요. 아래 이메일로 문의하면 안내를 받을 수 있어요. 결제된 금액은 없어요.'
});
action('sync',async()=>{if(state.verified&&!state.ready&&!state.approved&&!state.active&&!state.pending&&!state.uncertain&&!state.renew&&!state.issue&&!state.orders.length)return '';await api('/sync',{});return '결제 내역을 새로고침했어요.'});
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
