'use strict';
(()=>{
const el=id=>document.getElementById(id), msg=t=>el('msg').textContent=t;
let state,busy=false;
async function api(path,data,root=false){
 const r=await fetch('/api/scorepath-commerce'+(root?'':'/preflight')+path,{credentials:'same-origin',cache:'no-store',method:data?'POST':'GET',headers:{'Content-Type':'application/json','x-scorepath-check':'1'},body:data?JSON.stringify(data):undefined});
 if(r.status===401){el('panel').hidden=true;throw Error('홈에서 로그인한 뒤 이 페이지를 다시 열어 주세요.')}
 const d=await r.json();if(!r.ok)throw Error(d.error||'요청을 처리할 수 없어요.');return d
}
function bind(id,f){el(id).onclick=()=>run(f)}
async function run(f){
 if(busy)return;busy=true;msg('처리 중…');el('panel').inert=true;
 try{const t=await f();await reload();msg(t||'')}catch(e){msg(e.message||'다시 시도해 주세요.')}finally{busy=false;el('panel').inert=false}
}
async function reload(){
 const s=state=await api('');el('panel').hidden=false;
 el('ref').textContent=s.ref;
 const support=s.support||'운영자';
 el('mail').textContent=s.verified?'이메일 확인 완료':s.mail?'코드는 10분 동안 유효해요.':support+'에 접수번호를 보내 가입 이메일로 인증코드를 요청하세요.';
 el('entry').hidden=s.verified;el('send').hidden=!s.mail;
 el('review').textContent=s.approved?'구매 자격 검토 완료':s.review==='pending'?'검토 중입니다. '+support+'에 접수번호로 문의하세요. 신분증은 여기로 보내지 마세요.':(s.review==='none'?'':'이전 요청이 승인되지 않았어요. ')+'운영자가 성인 여부 또는 법정대리인 동의 기록을 별도로 확인합니다.';
 el('request').disabled=!s.verified||s.approved||s.review==='pending';
 el('agree').checked=s.consent;el('consent').disabled=!s.approved||s.consent;
 el('card').hidden=!s.testAvailable||!s.consent||s.checked;
 el('pg').textContent=s.checked?'테스트 빌링키 확인 완료 · 청구 0원':!s.testAvailable?'테스트 전용 채널 연결 대기 중입니다.':s.consent?'10분 안에 등록을 마치세요.':'앞 단계를 완료하세요.';
 try{
 const a=await api('/status',null,true), h=await api('/history',null,true);
 el('sub').textContent=a.pending?'확인 중인 결제가 있어요.':a.betaAccess?'베타 이용 중':a.active?'이용 기한 '+new Date(a.periodEnd).toLocaleString('ko-KR'):'이용 중인 구독이 없어요.';
 el('cancel').hidden=!a.autoRenew||a.pending;
 el('history').textContent=h.payments.length?'':'결제 내역이 없어요.';
 for(const p of h.payments){
 const row=document.createElement('p');
 row.textContent=new Date(p.createdAt).toLocaleDateString('ko-KR')+' · '+Number(p.amount).toLocaleString('ko-KR')+'원 · '+({PAID:'결제 완료',REFUNDED:'환불 완료',SCHEDULED:'예약 기록',FAILED:'실패',CANCELLED:'취소',PENDING:'처리 중'}[p.status]||p.status)+' ';
 if(p.status==='PAID'){
 const rf=a.refunds.find(r=>r.paymentId===p.paymentId);
 if(rf)row.append('환불 상태 '+rf.status);
 else {const btn=document.createElement('button');btn.textContent='환불 신청';btn.onclick=()=>run(async()=>{const reason=prompt('운영자에게 보낼 신청 사유 (3자 이상)');if(!reason)return;await api('/refund-request',{paymentId:p.paymentId,reason},true);return '환불 요청을 접수했습니다. 운영자 확인 후 처리됩니다.'});row.append(btn)}
 }
 el('history').append(row)}
 }catch{el('cancel').hidden=true;el('sub').textContent='기존 내역을 불러오지 못했어요.'}
}
bind('send',async()=>{await api('/send',{});return '가입 이메일을 확인하세요.'});
bind('verify',async()=>{await api('/verify',{code:el('otp').value});el('otp').value='';return '이메일 확인 완료'});
bind('request',async()=>{await api('/review',{});return '검토 요청 완료'});
bind('refresh',async()=>{});
bind('consent',async()=>{await api('/agree',{price:state.price,policy:state.policy,confirmed:el('agree').checked});return '테스트 조건 확인 완료'});
bind('reset',async()=>{await api('/reset',{});return '테스트 확인 기록을 초기화했어요.'});
bind('cancel',async()=>{if(confirm('기존 구독의 자동 갱신을 해지할까요?'))return (await api('/cancel',{},true)).message});
bind('issue',async()=>{
 if(/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent))throw Error('카드 등록 테스트는 PC에서 진행하세요.');
 if(!window.PortOne)await new Promise((ok,no)=>{const tag=document.createElement('script');tag.src='https://cdn.portone.io/v2/browser-sdk.js';tag.onload=ok;tag.onerror=()=>no(Error('결제창을 불러올 수 없어요.'));document.head.append(tag)});
 const q=await api('/start',{fullName:el('name').value});el('name').value='';
 try{
 const r=await window.PortOne.requestIssueBillingKey(q);
 if(!r?.billingKey||r.code)throw Error('발급을 취소했거나 결제창을 지원하지 않는 환경입니다. PC에서 다시 시도하세요.');
 await api('/finish',{billingKey:r.billingKey,issueId:q.issueId});return '테스트 검증 완료 · 실제 청구 없음'
 }catch(e){await api('/reset',{}).catch(()=>{});throw e}
});
run(async()=>{});
})();
