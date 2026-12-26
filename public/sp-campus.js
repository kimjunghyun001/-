(()=>{
'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const today=()=>new Date(Date.now()+32400000).toISOString().slice(0,10);
const iso=d=>d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);
const dayText=x=>{const n=Math.round((Date.parse(iso(x.date))-Date.parse(today()))/86400000);return (n?'D−'+n:'오늘')+' · '+iso(x.date).slice(5).replace('-','/')+' '+x.title+(x.grades.length?' ('+x.grades.join('·')+'학년)':'')};
const isExam=x=>/중간|기말|고사|지필|시험|모의평가|학력평가|정기평가|수능/.test(x.title);
const id=s=>s.office+'-'+s.code;
const regions='B10서울 C10부산 D10대구 E10인천 F10광주 G10대전 H10울산 I10세종 J10경기 K10강원 M10충북 N10충남 P10전북 Q10전남 R10경북 S10경남 T10제주'.split(' ');
async function api(path,params={},body){
 const r=await fetch('/api/sp-school'+path+'?'+new URLSearchParams(params),{cache:'no-store',signal:AbortSignal.timeout(11500),...(body?{method:'POST',headers:{'Content-Type':'application/json','x-sp-campus':'1'},body:JSON.stringify(body)}:{})});
 if(r.status===401)throw Error('로그인 후 학교를 검색해 주세요.');
 const value=await r.json().catch(()=>null);
 if(!r.ok||!value)throw Error(value?.error||'학교 정보를 불러오지 못했어요.');
 return value
}
const info=(s,type,extra={})=>api('/info',{school:id(s),type,...extra});
const message=e=>e.name==='Error'?e.message:'연결을 확인하고 다시 시도해 주세요.';
let boardOwner,version=0;
function updateBoard(force=false){
 const owner=typeof dashboardState==='undefined'?null:dashboardState?.user?.id;
 const shell=document.getElementById('appShell'),nav=document.getElementById('scorePathMainNavigationV01');
 const home=owner!=null&&shell&&!shell.hidden&&nav&&document.documentElement.dataset.scorepathMainTab==='home';
 if(!home){if(boardOwner!=null){version++;boardOwner=null;document.getElementById('spCampusBoard')?.remove()}return}
 if(!force&&boardOwner===owner)return;
 boardOwner=owner;const seq=++version;
 document.getElementById('spCampusBoard')?.remove();
 (async()=>{
  const {school:s,owner:who}=await api('/mine');
  if(!s||seq!==version||String(owner)!==String(who))return;
  const exams=(await info(s,'events')).filter(isExam);
  if(seq!==version||!exams.length)return;
  const card=document.createElement('button');card.type='button';card.id='spCampusBoard';
  card.style.cssText='display:block;text-align:left;width:100%;background:#eff6ff;border:1px solid #bfdbfe;color:#163b78;border-radius:16px;padding:16px;margin:0 0 16px;font:600 15px/1.65 system-ui;white-space:normal';
  card.textContent=s.name+' · 나이스 학사일정　'+dayText(exams[0])+'　›';
  card.onclick=()=>document.querySelector('[data-main-tab="studio"]')?.click();
  nav.after(card)
 })().catch(()=>{})
}
window.addEventListener('spNativeTab',()=>updateBoard());
new MutationObserver(()=>updateBoard()).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-scorepath-main-tab']});
window.mountScorePathCampus=(host,owner,$)=>{
 host.innerHTML=`<style>
 .campus{min-width:0;font-size:14px;overflow-wrap:anywhere}.campus button,.campus input,.campus select{width:100%;padding:10px;font-size:14px;min-width:0;margin:0}.campus button{cursor:pointer}.campus [hidden]{display:none!important}
 .campus .pair{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}.campus .stack{display:grid;gap:8px}
 .campus .scroll{overflow-y:auto;max-height:288px;overscroll-behavior:contain;scrollbar-gutter:stable}
 .campus .item{border-bottom:1px solid #e3eaf5;padding:11px 0;line-height:1.65;white-space:pre-line}.campus .item button{margin:6px 0;color:#154abe;background:#f4f8ff}
 .campus .selected{background:#eff5ff;border-radius:14px;padding:13px;color:#123970;margin-bottom:14px}
 .campus .tagline{font-size:12px;margin-top:9px;color:#546789}.campus button[aria-pressed=true]{background:#204fc3;color:white}
 </style><div class="campus"><h2>우리 학교</h2><div data-mine></div>
 <details data-search open><summary>학교 찾기</summary><form id="school" class="stack">
 <select aria-label="지역"><option value="">전국</option>${regions.map(r=>'<option value="'+r.slice(0,3)+'">'+r.slice(3)+'</option>').join('')}</select>
 <input type="search" required minlength="2" maxlength="40" placeholder="학교 이름 두 글자 이상" aria-label="학교 이름"><button class="main">학교 검색</button></form>
 <div class="tagline">내 학교는 계정에 저장돼요. 학교 검색과 시간표 조회 시 나이스에 학교명 또는 학교 코드와 조회 조건을 보내요.</div>
 <div id="schools" class="scroll" aria-live="polite"></div></details>
 <div data-state role="status"></div><div class="tagline">출처 · <a href="https://open.neis.go.kr/" target="_blank" rel="noopener">나이스 교육정보 개방 포털</a></div></div>`;
 const get=q=>host.querySelector(q),mine=get('[data-mine]'),search=get('[data-search]'),form=get('form'),out=get('#schools'),state=get('[data-state]');
 let school=null,seq=0,rev=0,writing=false;
 if(owner==null){state.textContent='로그인 후 이용할 수 있어요.';search.hidden=true;return}
 const website=s=>/^https?:\/\//i.test(s.url)?'<br><a target="_blank" rel="noopener noreferrer" href="'+esc(s.url)+'">학교 홈페이지 ↗</a>':'';
 form.onsubmit=async e=>{
  e.preventDefault();const btn=form.querySelector('button');btn.disabled=true;state.textContent='';out.textContent='검색 중…';
  try{
   const rows=await api('',{q:form.querySelector('input').value.trim(),office:form.querySelector('select').value});
   out.innerHTML=rows.map((s,i)=>'<div class="item"><strong>'+esc(s.name)+'</strong><br>'+esc(s.address)+website(s)+'<button type="button" data-select="'+i+'">내 학교로 저장</button></div>').join('')||'검색 결과가 없어요. 지역이나 학교명을 확인하세요.';
   out.scrollTop=0;out.querySelectorAll('button').forEach(b=>b.onclick=()=>save(rows[+b.dataset.select]))
  }catch(x){out.textContent=message(x)}finally{btn.disabled=false}
 };
 async function save(s){
  if(writing)return;
  if(!s&&!confirm('계정에 저장된 학교를 삭제할까요?'))return;
  rev++;writing=true;state.textContent='저장 중…';
  try{const result=await api('/mine',{}, {owner,school:s?id(s):null});school=result.school;out.replaceChildren();form.reset();draw();state.textContent=s?'내 학교로 저장했어요.':'저장한 학교를 삭제했어요.';updateBoard(true)}
  catch(e){state.textContent=message(e)}finally{writing=false}
 }
 function draw(){
  ++seq;mine.replaceChildren();search.open=!school;if(!school)return;
  const s=school;
  mine.innerHTML=`<div class="selected"><strong>${esc(s.name)}</strong><br>${esc(s.address)}${website(s)}
  <div class="pair"><button data-change>변경</button><button data-delete>삭제</button></div></div>
  <div class="pair"><button data-type="events">학사일정</button><button data-type="majors">학과</button><button data-type="meals">급식</button><button data-type="classes">시간표</button></div>
  <form data-filter hidden><input aria-label="조회 날짜" type="date" value="${today()}" required>
  <div class="pair" data-room><select aria-label="학년">${Array.from({length:s.kind==='초등학교'?6:3},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+'학년</option>').join('')}</select><input aria-label="반" placeholder="반 (예: 1)" maxlength="24" value="1"></div>
  <button>조회</button></form><div data-output class="scroll" aria-live="polite"></div>
  <button data-paper class="main" style="margin:12px 0">기출자료로 문제 만들기</button>
  <div data-help class="tagline">기출 사진 또는 PDF는 직접 첨부해 주세요. 학교명은 자동 전송되지 않아요.</div>`;
  get('[data-change]').onclick=()=>{search.open=true;form.querySelector('input').focus()};
  get('[data-delete]').onclick=()=>save(null);
  get('[data-paper]').onclick=()=>{
   $('newAI').click();const b=$('modes').children[5];if(b.getAttribute('aria-pressed')!=='true')b.click();
   $('file').focus();$('file').scrollIntoView({block:'center'})
  };
  let selected='events';
  const filter=get('[data-filter]'),box=get('[data-output]');
  async function load(type){
   selected=type;const n=++seq;
   mine.querySelectorAll('[data-type]').forEach(b=>b.setAttribute('aria-pressed',String(type===b.dataset.type)));
   filter.hidden=!['classes','meals'].includes(type);get('[data-room]').hidden=type!=='classes';
   box.textContent='불러오는 중…';
   try{
    const params=filter.hidden?{}:{date:filter.querySelector('[type=date]').value.replaceAll('-','')};
    if(type==='classes')Object.assign(params,{grade:filter.querySelector('select').value,room:filter.querySelector('[data-room] input').value.trim()});
    const rows=await info(s,type,params);if(n!==seq)return;
    const line=t=>'<div class="item">'+esc(t)+'</div>';
    if(type==='events'){
     const next=rows.find(isExam);
     box.innerHTML='<p><b>'+(next?esc(dayText(next)):'향후 120일 내 등록된 시험 일정이 없어요.')+'</b></p>'+rows.filter(e=>e!==next).map(e=>line(dayText(e))).join('')
    }else box.innerHTML=rows.map(x=>line(type==='meals'?x.title+' · '+x.energy+'\n'+x.text:type==='classes'?x.period+'교시 · '+x.subject+(x.major?' · '+x.major:''):x)).join('')||({classes:'해당 날짜와 학급에 등록된 시간표가 없어요. 반 이름도 확인하세요.',majors:'공개된 학과 정보가 없어요.',meals:'이 날짜에 등록된 급식이 없어요.'})[type];
    box.scrollTop=0
   }catch(e){if(n===seq)box.textContent=message(e)}
  }
  filter.onsubmit=e=>{e.preventDefault();load(selected)};
  mine.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>load(b.dataset.type));
  load('events')
 }
 api('/mine').then(v=>{if(!rev&&String(v.owner)===String(owner)){school=v.school;draw()}}).catch(e=>{if(!rev)state.textContent=message(e)})
};
updateBoard()
})();
