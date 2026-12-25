// SP family checkout. All mutations run under the student's existing payment lock.
import {randomBytes,createHash} from 'node:crypto';
import {spIdView,spIdentityFlow} from './gate.mjs';
const token=()=>randomBytes(32).toString('hex');
const sha=(...args)=>createHash('sha256').update(JSON.stringify(args)).digest('hex');
const valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const clean=x=>String(x||'').trim().toLowerCase();
const deny=(message='사용할 수 없거나 만료된 요청입니다.',status=403)=>{throw Object.assign(Error(message),{display:true,status})};
const amount=9900,version='sp-family-1';
const actor=u=>sha(String(u.id),clean(u.email));
const targetOK=(g,h)=>g?.verified&&g.owner===h&&!['reject','revoke'].includes(g.review)&&
 (!g.audit?.length||g.approved===true);
const activeAdult=(g,h)=>g?.verified&&g.owner===h&&g.approved===true&&g.review==='adult'&&g.audit?.at(-1)?.evidence;
const key=t=>'family:'+sha(t);
function getInvite(s,b){
 const r=s.familyInvite;
 if(!valid(b.link)||!r||r.key!==key(b.link)||r.until<=Date.now()||s.closing)deny();
 return r
}
function bound(s,b){
 const r=getInvite(s,b);
 if(!valid(b.secret)||r.bound!==sha(b.secret))deny('보호자 인증을 진행한 창에서 다시 시도하세요.');
 return r
}
export async function renewal(db,uid,g,c){
 const f=c?.family;
 if(!f||!targetOK(g,c.owner)||!f.evidence||f.version!==version||!f.consentedAt||!f.manage||
  c.price!==amount||!c.termsAccepted||!c.recurringAccepted||c.mode!=='public'||c.policy!=='sp-30d-9900-v1')return false;
 if(f.kind==='mobile')return true;
 if(f.kind!=='adult'||f.uid===uid)return false;
 const a=await db.check(f.uid);
 return !!(activeAdult(a,f.owner)&&a.audit.at(-1).evidence===f.evidence)
}
export function familyFlow({db,pay,env,app,policy,price,http=fetch}){
 const hasID=()=>!!spIdView({verified:1},env).canIdentify;
 const open=()=>pay.ready&&pay.mode==='public'&&price===amount&&policy==='sp-30d-9900-v1';
 async function free(uid,s,h){
  if(!open()||s.closing||s.pending||s.next||pay.entitled(s)||s.orders?.some(o=>o.refund&&o.status!=='CANCELLED')||
   await app.locals.scorePathCommerceHasPaid?.(uid))deny('기존 구독 또는 결제 처리 상태를 확인하세요.',409);
  const g=await db.check(uid);
  if(!targetOK(g,h))deny('학생 계정과 이메일 인증 상태를 확인하세요.');
  return g
 }
 function expire(s){
  if(s.intent?.until<=Date.now())delete s.intent;
  if(s.intent)deny('진행 중인 카드 등록을 종료한 후 다시 시도하세요.',409)
 }
 async function issue(u,cancel=false){
  const uid=String(u.id);
  return db.locked(uid,async(s,save)=>{
   if(cancel){
    if(s.intent?.family)delete s.intent;
    delete s.familyInvite;await save();return {cancelled:true}
   }
   expire(s);
   const owner=actor(u);await free(uid,s,owner);
   const t=Date.now(),recent=(s.familyTimes||[]).filter(x=>x>t-3600000);
   if(recent.length>=10)deny('새 링크는 시간당 10번까지 만들 수 있어요.',429);
   s.familyTimes=[...recent,t];
   const link=token(),email=clean(u.email),tag=email.slice(0,1)+'***@'+email.split('@').at(-1);
   const r=s.familyInvite={key:key(link),owner,tag,code:token().slice(0,8).toUpperCase(),until:t+86400000};
   await save(r.key);
   return {link,until:r.until,code:r.code,identity:hasID()}
  })
 }
 async function authorize(uid,s,b,g,existing){
  const r=bound(s,b),a=r.adult;
  if(!open()||!a||a.until<=Date.now()||!targetOK(g,r.owner)||!valid(b.manage)||!a.evidence||
    (existing&&existing.manage!==sha(b.manage)))deny('보호자 인증이 만료되었거나 변경됐어요.');
  if(a.kind==='adult'){
   const p=await db.check(a.uid);
   if(uid===a.uid||!activeAdult(p,a.owner)||p.audit.at(-1).evidence!==a.evidence)deny()
  }else if(a.kind!=='mobile'||!hasID()||a.channel!==env.PORTONE_IDENTITY_CHANNEL_KEY||a.store!==env.PORTONE_STORE_ID)deny();
  if(existing){
   if(existing.evidence!==a.evidence||existing.key!==r.key||existing.version!==version||!existing.consentedAt)deny();
   return existing
  }
  if(b.version!==version||b.guardian!==true||b.renew!==true||b.terms!==true||b.price!==amount||b.policy!==policy||b.code!==r.code)deny('구독 금액과 법정대리인 동의를 확인하세요.');
  if(a.name&&a.name!==sha(a.evidence,String(b.name||'').normalize('NFC').replace(/\s/g,'')))deny('인증한 보호자의 이름과 카드 명의자 이름을 확인해 주세요.');
  const {kind,evidence,at,uid:payer,owner}=a;
  return {kind,evidence,at,uid:payer,owner,key:r.key,code:r.code,version,consentedAt:Date.now(),manage:sha(b.manage)}
 }
 async function dispatch(op,b,u){
  const managing=['status','sync','stop','refund'].includes(op);
  const k=managing?b.key:valid(b.link)?key(b.link):'';
  if(typeof k!=='string'||!/^family:[a-f0-9]{64}$/.test(k))deny();
  const uid=await db.lookup(k);if(!uid)deny();
  if(managing){
   if(!valid(b.manage))deny();
   const check=s=>{
    const f=s.orders?.find(o=>o.id===s.first)?.consent?.family;
    if(!f||f.key!==k||f.manage!==sha(b.manage))deny();
    return f
   };
   if(op==='sync'){
    const old=await db.read(uid);check(old);
    const pid=old.pending||(old.next?.due<=Date.now()?old.next.id:old.last);
    if(pid)await pay.sync(uid,pid)
   }
   return db.locked(uid,async(s,save)=>{
    const f=check(s);
    const first=s.orders.findIndex(o=>o.id===s.first);
    const orders=s.orders.slice(first),last=orders.find(p=>p.id===s.last);
    if(op==='stop'||op==='refund'){
     if(!last||last.id!==b.pid||s.pending||b.confirm!==true||last.status!=='PAID')deny('최신 결제 상태를 다시 확인하세요.',409);
     if(op==='stop'){await pay.stop(uid,s,save);f.withdrawnAt=Date.now();await save()}
     else {last.refund||='REQUESTED';await save()}
    }
    return {code:f.code,active:!!last&&pay.entitled(s),pending:!!s.pending,renew:s.next?.status==='SCHEDULED',
     uncertain:!!s.next&&s.next.status!=='SCHEDULED',end:last?s.end:null,last:last?.id,
     orders:orders.slice(-12).reverse().map(({status,refund,paidAt,created})=>({status,refund,paidAt,created}))}
   })
  }
  if(op==='intent'||op==='pay'){
   const ctx={verify:async(s,g,existing)=>{
    if(await app.locals.scorePathCommerceHasPaid?.(uid))deny('기존 이용권을 확인하세요.');
    return authorize(uid,s,b,g,existing)
   }};
   if(op==='intent')return pay.start(uid,null,{...b,mode:'public',noticeVersion:'sp-notice-v1',direct:'sp-direct-pay-v3'},ctx);
   return pay.charge(uid,null,{...b,direct:'sp-direct-pay-v3'},ctx)
  }
  return db.locked(uid,async(s,save)=>{
   const r=getInvite(s,b);
   await free(uid,s,r.owner);
   if(op==='view')return {code:r.code,tag:r.tag,until:r.until,policy,price,version,identity:hasID(),
    verified:!!(valid(b.secret)&&r.bound===sha(b.secret)&&r.adult?.until>Date.now()),busy:!!(s.intent?.until>Date.now())};
   if(op==='reset'){
    bound(s,b);
    if(s.intent?.family?.key===k&&s.intent.issue===b.issueId){delete s.intent;await save()}
    return {ok:true}
   }
   expire(s);
   if(!valid(b.secret))deny();
   if(r.bound&&r.bound!==sha(b.secret)&&(r.adult?.until>Date.now()||r.shadow?.spId?.at>Date.now()-600000))deny('다른 기기에서 진행 중이에요. 학생에게 새 링크를 요청하세요.');
   if(op==='account'){
    if(!u||String(u.id)===uid)deny('학생과 다른 성인 확인 계정으로 로그인해 주세요.');
    const g=await db.check(String(u.id));
    if(!activeAdult(g,actor(u)))deny('성인 확인이 완료된 보호자 계정이 필요합니다.');
    r.bound=sha(b.secret);delete r.shadow;
    r.adult={kind:'adult',owner:g.owner,uid:String(u.id),at:Date.now(),evidence:g.audit.at(-1).evidence,until:Date.now()+600000};
    await save();return {ok:true}
   }
   if(!hasID())deny('휴대폰 본인인증 채널이 연결되지 않았어요.');
   const temporary={id:r.key,email:'payer@example.invalid'};
   if(op==='begin'){
    r.bound=sha(b.secret);delete r.adult;
    r.shadow={owner:actor(temporary),verified:true,spIdTimes:s.familyIdTimes||[]}
   }else if(op!=='finish'||!bound(s,b).shadow)deny();
   const flow=spIdentityFlow(env,async(_,fn)=>{
    const x=fn(r.shadow);s.familyIdTimes=r.shadow.spIdTimes;await save();return x
   },http);
   if(op==='begin')return flow.begin(temporary,b.secret);
   const result=await flow.complete(temporary,b.id,b.secret);
   if(!result.verified||result.guardianNeeded){delete r.shadow;await save();deny('성인 법정대리인이 직접 진행해 주세요.')}
   const p=r.shadow.payer;
   if(!p||p.proof!==sha(b.secret)||p.evidence!==b.id)deny();
   r.adult={kind:'mobile',name:p.nameHash,evidence:p.evidence,at:p.at,until:p.at+600000,channel:p.channel,store:p.store};
   delete r.shadow;await save();return {ok:true}
  })
 }
 return {issue,dispatch}
}
export function mountFamily(app,auth,options){
 const flow=familyFlow({...options,app});
 for(const op of ['create','revoke','view','begin','finish','account','intent','pay','reset','status','sync','stop','refund']){
  const middleware=['create','revoke','account'].includes(op)?[auth]:[];
  app.post('/api/sp-family/'+op,...middleware,async(req,res)=>{
   res.set('Cache-Control','no-store');
   try{
    if(!req.is('application/json')||req.get('x-sp-family')!=='1'||req.get('origin')!=='https://'+req.get('host'))deny();
    res.json(await (op==='create'||op==='revoke'?flow.issue(req.currentUser,op==='revoke'):flow.dispatch(op,req.body||{},req.currentUser)))
   }catch(e){
    const known=e.display||e.safe;
    res.status(known?e.status:503).json({error:known?e.message:'처리 결과를 확인할 수 없어요. 다시 결제하지 말고 관리 화면에서 확인하세요.'})
   }
  })
 }
}
