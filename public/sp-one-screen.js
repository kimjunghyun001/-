(()=>{
'use strict';
const routes={'/sp-studio.html':'모의고사 문제생성','/sp-pay.html':'구독 및 결제 관리','/sp-family.html':'보호자 구독'};
const home=/^\/(index\.html)?$/.test(location.pathname);
const base=document.title;
let view,legal,previous;
function exit(){
 if(view?.scope?.getElementById('settings')?.disabled&&!confirm('출제 중이에요. 돌아가면 남은 묶음은 요청하지 않아요. 이미 요청한 분석 횟수는 사용될 수 있어요. 돌아갈까요?'))return;
 if(history.state?.spOne)history.back();
 else {history.replaceState(null,'',location.pathname+location.search);draw()}
}
function go(path){
 if(!routes[path]||!home)return;
 previous=document.activeElement;
 history.pushState({spOne:true},'','#'+path.slice(1,-5));draw()
}
function closeView(){
 const v=view;if(!v)return;
 view=null;v.ctl.abort();v.host.remove();
 for(const el of v.muted)el.inert=false;
 document.documentElement.style.overflow=v.overflow;
 document.title=base;
 if(previous?.isConnected)previous.focus({preventScroll:true});
 window.dispatchEvent(new Event('spOneReturn'))
}
async function read(url,signal){
 const r=await fetch(url,{signal,cache:'no-store',credentials:'same-origin'});
 if(!r.ok||new URL(r.url).origin!==location.origin||r.redirected)throw Error();
 return r.text()
}
function load(src,v){
 return new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=src;s.spOne=v;
  s.onload=()=>{s.remove();resolve()};s.onerror=()=>{s.remove();reject(Error())};
  document.head.append(s)
 })
}
async function draw(){
 legal?.close();closeView();
 if(!home)return;
 const path='/'+location.hash.slice(1)+'.html';
 if(!routes[path])return;
 const host=document.createElement('div'),root=host.attachShadow({mode:'open'}),ctl=new AbortController();
 const muted=[...document.body.children].filter(e=>e instanceof HTMLElement&&!e.inert&&!e.matches('script,style,link'));
 for(const el of muted)el.inert=true;
 const v=view={root,host,ctl,muted,overflow:document.documentElement.style.overflow,path};
 document.documentElement.style.overflow='hidden';
 host.id='spOneView';document.body.append(host);document.title=routes[path]+' | 스코어패스';
 root.innerHTML='<style>:host{position:fixed!important;inset:0!important;display:block!important;z-index:100000;background:#f4f7fc;overflow:auto;overscroll-behavior:contain;color:#172d50;font:16px/1.5 system-ui,sans-serif}#bar{display:flex;align-items:center;gap:16px;max-width:1020px;margin:auto;padding:12px 16px}#bar button{background:white;color:#1647ab;border:1px solid #d6e2f8;border-radius:12px;font:inherit;padding:9px 14px;cursor:pointer}#loading{padding:24px;text-align:center}@media print{:host{position:static!important;overflow:visible!important}#bar{display:none}}</style><div id="bar"><button type="button">← 돌아가기</button><strong></strong></div><div id="loading" role="status">불러오는 중…</div>';
 host.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation()});
 const back=root.querySelector('button');back.onclick=exit;back.focus({preventScroll:true});root.querySelector('strong').textContent=routes[path];
 try{
  const html=await read(path,ctl.signal);
  const page=new DOMParser().parseFromString(html,'text/html');
  const css=path==='/sp-studio.html'?await read('/sp-studio.css',ctl.signal):[...page.querySelectorAll('style')].map(s=>s.textContent).join('\n');
  if(view!==v)return;
  const area=document.createElement('div');root.append(area);
  const scope=v.scope=area.attachShadow({mode:'open'}),style=document.createElement('style');
  style.textContent=css+'\nbody{display:block}';
  page.querySelectorAll('script,base,iframe,object,embed').forEach(e=>e.remove());
  const body=v.body=document.importNode(page.body,true);
  if(path==='/sp-studio.html')body.querySelector('header')?.remove();
  if(path==='/sp-pay.html')body.querySelector('a[href="/"]')?.remove();
  scope.append(style,body);
  const files=path==='/sp-pay.html'?['sp-family-qr','sp-family-share','sp-pay']:[path.slice(1,-5)];
  for(const file of files){
   if(view!==v)return;
   await load('/'+file+'.js?v=one1',v)
  }
  root.getElementById('loading').remove()
 }catch{
  if(view!==v)return;
  const msg=root.getElementById('loading');msg.textContent='화면을 불러오지 못했어요. ';
  const a=document.createElement('a');a.href=path;a.dataset.direct='1';a.textContent='같은 탭에서 다시 열기';msg.append(a)
 }
}
async function policy(url){
 if(legal)return;
 const d=legal=document.createElement('dialog'),wrap=document.createElement('div');d.append(wrap);d.style.cssText='width:min(680px,92vw);padding:0;border:0;border-radius:18px;max-height:86dvh;overflow:auto';const s=wrap.attachShadow({mode:'open'});
 s.innerHTML='<style>:host{width:min(680px,92vw);padding:0;border:0;border-radius:18px;background:white;color:#142743;max-height:86dvh;overflow:auto;font:16px/1.7 system-ui;overflow-wrap:anywhere}:host::backdrop{background:#14284580}button{position:sticky;top:0;width:100%;background:#174eac;color:white;font:inherit;padding:11px;border:none;cursor:pointer}article{padding:18px}table{display:block;overflow:auto}</style><button>닫기</button><article>불러오는 중…</article>';
 s.querySelector('button').onclick=()=>d.close();d.onclose=()=>{if(legal===d)legal=null;d.remove()};
 document.body.append(d);d.showModal();
 const box=s.querySelector('article');
 try{
  const p=new DOMParser().parseFromString(await read(url.href),'text/html');
  p.querySelectorAll('script,style,link,form,iframe,object,embed,base,nav,header button').forEach(e=>e.remove());
  p.body.querySelectorAll('*').forEach(e=>{
   const href=e.getAttribute('href');
   for(const a of [...e.attributes])e.removeAttribute(a.name);
   if(href&&e.tagName==='A'){const u=new URL(href,url);if(['https:','http:','mailto:'].includes(u.protocol))e.href=u.href}
  });
  box.replaceChildren(...p.body.childNodes)
 }catch{box.innerHTML='문서를 불러오지 못했어요. <a data-direct="1">원문 열기</a>';box.querySelector('a').href=url.href}
}
window.addEventListener('click',e=>{
 if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 const el=e.composedPath().find(n=>n?.id==='spMakerTab'||n?.matches?.('a[href]'));
 if(!el||el.hasAttribute('download')||el.dataset.direct)return;
 const u=new URL(el.id==='spMakerTab'?'/sp-studio.html':el.href,location.href);
 if(u.origin!==location.origin)return;
 function take(){e.preventDefault();e.stopImmediatePropagation()}
 if(/^\/legal\/[\w.-]+\.html$/.test(u.pathname)){
  take();if(legal){const old=legal;legal=null;old.close()}policy(u);return
 }
 if(home&&routes[u.pathname]&&!u.search&&!u.hash){take();go(u.pathname);return}
 if(u.pathname==='/'&&el.textContent.includes('보호자 계정 로그인')){
  take();location.assign('/#family-login');return
 }
 if(view&&u.pathname==='/'&&!u.hash&&!u.search){take();exit();return}
 if(el.target==='_blank')el.target='_self'
},true);
window.addEventListener('popstate',draw);
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&view&&!legal&&!view.scope?.querySelector('dialog[open]')&&!document.querySelector('iframe'))exit()
});
function init(){
 const style=document.createElement('style');style.textContent='@media print{body:has(>#spOneView)>:not(#spOneView){display:none!important}html:has(#spOneView){overflow:visible!important}}';document.head.append(style);
 if(home&&location.hash==='#family-login'){
  history.replaceState(null,'',location.pathname);
  const card=document.getElementById('authCard'),shell=document.getElementById('appShell');
  if(card&&shell){
   const msg=document.createElement('p');msg.textContent='보호자 계정으로 로그인하면 구독 화면으로 돌아가요.';card.prepend(msg);
   const resume=()=>{if(card.hidden&&!shell.hidden&&typeof dashboardState!=='undefined'&&dashboardState?.user?.id){
    obs.disconnect();msg.remove();go('/sp-family.html')
   }};
   const obs=new MutationObserver(resume);obs.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});resume()
  }
 }else draw()
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init()
})();
