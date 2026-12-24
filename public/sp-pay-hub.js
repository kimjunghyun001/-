(()=>{
function mount(){
 const host=document.querySelector('#spHubPricingV01,[data-sp-hub-section="pricing"]');
 if(!host)return;
 const cost=host.querySelector('.sp-pro .sp-plan-price');
 if(cost&&cost.textContent.includes('월'))cost.textContent='30일 9,900원';
 const grid=host.querySelector('.sp-plan-grid');
 if(!grid)return;
 let link=host.querySelector('#sp-pay-launch');
 if(!link){
 link=document.createElement('a');link.id='sp-pay-launch';link.href='/sp-pay.html';
 link.textContent='9,900원 이용권 · 결제 및 구독 관리';
 link.style.cssText='display:block;text-align:center;background:#2059cf;color:white;font-weight:700;padding:13px;border-radius:11px;margin:14px auto;text-decoration:none';
 grid.after(link);
 }
 for(const e of host.children){
 if(e===link||e===grid||e.contains(link)||e.contains(grid))continue;
 if(/PG 계약|연동 준비 중|결제 준비 중|결제 계약|구독 신청|모의 결제|자동갱신에 동의/.test(e.textContent)&&!e.hidden){e.hidden=true;e.style.setProperty('display','none','important')}
 }
}
let queue=false;
new MutationObserver(()=>{if(!queue){queue=true;requestAnimationFrame(()=>{queue=false;mount()})}}).observe(document.body,{subtree:true,childList:true});
mount()
})();
