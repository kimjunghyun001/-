(()=>{
 const attach=()=>{
  const nav=document.getElementById('scorePathMainNavigationV01');
  const review=nav?.querySelector('[data-main-tab="review"]');
  if(!review||nav.querySelector('#spMakerTab'))return;
  const b=document.createElement('button');
  b.type='button';b.id='spMakerTab';b.setAttribute('aria-label','모의고사 문제생성');
  b.innerHTML='<span aria-hidden="true">📝</span><span>모의고사 문제생성</span>';
  b.onclick=()=>location.assign('/sp-studio.html');
  review.after(b)
 };
 new MutationObserver(attach).observe(document.body,{childList:true,subtree:true});attach()
})();
(()=>{
 let last;
 const show=async()=>{
  const id=typeof dashboardState==='undefined'?null:dashboardState?.user?.id;
  const root=document.getElementById('welcomeText');
  if(id===last&&root)return;
  last=id;document.getElementById('spTip')?.remove();
  if(!root||id==null)return;
  try{
   const k=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('exam:'+id))),v=>v.toString(16).padStart(2,'0')).join('');
   const rec=JSON.parse(localStorage.getItem('sp.studio.2.'+k)||'[]')[0];
   if(!rec||last!==id)return;
   const tip=document.createElement('a');tip.id='spTip';tip.href='/sp-studio.html';
   tip.textContent='최근 모의고사 '+rec.score+'점 · '+(rec.weak?rec.weak+'부터 복습하기':'다음 시험 만들기');
   root.after(tip)
  }catch{}
 };
 new MutationObserver(show).observe(document.body,{childList:true,subtree:true});show();
 window.addEventListener('spOneReturn',()=>{last=undefined;show()});window.addEventListener('pageshow',()=>{last=undefined;show()})
})();
