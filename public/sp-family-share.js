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
 const box=scope.getElementById('spShare');
 if(!box)return;
 box.innerHTML=`<h2>부모님께 결제 요청하기</h2>
 <p id="shareIntro">보호자가 직접 구독하면 이 계정에 Pro가 적용돼요.</p>
 <button id="makeRequest">24시간 결제 링크 만들기</button>
 <div id="shareTools" hidden>
 <p id="shareCode" style="font-weight:700;color:#2159cf"></p><small id="shareExpiry"></small>
 <button id="shareNative">카카오톡 등으로 공유</button>
 <div style="display:flex;gap:8px"><button id="copyLink" class="alt">링크 복사</button><button class="alt" id="showQR">QR 코드</button></div>
 <canvas id="shareQR" hidden style="width:100%;max-width:280px;margin:auto" aria-label="결제 요청 QR 코드"></canvas>
 <p><a id="sendSms">문자로 보내기</a></p>
 <small>부모님께만 보내세요. 새 링크를 만들면 이전 링크는 만료돼요.</small>
 </div><button id="killRequest" class="alt">이전 요청 취소</button>
 <p role="status" id="shareResult"></p>`;
 const $=id=>scope.getElementById(id),say=t=>$('shareResult').textContent=t;
 let state,link='',msg='',last,expires;
 function clear(){link=msg='';$('shareTools').hidden=true;$('shareQR').hidden=true;$('sendSms').removeAttribute('href');$('makeRequest').textContent='24시간 결제 링크 만들기'}
 listen(window,'sp-family-state',e=>{
  state=e.detail;
  box.hidden=!(state.verified&&state.mode==='public'&&!state.active&&!state.pending&&!state.renew&&!state.uncertain&&(!state.issue||state.familyBusy)&&!state.checkoutPaused);
  if(last!==state.ref||box.hidden){clear();say('')} last=state.ref;
  $('makeRequest').hidden=!!state.familyBusy;
  $('shareIntro').textContent=state.familyBusy?'카드 등록 중이에요. 취소하면 보호자는 이 요청으로 결제할 수 없어요.':state.identityAvailable?'성인 보호자가 본인인증 또는 성인 확인 계정으로 결제하면 이 계정에 Pro가 적용돼요.':'지금은 이미 성인 확인을 마친 보호자 계정으로만 결제할 수 있어요.'
 });
 async function request(op){
  const ref=last;box.inert=true;say('처리 중…');
  try{
   const res=await fetch('/api/sp-family/'+op,{method:'POST',headers:{'Content-Type':'application/json','x-sp-family':'1'},body:'{}',cache:'no-store'});
   const x=await res.json();if(!res.ok)throw Error(x.error||'상태를 다시 확인하세요.');
   clear();if(last!==ref)return;
   if(x.cancelled){say('요청을 취소했어요.');$('sync').click();return}
   link=loc.origin+'/sp-family.html#r='+x.link;
   msg='스코어패스 Pro 결제 요청 · 30일마다 9,900원 · 요청번호 '+x.code;
   $('shareTools').hidden=false;$('makeRequest').textContent='새 링크로 교체';
   $('shareCode').textContent='요청번호 '+x.code;
   expires=x.until;
   $('shareExpiry').textContent=new Date(expires).toLocaleString('ko-KR')+'까지 유효';
   $('sendSms').href='sms:' + (/iPhone|iPad/.test(navigator.userAgent)?'&':'?')+'body='+encodeURIComponent(msg+'\n'+link);
   say('부모님과 요청번호를 확인해 주세요.')
  }catch(e){say(e.message)}finally{box.inert=false}
 }
 $('makeRequest').onclick=()=>request('create');
 $('killRequest').onclick=()=>{if(confirm('공유한 링크와 진행 중인 보호자 카드 등록 요청을 취소할까요?'))request('revoke')};
 async function copy(){try{await navigator.clipboard.writeText(link);say('링크를 복사했어요. 카카오톡에 붙여넣어 주세요.')}catch{prompt('아래 링크를 복사하세요.',link)}}
 $('copyLink').onclick=copy;
 $('shareNative').onclick=async()=>{if(!navigator.share)return copy();try{await navigator.share({title:'스코어패스 Pro',text:msg,url:link})}catch(e){if(e.name!=='AbortError')await copy()}};
 $('showQR').onclick=()=>{const el=$('shareQR');if(!el.hidden){el.hidden=true;return}
 try{window.drawFamilyQR(el,link);el.hidden=false}catch{say('링크 복사를 이용해 주세요.')}};
 let checking=false;
 async function check(){
  if(box.hidden||!link||checking||document.hidden)return;
  if(Date.now()>=expires){clear();say('공유 링크가 만료됐어요.');return}
  checking=true;
  try{const res=await fetch('/api/sp-pay',{cache:'no-store'});if(!res.ok)return;const s=await res.json();
   if(s.active||s.ref!==last){clear();refresh()}
  }catch{}finally{checking=false}
 }
 repeat(check,15000);listen(window,'focus',check)
})();

})(document.currentScript?.spOne);
