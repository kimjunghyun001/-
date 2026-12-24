'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 let current,busy=false,until=0;
 function countdown(){
   const wait=Math.ceil((until-Date.now())/1000);
   el('send').disabled=wait>0;
   el('send').textContent=wait>0?wait+'초 후 재발송 가능':'가입 이메일로 인증코드 받기';
 }
 async function api(path='',body){
   const r=await fetch('/api/scorepath-commerce/preflight'+path,{credentials:'same-origin',cache:'no-store',method:body?'POST':'GET',headers:{'Content-Type':'application/json','x-scorepath-check':'1'},body:body?JSON.stringify(body):undefined});
   if(r.status===401){el('panel').hidden=true;throw Error('홈에서 로그인한 뒤 다시 열어 주세요.')}
   const d=await r.json();
   if(!r.ok)throw Error(d.error||'잠시 후 다시 확인해 주세요.');
   return d
 }
 function draw(s){
   current=s;
   const pending=s.review==='pending',done=s.approved&&s.verified;
   el('mail').textContent=s.verified?'가입 이메일 확인 완료':s.mail?'아래 버튼을 누르면 가입한 이메일로 코드를 보내요.':'아래 고객지원으로 접수번호를 보내 인증코드를 요청해 주세요.';
   el('send').hidden=s.verified||!s.mail;
   el('entry').hidden=s.verified;
   el('review').textContent=!s.verified?'이메일을 먼저 확인해 주세요.':done?'구매 자격 확인이 끝났어요. 결제 관리에서 이용권 판매 상태를 확인하세요.':pending?'검토 요청이 접수됐어요. 아래 고객지원으로 접수번호를 보내 확인 절차를 안내받으세요.':s.review==='none'?'운영자가 성인 여부 또는 필요한 법정대리인 동의 기록을 확인해요.':'이전 요청이 승인되지 않았어요. 고객지원에 문의하거나 다시 요청할 수 있어요.';
   el('request').hidden=!s.verified||done||pending;
   el('back').hidden=!done;
   el('ref').textContent=s.ref;
   const contact=el('support');
   contact.replaceChildren();
   if(/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(s.support)){
     const a=document.createElement('a');
     a.textContent=s.support;
     a.href='mailto:'+s.support+'?subject='+encodeURIComponent('스코어패스 '+(s.verified?'구매 자격 문의':'인증코드 요청'))+'&body='+encodeURIComponent('접수번호 '+s.ref);
     contact.append(a);
   }else contact.textContent='홈 하단의 고객지원 이메일을 이용해 주세요.';
   el('panel').hidden=false;
 }
 async function run(action){
   if(busy)return;
   busy=true;el('panel').inert=true;el('notice').textContent='확인 중…';
   try{
     const note=await action();
     const s=await api();
     if(current&&current.ref!==s.ref)el('otp').value='';
     draw(s);el('notice').textContent=note||'';
   }catch(e){el('notice').textContent=e.message||'다시 시도해 주세요.'}
   finally{el('panel').inert=false;busy=false}
 }
 const reload=()=>run(()=>null);
 el('send').onclick=()=>run(async()=>{await api('/send',{});until=Date.now()+60000;countdown();return '발송을 요청했어요. 스팸함도 확인해 주세요.'});
 el('entry').onsubmit=e=>{e.preventDefault();run(async()=>{
   const code=el('otp').value.trim();
   if(!/^[a-f0-9]{24}$/i.test(code))throw Error('이메일로 받은 24자리 인증코드를 붙여 넣어 주세요.');
   if(code.toLowerCase()===current.ref)throw Error('접수번호를 입력했어요. 이메일에 있는 인증코드를 사용해 주세요.');
   await api('/verify',{code});el('otp').value='';return '이메일을 확인했어요.'
 })};
 el('request').onclick=()=>run(async()=>{await api('/review',{});return '검토 요청을 보냈어요.'});
 el('reload').onclick=reload;
 window.addEventListener('pageshow',e=>{if(e.persisted){el('panel').hidden=true;reload()}});
 setInterval(countdown,1000);reload();
})();
