// SP_NATIVE_STUDIO_V1
(()=>{
 let current;
 const active=()=>document.documentElement.dataset.scorepathMainTab==='studio';
 const user=()=>typeof dashboardState==='undefined'?null:dashboardState?.user?.id;
 function dispose(){
  if(!current)return;
  current.ctl.abort();current.host.remove();current=null
 }
 function update(){
  const shell=document.getElementById('appShell'),nav=document.getElementById('scorePathMainNavigationV01');
  if(current&&(current.owner!==user()||!current.host.isConnected||!shell||shell.hidden))dispose();
  if(!shell||shell.hidden||!nav||!active())return;
  if(current)return;
  const host=document.createElement('div');host.id='cardStudioNative';nav.after(host);
  const scope=host.attachShadow({mode:'open'}),body=document.createElement('body');
  const link=document.createElement('link');link.rel='stylesheet';link.href='/sp-studio.css';
  const style=document.createElement('style');style.textContent='body{display:block;background:transparent}main{width:100%;padding:0;margin:0 auto}section,article{min-width:0}input,select,textarea{max-width:100%} @media(max-width:550px){section{padding:12px}.hero{padding:17px}h1{font-size:22px}}';
  body.innerHTML='<main><section id="stage" aria-label="모의고사 문제생성">시험 준비 중…</section><aside id="side"></aside></main>';
  scope.append(link,style,body);
  const v=current={scope,host,body,owner:user(),path:'/sp-studio.html',ctl:new AbortController(),native:true};
  const script=document.createElement('script');script.spOne=v;script.src='/sp-studio.js?v=native1';
  script.onload=()=>script.remove();
  script.onerror=()=>{script.remove();if(v!==current)return;const btn=document.createElement('button');btn.textContent='모의고사 다시 불러오기';btn.onclick=()=>{dispose();update()};scope.getElementById('stage').replaceChildren(btn)};
  document.head.append(script)
 }
 window.addEventListener('spNativeTab',()=>{
  update();
  if(active())window.scrollTo(0,0);
  else window.dispatchEvent(new Event('spOneReturn'))
 });
 new MutationObserver(update).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-scorepath-main-tab']});
 update()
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
   const tip=document.createElement('a');tip.id='spTip';tip.href='#';tip.onclick=e=>{e.preventDefault();document.getElementById('spStudioMainTab')?.click()};
   tip.textContent='최근 모의고사 '+rec.score+'점 · '+(rec.weak?rec.weak+'부터 복습하기':'다음 시험 만들기');
   root.after(tip)
  }catch{}
 };
 new MutationObserver(show).observe(document.body,{childList:true,subtree:true});show();
 window.addEventListener('spOneReturn',()=>{last=undefined;show()});window.addEventListener('pageshow',()=>{last=undefined;show()})
})();
