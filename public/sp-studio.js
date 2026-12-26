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
 // SP_NATIVE_STUDIO_V1
 const up=()=>container?.native?(container.host.offsetWidth&&window.scrollTo(0,0)):container?container.host.scrollTo(0,0):window.scrollTo(0,0);
 const refresh=()=>signal?.aborted?undefined:container?window.dispatchEvent(new PopStateEvent('popstate')):location.reload();
'use strict';
(async()=>{
const $=id=>scope.getElementById(id),stage=$('stage'),side=$('side');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const norm=v=>String(v??'').trim().normalize('NFC').replace(/−/g,'-').replace(/[０-９]/g,c=>String(c.charCodeAt(0)-65296));
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const clock=n=>[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':');
const read=(s,k,def)=>{try{return JSON.parse(s.getItem(k))??def}catch{return def}};
const write=(s,k,v)=>{try{s.setItem(k,JSON.stringify(v));return true}catch{return false}};
let data,err=false,active=false,timer,run,qs,records,key,bank=[],who='guest',storeOK=true;
try{const res=await fetch('/api/auth/me',{cache:'no-store',signal:AbortSignal.timeout(12000)});
 if(signal?.aborted)return;if(res.ok){data=(await res.json()).dashboard;if(data?.user?.id==null||!Array.isArray(data.wrongNotes))throw Error()}
 else if(res.status!==401)err=true
}catch{data=null;err=true}
if(data){
 const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
 who=await hash('exam:'+data.user.id);
 const seen=new Set();
 for(const [list,solved] of [[data.wrongNotes,false],[data.solvedNotes||[],true]])for(const n of list){
  const p=String(n.problem||'').trim(),a=String(n.correctAnswer??'').trim(),img=n.problemImageKey||'',s=n.subject||'기타';
  if(!a||(!p&&!img))continue;
  const z=JSON.stringify([s,img||p]);if(seen.has(z))continue;seen.add(z);
  bank.push({s,p,a,img,c:n.concept||s,e:n.solution||n.reason||'',solved,weight:Number(n.repeatWrongCount)||1,id:hash(JSON.stringify([z,n.id,a]))})
 }
}
await Promise.all(bank.map(async q=>{q.id=await q.id}));
key='sp.studio.2.'+who;
records=read(localStorage,key,[]);
function samples(){
 const rand=n=>1+Math.floor(Math.random()*n),set=[];
 for(let i=1;i<=5;i++){
 const a=rand(6)+1,b=rand(8),x=rand(10)+i;
 const add=(c,p,y,e)=>set.push({s:'수학',p,c,a:String(y),e,opts:shuffle([y,y+1,y-1,y+3,y+5]).map(String)});
 add('일차방정식',a+'x + '+b+' = '+(a*x+b)+'일 때 x의 값은?',x,'양변에서 '+b+'을 빼고 '+a+'로 나누면 x = '+x);
 add('등차수열','첫째항이 '+b+', 공차가 '+a+'인 등차수열의 제'+(i+4)+'항은?',b+a*(i+3),'일반항은 첫째항 + (항 번호 − 1) × 공차이므로 '+b+' + '+(i+3)+' × '+a);
 add('미분','f(x) = '+a+'x² + '+b+'x + '+i+'일 때 f′('+x+')의 값은?',2*a*x+b,'f′(x) = '+(2*a)+'x + '+b+'에 '+x+'을 대입하세요.');
 add('확률','1부터 '+(x*a)+'까지의 자연수 중 하나를 같은 확률로 뽑는다. '+a+'의 배수일 확률을 1/n으로 쓸 때 n은?',a,'배수는 '+x+'개이므로 확률은 '+x+'/'+(x*a)+' = 1/'+a);
 }
 return [...new Map(set.map(q=>[q.p,q])).values()]
}
function paint(body,right=''){stage.innerHTML=body;side.innerHTML=right;up()}
function historyBox(){return '<article><h2>최근 성적</h2>'+(records.length?records.slice(0,5).map(r=>'<div class="line"><small>'+esc(r.date)+' · '+esc(r.label)+'</small><div class="row"><b>'+esc(r.score)+'점</b><small>'+esc(r.hit)+' / '+esc(r.n)+' 정답</small></div></div>').join('')+'<button id="clear" class="full">성적 기록 삭제</button>':'<p class="sub">첫 시험을 마치면 이곳에 점수가 표시돼요.</p>')+'<small>이 브라우저에만 저장돼요.</small></article>'}
let practice=false,auto=false,promptLock=false;
const opts=a=>a.map(x=>'<option>'+esc(x)+'</option>').join('');
async function send(route,payload){if(signal?.aborted)throw Error('화면을 닫았어요.');
 const r=await fetch('/api/sp-studio/'+route,{method:'POST',headers:{'Content-Type':'application/json','x-sp-studio':'1'},body:JSON.stringify({...payload,owner:data.user.id}),signal:AbortSignal.timeout(245000)});
 const v=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(v.error||'서버 연결을 확인하세요.');return v
}
function studio(){
 const subjects=[...new Set([...bank.map(q=>q.s),'수학','영어','국어','과학','한국사','전기기능사','3D프린터운용기능사'])];
 const modes=['시험 범위','AI 맞춤','오답 집중','사진 변형','PDF 자료','학교 기출 분석','자격증','직접 요청'];
 const hints=['예시  고2 도함수의 활용, 극댓값과 극솟값','저장된 오답의 취약 개념을 골라 새로운 문제를 만들어요.','반복해서 틀린 문제의 조건과 숫자를 바꿔요.','사진 속 문제의 핵심 개념을 새로운 상황에 적용해요.','첨부한 자료의 핵심 내용을 요약하고 문제를 만들어요.','올린 시험지의 유형을 분석해 예상문제를 만들어요.','예시  전기기능사 필기, 직류 회로와 옴의 법칙','예시  영어 관계대명사 문법을 수능형으로 출제해 줘'];
 stage.insertAdjacentHTML('afterbegin',`<div class="hero"><span class="tag">SCOREPATH &nbsp; / &nbsp; 실전 연습</span><h1>모의고사 문제생성</h1><p>내가 공부한 범위로 시험지를 만들어 보세요.</p></div>
 <div id="tabs"><button id="newAI">AI로 출제</button><button id="offline">저장 문제 · 연습</button></div>
 <form id="make"><fieldset id="settings"><h2>어떤 자료로 만들까요?</h2>
 <div id="modes">${modes.map((m,i)=>'<button type="button" aria-pressed="'+(i===0)+'">'+m+'</button>').join('')}</div>
 <label>과목 또는 자격증<input id="subject" list="subjects" maxlength="36" required><datalist id="subjects">${opts(subjects)}</datalist></label>
 <label>범위와 요청 사항<textarea id="range" rows="3" maxlength="900"></textarea></label>
 <p id="hint" class="sub"></p><label id="upload" hidden>자료 한 개 · 3MB 이하<input type="file" id="file"></label>
 <details id="preview" hidden open><summary>출제에 사용할 오답</summary><p id="sources" class="sub"></p></details>
 <div class="split"><label>난이도<select id="level">${opts(['기초','쉬움','보통','어려움','최상'])}</select></label><label>유형<select id="kind">${opts(['객관식','단답형','서술형','혼합'])}</select></label>
 <label>문항 수<select id="howmany">${opts([1,3,5,10,15,20,30])}</select></label><label>제한 시간(분)<input id="mins" type="number" min="1" max="180" required value="15"></label></div>
 <label>풀이 방식<select id="style"><option>실전 · 제출 후 해설</option><option>연습 · 문제별 힌트와 해설</option></select></label>
 <div class="panel" id="cost"></div>
 <label class="tick"><input type="checkbox" id="saveMiss" checked>채점 확정 시 새 오답을 내 오답노트에 저장</label>
 <p class="sub">과목·요청 사항과 선택한 자료는 출제 시 OpenAI에 전송돼요. 이름, 연락처, 학번을 지운 자료만 올려 주세요. 생성된 문제와 해설에는 오류가 있을 수 있어요.</p>
 <button class="full main" id="generate">시험지 만들기</button></fieldset><div id="msg" role="status"></div></form>`);
 const ai=$('make'),local=$('local'),buttons=[...$('modes').children];
 let selected=0;
 function tab(on){ai.hidden=!on;local.hidden=on;$('newAI').classList.toggle('chosen',on);$('offline').classList.toggle('chosen',!on)}
 $('newAI').onclick=()=>tab(true);$('offline').onclick=()=>tab(false);
 tab(!!data);$('subject').value=subjects[0];$('howmany').value='5';$('level').value='보통';
 function sync(){
  const notes=[1,2].includes(selected),upload=[3,4,5].includes(selected);
  $('preview').hidden=!notes;$('upload').hidden=!upload;$('file').required=upload;
  $('range').required=!notes&&!upload;
  const list=bank.filter(q=>q.s===$('subject').value.trim()&&!q.solved).sort((a,b)=>b.weight-a.weight).slice(0,5);
  $('sources').textContent=list.map(q=>q.c+' ×'+q.weight+(selected===2?' '+q.p.slice(0,140):'')).join('\n').slice(0,650)||'이 과목에 저장된 오답이 없어요.';
  $('cost').textContent='최대 AI 분석 '+Math.ceil(+$('howmany').value/5)+'회 사용 · 5문항씩 생성하고 검산해요. 검산에서 제외된 문제는 빠질 수 있어요.';
  $('generate').disabled=notes&&!list.length;
  $('hint').textContent=hints[selected];
 }
 buttons.forEach((b,i)=>b.onclick=()=>{
  selected=i;buttons.forEach(c=>c.setAttribute('aria-pressed',String(b===c)));
  $('file').value='';$('file').accept=i===4?'application/pdf':i===3?'image/jpeg,image/webp,image/png':'image/jpeg,image/png,image/webp,application/pdf';
  if(i===6)$('subject').value='전기기능사';
  sync()
 });
 $('howmany').onchange=sync;$('subject').oninput=sync;sync();
 ai.onsubmit=async e=>{
  e.preventDefault();if(promptLock)return;
  if(!data){$('msg').innerHTML='<a href="/">로그인 후 이용해 주세요.</a>';return}
  const subject=$('subject').value.trim(),mode=modes[selected],count=+$('howmany').value;
  const range=[$('range').value.trim(),!$('preview').hidden?$('sources').textContent:''].filter(Boolean).join('\n')||hints[selected];
  const f=$('upload').hidden?null:$('file').files[0];
  if(f&&(f.size>3*1024*1024||!$('file').accept.split(',').includes(f.type))){$('msg').textContent='파일 형식과 크기를 확인해 주세요.';return}
  const list=[],summaries=[];let error='';
  $('settings').disabled=promptLock=true;$('offline').disabled=true;
  try{
   const file=f?await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>no(Error('파일 읽기 실패'));reader.readAsDataURL(f)}):'';
   for(let i=0;i<count;i+=5){
    $('msg').textContent='문제 생성 및 검산 중… '+(1+i/5)+' / '+Math.ceil(count/5)+' 묶음 · 창을 유지해 주세요.';
    const avoid=list.slice(-6).map(q=>q.p.slice(0,75)).join(' / ');
    const v=await send('make',{subject,mode,range:range.slice(0,1080)+(avoid?'\n이전 문제와 겹치지 않게 출제. 이전 문제 '+avoid:''),type:$('kind').value,level:$('level').value,n:Math.min(count-i,5),confirm:true,file});
    for(const q of v.items)if(!list.some(old=>norm(old.p)===norm(q.p)))list.push(q);
    if(v.summary)summaries.push(v.summary)
   }
  }catch(x){error=x.message}
  finally{$('settings').disabled=promptLock=false;$('offline').disabled=false}
  $('msg').textContent=error;
  if(!list.length)return;
  practice=$('style').selectedIndex===1;auto=$('saveMiss').checked;
  const mins=+$('mins').value;
  paint('<div class="hero"><span class="tag">출제 완료</span><h1>'+esc(subject)+' · '+list.length+'문항</h1><p>'+mins+'분 · '+(practice?'연습':'실전')+' · '+esc(mode)+'</p></div>'+
  (list.length<count?'<p class="panel">요청한 '+count+'문항 중 '+list.length+'문항을 준비했어요. '+esc(error)+'</p>':'')+
  '<p>시험 시작을 누르면 시간이 흘러요. 서술형은 제출 후 직접 채점해 주세요.</p><button class="main full" id="launch">시험 시작</button><button class="full" id="print">시험지 인쇄 / PDF 저장</button><button class="full" id="reset">다시 설정</button>',
  '<article><h2>학습 자료</h2><details><summary>핵심 요약 보기</summary><p class="ans">'+esc([...new Set(summaries)].join('\n'))+'</p></details><small>실전처럼 보려면 요약은 시험 뒤에 읽어 보세요.</small></article>');
  $('launch').onclick=()=>begin(list,mins,subject+' · '+mode,summaries);
  $('print').onclick=()=>printSheet(list,subject);$('reset').onclick=setup
 }
}
function printSheet(list,label){
 const page=document.createElement('div');page.id='sheet';
 page.innerHTML='<h1>'+esc(label)+' 모의고사</h1>'+list.map((q,i)=>'<section><b>'+(i+1)+'번</b>'+question(q)+(q.opts||[]).map((o,j)=>'<p>'+'①②③④⑤'[j]+' '+esc(o)+'</p>').join('')+'<p>답　___________________</p></section>').join('');
 (container?.body||document.body).append(page);window.print();page.remove()
}
function supplements(){
 const ai=qs.some(q=>q.paper);
 side.insertAdjacentHTML('beforeend','<article><h2>복습 자료</h2><button class="full" id="cards">개념 카드로 복습</button><button id="print" class="full">시험지 인쇄 / PDF</button>'+(run.summary?.length?'<details><summary>핵심 요약</summary><p class="ans">'+esc([...new Set(run.summary)].join('\n'))+'</p></details>':'')+'</article>');
 $('print').onclick=()=>printSheet(qs,run.label);
 $('cards').onclick=()=>{
  let j=0;const modal=document.createElement('dialog');(container?.body||document.body).append(modal);
  const show=()=>{
   const q=qs[j];modal.innerHTML='<div class="row"><b>복습 카드 '+(j+1)+' / '+qs.length+'</b><button id="closeCard">닫기</button></div>'+question(q)+'<details><summary>정답 확인</summary><p class="ans">'+esc(q.a)+'<br>'+esc(q.e)+'</p></details><button id="nextCard" class="main full">다음 카드</button>';
   $('closeCard').onclick=()=>modal.close();$('nextCard').onclick=()=>{j=(j+1)%qs.length;show()}
  };show();modal.onclose=()=>modal.remove();modal.showModal()
 };
 stage.querySelectorAll('details').forEach((el,i)=>{
  const q=qs[i];
  el.insertAdjacentHTML('beforeend','<p class="sub">풀이 시간 '+clock(Math.floor((run.times?.[i]||0)/1000))+'</p>');
  if(q.opts)el.querySelector('.problem').insertAdjacentHTML('afterend',q.opts.map((o,j)=>'<p>'+'①②③④⑤'[j]+' '+esc(o)+'</p>').join(''));
  if(!q.paper)return;
  el.insertAdjacentHTML('beforeend',(q.ref?'<p class="sub">AI가 표시한 근거 · '+esc(q.ref)+'</p>':'')+'<form><input aria-label="추가 질문" maxlength="400" required placeholder="헷갈리는 부분을 질문하세요"><button class="full">AI에게 질문 · 5문항 묶음당 2회</button><p class="ans" role="status"></p></form>');
  el.querySelector('form').onsubmit=async e=>{
   e.preventDefault();const f=e.currentTarget,o=f.querySelector('p'),b=f.querySelector('button');b.disabled=true;o.textContent='답변 작성 중…';
   try{o.textContent=(await send('ask',{paper:q.paper,idx:q.idx,question:f.querySelector('input').value})).reply}catch(x){o.textContent=x.message}finally{b.disabled=false}
  }
 });
 if(!ai)return;
 const needs=qs.some((q,i)=>q.kind==='서술형'&&norm(run.answers[i])&&!run.manual[i]);
 if(needs)stage.querySelector('.score').textContent+=' (임시)';
 stage.querySelector('.split').insertAdjacentHTML('beforebegin','<div class="panel" id="finalPanel"><div id="out" role="status">'+(needs?'서술형은 아래 해설을 열고 정답 또는 오답을 선택하세요.':run.auto?'채점 확정 시 새 오답을 내 오답노트에 저장해요. 원본 문제는 그대로 유지해요.':'오답 저장을 선택하지 않았어요.')+'</div><button id="finalize" class="main full">채점 확정</button></div>');
 $('finalize').disabled=needs||!!run.locked;
 $('again').disabled=needs||run.ok.every(Boolean);
 if(!run.locked){for(const b of [$('home'),$('again')]){const action=b.onclick;b.onclick=()=>{if(confirm('채점을 확정하지 않으면 성적과 새 오답이 저장되지 않아요. 계속할까요?')){records=read(localStorage,key,[]);action()}}}}
 if(run.locked)$('out').textContent=run.locked;
 $('finalize').onclick=async()=>{
  const box=$('out');$('finalize').disabled=true;
  stage.querySelectorAll('[data-edit],[data-manual],#again,#home').forEach(b=>b.disabled=true);
  const groups=new Map();let total=0,skip=0;
  if(run.auto)qs.forEach((q,i)=>{if(!q.paper||run.ok[i])return;if(!groups.has(q.paper))groups.set(q.paper,[]);groups.get(q.paper).push({idx:q.idx,answer:run.answers[i]})});
  try{
   for(const [paper,rows] of groups){const r=await send('missed',{paper,rows});total+=r.saved;skip+=r.skipped}
   run.locked='채점 확정 · 새 오답 '+total+'개 저장'+(skip?' · 중복 또는 저장 한도 초과 '+skip+'개 제외':'');
   results()
  }catch(e){box.textContent=e.message+' 저장된 문항은 중복 저장되지 않아요.';$('finalize').disabled=false;$('home').disabled=false;$('again').disabled=false}
 }
}
let since=0;
function elapsed(){if(active&&since){run.times[run.i]+=Math.max(0,Math.min(run.end,Date.now())-since);since=Date.now()}}
function setup(){
 active=false;clearInterval(timer);
 const demo=samples(),subjects=[...new Set(bank.map(q=>q.s))];
 practice=auto=false;paint('<div id="local">'+
 '<h2>시험 설정</h2><label>출제 범위<select id="source">'+(bank.length?'<option value="wrong">내 오답</option><option value="all">오답 + 복습 완료</option>':'')+'<option value="demo">수학 미니 모의고사 · 기초 4개 단원</option></select></label>'+
 (!bank.length?'<p class="sub">'+(err?'학습 기록을 불러오지 못했어요. 새로고침하거나 연습 문제를 풀어 보세요.':data?'정답이 있는 오답을 저장하면 내 시험을 만들 수 있어요.':'<a href="/">로그인</a>하면 저장한 오답으로 시험을 만들 수 있어요.')+'</p>':'')+
 '<div id="filters"><label>과목<select id="sub"><option value="">전 과목</option>'+subjects.map(s=>'<option>'+esc(s)+'</option>').join('')+'</select></label><label>개념 또는 단원<input id="kw" placeholder="전체 범위"></label><label>출제 순서<select id="order"><option>많이 틀린 순</option><option>무작위</option></select></label></div>'+
 '<div class="split"><label>문항 수<input id="count" type="number" min="1" value="10"></label><label>제한 시간(분)<input id="minutes" type="number" min="1" max="180" value="15"></label></div><div id="info" class="panel"></div><button class="main full" id="start">시험 시작</button><p class="sub" style="margin-top:12px">시간이 끝나면 자동 제출돼요. 내 오답은 저장된 정답과 비교하며 제출 후 직접 채점을 수정할 수 있어요.</p></div>',
 historyBox()+'<article><h2>우리 학교 찾기</h2><p class="sub">학교명으로 주소와 홈페이지를 확인하세요.</p><form id="school"><input aria-label="학교명" required maxlength="40" minlength="2" placeholder="학교 이름"><button class="full">학교 검색</button></form><div id="schools" role="status"></div><p class="sub">출처 · <a href="https://open.neis.go.kr/" target="_blank" rel="noopener">나이스 교육정보 개방 포털</a></p></article>');
 studio();
 if($('clear'))$('clear').onclick=()=>{if(confirm('이 브라우저의 최근 성적을 삭제할까요?')){records=[];localStorage.removeItem(key);setup()}};
 $('school').onsubmit=async e=>{
  e.preventDefault();const out=$('schools'),btn=e.target.querySelector('button');btn.disabled=true;out.textContent='검색 중…';
  try{const r=await fetch('/api/sp-school?q='+encodeURIComponent(e.target.querySelector('input').value.trim())),v=await r.json();
   if(!r.ok)throw Error();
   out.innerHTML=v.map(x=>'<div class="line"><strong>'+esc(x.name)+'</strong><br><small>'+esc(x.kind)+' · '+esc(x.address)+'</small>'+(x.url&&/^https?:\/\//i.test(x.url)?'<br><a target="_blank" rel="noopener noreferrer" href="'+esc(x.url)+'">학교 홈페이지 ↗</a>':'')+'</div>').join('')||'검색 결과가 없어요.'
  }catch{out.innerHTML='<p>학교 조회를 이용할 수 없어요.</p><a href="https://www.schoolinfo.go.kr/" target="_blank" rel="noopener">학교알리미에서 찾기 ↗</a>'}finally{btn.disabled=false}
 };
 if(bank.length&&bank.every(q=>q.solved))$('source').value='all';
 let pool;
 function update(reset){
  const d=$('source').value==='demo';$('filters').hidden=d;
  pool=d?demo:bank.filter(q=>($('source').value==='all'||!q.solved)&&(!$('sub').value||q.s===$('sub').value)&&String(q.c).includes($('kw').value.trim()));
  const max=Math.min(50,pool.length);$('count').max=max;if(reset)$('count').value=Math.min(10,max);
  $('start').disabled=!max||!$('count').checkValidity()||!+$('count').value||!$('minutes').checkValidity()||!+$('minutes').value;
  $('info').textContent=max?'출제 가능한 문제 '+pool.length+'개 · 최대 '+max+'문항 · 1~180분':'조건에 맞는 문제가 없어요. 범위를 넓혀 보세요.'
 }
 for(const id of ['source','sub','kw','minutes','count'])$(id).oninput=()=>update(!['minutes','count'].includes(id));
 update(true);
 $('start').onclick=()=>{
  const d=$('source').value==='demo',list=shuffle(pool);if(!d&&!$('order').selectedIndex)list.sort((a,b)=>b.weight-a.weight);
  begin(list.slice(0,+$('count').value),+$('minutes').value,d?'수학 연습':$('sub').value||'내 문제')
 }
}
function begin(list,min,label,summary=[]){
 since=0;qs=list;const t=Date.now();run={times:list.map(()=>0),manual:{},summary,practice,auto,items:list.map(q=>q.id||q),start:t,end:t+min*60000,min,label,i:0,answers:list.map(()=>''),flags:list.map(()=>false),uid:crypto.randomUUID()};
 launch()
}
function launch(){practice=run.practice;auto=run.auto;active=true;timer=repeat(tick,300);draw()}
function save(){storeOK=write(sessionStorage,key,run)}
function tick(){
 if(!active)return;
 const n=Math.ceil((run.end-Date.now())/1000);
 if(n<=0)return finish();
 $('time').textContent=clock(n);$('time').classList.toggle('warn',n<=60)
}
function panel(){
 const n=run.answers.filter(norm).length;
 $('progress').value=n;$('done').textContent=n+' / '+qs.length+' 답변';
 $('map').innerHTML=qs.map((q,i)=>'<button aria-label="'+(i+1)+'번 '+(norm(run.answers[i])?'답변':'빈칸')+(run.flags[i]?' 표시됨':'')+'" class="'+(i===run.i?'here ':'')+(norm(run.answers[i])?'filled ':'')+(run.flags[i]?'flag':'')+'" data-i="'+i+'">'+(i+1)+'</button>').join('');
 $('flag').textContent=run.flags[run.i]?'★ 표시 해제':'☆ 나중에 보기';
 $('status').textContent=storeOK?'파랑은 답변 완료, 주황은 다시 볼 문제예요.':'임시 저장을 할 수 없어요. 창을 닫지 마세요.'
}
function question(q){return '<div class="problem">'+esc(q.p)+'</div>'+(q.img?'<img src="/api/problem-image?key='+encodeURIComponent(q.img)+'" alt="문제 사진">':'')}
function draw(){
 const i=run.i,q=qs[i];since=Date.now();save();
 paint('<div class="row"><b id="done"></b><span class="clock" id="time"></span></div><progress id="progress" max="'+qs.length+'"></progress><div class="row"><span class="tag">'+esc(q.s)+' · '+(i+1)+'번</span><button id="flag"></button></div>'+question(q)+
 (q.opts?q.opts.map((v,j)=>'<button class="choice '+(run.answers[i]===v?'chosen':'')+'">'+('①②③④⑤'[j])+'　'+esc(v)+'</button>').join(''):'<label>내 답<input id="answer" maxlength="800" autocomplete="off" placeholder="정답을 입력하세요"></label>')+
 (run.practice?'<details><summary>힌트</summary>'+esc(q.h||q.c)+'</details><details><summary>정답과 풀이</summary>'+esc(q.a)+'<p>'+esc(q.e)+'</p></details>':'')+
 '<nav><button id="prev" '+(!i?'disabled':'')+'>이전</button><button class="main" id="next">'+(i===qs.length-1?'제출하기':'다음 문제 →')+'</button></nav>',
 '<article><h2>답안지</h2><div id="map" class="map"></div><p id="status" class="sub" style="margin-top:14px"></p><button class="full main" id="submit">시험 제출</button><button class="full" id="quit">시험 취소</button></article>');
 const go=j=>{if(Date.now()>=run.end)return finish();elapsed();run.i=j;draw()};
 const record=v=>{if(Date.now()>=run.end)return finish();run.answers[i]=v;save();panel()};
 if(q.opts)stage.querySelectorAll('.choice').forEach((b,j)=>b.onclick=()=>{record(q.opts[j]);if(active)stage.querySelectorAll('.choice').forEach(c=>c.classList.toggle('chosen',c===b))});
 else{$('answer').value=run.answers[i];$('answer').oninput=e=>record(e.target.value)}
 $('flag').onclick=()=>{run.flags[i]=!run.flags[i];save();panel()};
 $('prev').onclick=()=>go(i-1);$('map').onclick=e=>{if(e.target.dataset.i!=null)go(+e.target.dataset.i)};
 const submit=()=>{if(confirm('미응답 '+run.answers.filter(v=>!norm(v)).length+'개 · 다시 볼 문제 '+run.flags.filter(Boolean).length+'개가 있어요. 제출할까요?'))finish();else tick()};
 $('submit').onclick=submit;$('next').onclick=i===qs.length-1?submit:()=>go(i+1);
 $('quit').onclick=()=>{if(confirm('답안을 버리고 시험을 종료할까요?')){if(Date.now()>=run.end)return finish();sessionStorage.removeItem(key);setup()}};
 panel();tick()
}
function finish(){
 if(!active)return;elapsed();active=false;clearInterval(timer);sessionStorage.removeItem(key);
 run.used=Math.max(0,Math.floor((Math.min(Date.now(),run.end)-run.start)/1000));
 run.ok=qs.map((q,i)=>q.kind!=='서술형'&&norm(q.a)===norm(run.answers[i]));run.date=new Date().toLocaleDateString('ko-KR');results()
}
function results(pos=-1){
 if(qs.some(q=>q.paper))save();
 const hit=run.ok.filter(Boolean).length,n=qs.length,score=Math.round(100*hit/n),stats=new Map();
 qs.forEach((q,i)=>{const v=stats.get(q.c)||[0,0];v[0]+=Number(run.ok[i]);v[1]++;stats.set(q.c,v)});
 const order=[...stats].sort((a,b)=>a[1][0]/a[1][1]-b[1][0]/b[1][1]);
 records=[{hit,n,score,weak:hit===n?'':order[0][0],uid:run.uid,label:run.label,date:run.date},...read(localStorage,key,[]).filter(r=>r.uid!==run.uid)].slice(0,20);
 const stored=(qs.some(q=>q.paper)&&!run.locked)||write(localStorage,key,records);
 paint('<div class="hero"><span class="tag">'+esc(run.label)+' · 결과</span><h1 class="score">'+score+'점</h1><p>정답 '+hit+' / '+n+'　·　소요 시간 '+clock(run.used)+'</p></div>'+
 (stored?'':'<p>성적을 저장하지 못했어요.</p>')+
 '<p class="panel">'+(hit===n?'모두 맞혔어요. 다음 시험은 범위를 넓혀 보세요.':'먼저 복습할 개념　<b>'+esc(order[0][0])+'</b>')+'</p>'+
 '<div class="split"><button id="again" class="main" '+(hit===n?'disabled':'')+'>오답 '+(n-hit)+'개 재시험</button><button id="home">새 시험 설정</button></div><h2 style="margin-top:28px">답안과 해설</h2>'+
 qs.map((q,i)=>'<details '+(pos===i?'open':'')+'><summary class="'+(run.ok[i]?'good':'warn')+'">'+(i+1)+'번 · '+(run.ok[i]?'정답':'오답')+' · '+esc(q.c)+(run.flags[i]?' ★':'')+'</summary>'+question(q)+'<div class="panel ans">내 답　'+esc(run.answers[i]||'미응답')+'<br>정답　'+esc(q.a)+'</div><p class="ans">'+esc(q.e||'저장된 해설이 없어요.')+'</p>'+(run.locked||!norm(run.answers[i])?'':q.kind==='서술형'?'<button data-manual="'+i+'" value="1">정답 처리</button> <button data-manual="'+i+'" value="0">오답 처리</button> '+(run.manual[i]?'확인됨':'채점 필요'):(q.id||q.paper)&&!q.opts?'<button data-edit="'+i+'">'+(run.ok[i]?'오답':'정답')+'으로 수정</button>':'')+'</details>').join(''),
 '<article><h2>개념별 정답률</h2>'+order.map(([c,[a,b]])=>'<div class="row"><small>'+esc(c)+'</small><b>'+Math.round(100*a/b)+'%</b></div><progress max="'+b+'" value="'+a+'"></progress>').join('')+'<small>모의고사 성적은 원본 오답과 별도로 관리돼요.</small></article>');

 stage.querySelectorAll('[data-manual]').forEach(b=>b.onclick=()=>{const i=+b.dataset.manual;run.manual[i]=true;run.ok[i]=b.value==='1';results(i)});
 if(pos>=0)stage.querySelectorAll('details')[pos].scrollIntoView();
 stage.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const i=+b.dataset.edit;run.ok[i]=!run.ok[i];results(i)});
 $('home').onclick=()=>{sessionStorage.removeItem(key);setup()};$('again').onclick=()=>begin(qs.filter((q,i)=>!run.ok[i]),Math.ceil(run.min*(n-hit)/n),'오답 재시험')
 supplements();
}
listen(window,'pagehide',()=>{if(active){elapsed();save()}});
listen(window,'pageshow',e=>{if(e.persisted)refresh()});
listen(document,'visibilitychange',tick);
run=read(sessionStorage,key,null);
if(run?.items?.length){
 qs=run.items.map(x=>typeof x==='string'?bank.find(q=>q.id===x):x);
 if(qs.every(Boolean)&&run.times)return run.ok?results():launch();
 sessionStorage.removeItem(key)
}
setup()
})().catch(()=>{scope.getElementById('stage').textContent='시험을 불러오지 못했어요. 브라우저 저장 권한을 확인하고 새로고침하세요.'})

})(document.currentScript?.spOne);
