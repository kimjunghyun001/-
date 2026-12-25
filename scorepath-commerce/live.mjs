// SP_GMAIL_R1
import {notice,wake} from './mail.mjs';
import {spIdentityFlow,spIdView} from './gate.mjs';
// ScorePath live KPN. Keep secrets on the server. This module makes no payment on import.
import {randomBytes,createHash,createCipheriv,createDecipheriv} from 'node:crypto';
const price=9900, period=30*86400000, policy='sp-30d-9900-v1';
const id=()=> 'SP'+randomBytes(14).toString('hex');
const digest=(...args)=>createHash('sha256').update(JSON.stringify(args)).digest('hex');
const fail=(message,status=409)=>{throw Object.assign(new Error(message),{display:true,status})};
const enc=encodeURIComponent;
const current=(s)=>s.orders?.find(p=>p.id===s.last);
const entitled=s=>Boolean(current(s)?.status==='PAID'&&s.end>Date.now());
const uncertain=s=>s.pending||s.intent||s.next||s.orders?.some(p=>p.refund&&p.status!=='CANCELLED');
const owner=u=>digest(String(u.id),String(u.email).trim().toLowerCase());
const orderName='스코어패스 30일 이용권';
function vault(hex,uid,plain,open=false){
 const key=Buffer.from(hex,'hex');
 if(open){
  const [iv,tag,data]=plain.split('.').map(v=>Buffer.from(v,'base64'));
  const c=createDecipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(uid));c.setAuthTag(tag);
  return Buffer.concat([c.update(data),c.final()]).toString('utf8')
 }
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(uid));
 const bytes=Buffer.concat([c.update(plain,'utf8'),c.final()]);
 return [iv,c.getAuthTag(),bytes].map(v=>v.toString('base64')).join('.')
}
export function database(){
 let opening;
 async function init(){
  if(!process.env.DATABASE_URL)fail('결제 DB 미설정',503);
  const {default:pg}=await import('pg');
  const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4,statement_timeout:8000,connectionTimeoutMillis:8000,allowExitOnIdle:true});
  pool.on('error',()=>console.warn('[SP Pay] DB connection lost'));
  try{
   await pool.query("CREATE TABLE IF NOT EXISTS sp_pay_v1(uid text PRIMARY KEY, state jsonb NOT NULL DEFAULT '{}', token text, until_at timestamptz)");
   await pool.query('CREATE TABLE IF NOT EXISTS sp_pay_ids_v1(pid text PRIMARY KEY,uid text NOT NULL)');
   return pool
  }catch(e){await pool.end();throw e}
 }
 async function one(sql,args){const pool=await(opening??=init().catch(e=>{opening=null;throw e}));return (await pool.query(sql,args)).rows[0]}
 return {
  read:async uid=>(await one('SELECT state FROM sp_pay_v1 WHERE uid=$1',[uid]))?.state||{},
  check:async uid=>(await one('SELECT state FROM scorepath_precheck_v1 WHERE uid=$1',[uid]))?.state||{},
  lookup:async pid=>(await one('SELECT uid FROM sp_pay_ids_v1 WHERE pid=$1',[pid]))?.uid,
  async locked(uid,fn){
   const token=id();
   const row=await one("INSERT INTO sp_pay_v1(uid,token,until_at) VALUES ($1,$2,now()+interval '120 seconds') ON CONFLICT(uid) DO UPDATE SET token=$2,until_at=now()+interval '120 seconds' WHERE sp_pay_v1.until_at IS NULL OR sp_pay_v1.until_at<now() RETURNING state",[uid,token]);
   if(!row)fail('결제 상태 확인 중입니다. 잠시 후 다시 확인하세요.',503);
   let savedMail=false;const save=async pid=>{
    if(!await one("UPDATE sp_pay_v1 SET state=$3,until_at=now()+interval '120 seconds' WHERE uid=$1 AND token=$2 AND until_at>now() RETURNING uid",[uid,token,row.state]))fail('처리 상태를 다시 확인하세요.',503);
    if(row.state.mailEvents?.length)savedMail=true;
    if(pid)await one('INSERT INTO sp_pay_ids_v1(pid,uid) VALUES($1,$2)',[pid,uid])
   };
   try{return await fn(row.state,save)}
   finally{if(savedMail)wake();await one('UPDATE sp_pay_v1 SET token=NULL,until_at=NULL WHERE uid=$1 AND token=$2',[uid,token])}
  }
 }
}
// SP_FAMILY_V1
import {mountFamily,renewal as familyRenewal} from './family.mjs';
export function engine(db,env=process.env,http=fetch){
 const store=env.PORTONE_STORE_ID,channel=env.PORTONE_CHANNEL_KEY,secret=env.PORTONE_API_SECRET,key=env.SCOREPATH_LIVE_VAULT_KEY;
 const api=async(path,method='GET',body,op)=>{
  if(!store||!secret)fail('포트원 서버 설정 확인 필요',503);
  const r=await http('https://api.portone.io'+path+(method==='GET'?'?storeId='+enc(store):''),{
   method,redirect:'error',signal:AbortSignal.timeout(12000),
   headers:{Authorization:'PortOne '+secret,'Content-Type':'application/json',...(op?{'Idempotency-Key':op}:{})},
   body:body?JSON.stringify(body):undefined
  });
  if(!r.ok){const info=await r.json().catch(()=>({})); console.warn('[SP Pay] PG HTTP',r.status,/^[A-Z_]{2,80}$/.test(info?.type||'')?info.type:'UNKNOWN');fail('PG 처리 결과를 확인하지 못했습니다. 결제를 반복하지 말고 결제 상태를 재확인하세요.',502)}
  return r.json()
 };
 const mode=env.SCOREPATH_LIVE_STAGE;
 const ready=Boolean(['pilot','public'].includes(mode)&&env.SCOREPATH_PAYMENT_MODE==='portone'&&env.SCOREPATH_PG_ENV==='live'&&env.SCOREPATH_ALLOW_LIVE_CHARGES==='true'&&(mode==='pilot'||env.SCOREPATH_RECURRING_CONFIRMED==='true')&&env.SCOREPATH_LEGAL_RELEASE_READY==='true'&&env.SCOREPATH_POLICIES_APPROVED==='true'&&env.SCOREPATH_BUSINESS_NAME&&env.SCOREPATH_SUPPORT_EMAIL&&store?.startsWith('store-')&&channel?.startsWith('channel-key-')&&channel!==env.PORTONE_KPN_TEST_CHANNEL_KEY&&secret&&env.PORTONE_WEBHOOK_SECRET&&/^[a-f0-9]{64}$/i.test(key)&&key!==env.SCOREPATH_BILLING_KEY_SECRET);
 const live=ch=>ch?.key===channel&&ch.type==='LIVE'&&ch.pgProvider==='KPN';
 const eligible=g=>!!(g.verified&&g.approved===true&&['adult','guardian'].includes(g.review)&&g.audit?.at(-1)?.evidence);
 const allowed=(g,u)=>ready&&eligible(g)&&g.owner===owner(u)&&(mode==='public'||(!!g.ref&&g.ref===env.SCOREPATH_PILOT_REF));
 const cid=uid=>'SP'+digest(uid,store).slice(0,24);

 function payerValid(g,u,proof){
  const p=g.payer;
  return !!(ready&&mode==='public'&&g.spGuardian&&g.review==='pending'&&g.owner===owner(u)&&
   spIdView(g,env).canPayForStudent&&p?.request&&p.request===g.request&&p.channel===env.PORTONE_IDENTITY_CHANNEL_KEY&&p.store===store&&
   p.at<=Date.now()&&Date.now()-p.at<600000&&typeof proof==='string'&&/^[a-f0-9]{64}$/.test(proof)&&p.proof===digest(proof))
 }
 function view(s,g,u,proof){
  const payerReady=payerValid(g,u,proof)&&(s.usedPayer!==g.payer.evidence||s.intent?.payerId===g.payer.evidence&&s.intent.until>Date.now());
  const p=current(s);
  // sp-flow-v2
  const identityAvailable=ready&&mode==='public'&&!!spIdView({verified:1},env).canIdentify;
  return {identityAvailable,checkoutPaused:!ready,...(ready&&mode==='public'?spIdView(g,env):{}),price,policy,mode:mode==='pilot'?'pilot':'public',payerReady,ready:allowed(g,u)||payerReady,reviewPending:g.review==="pending",verified:!!g.verified,approved:eligible(g),ref:g.ref,
   active:entitled(s),end:s.end||null,renew:s.next?.status==='SCHEDULED',familyBusy:!!(s.intent?.family&&s.intent.until>Date.now()),issue:s.intent?.until>Date.now()?s.intent.issue:null,
   pending:!!s.pending,uncertain:!!s.next&&s.next.status!=='SCHEDULED',last:p?.id,
   orders:(s.orders||[]).slice(-12).reverse().map(({id,status,paidAt,pilot,refund,created})=>({id,status,paidAt,pilot,refund,created}))}
 }
 async function start(uid,u,b,ctx){
  return db.locked(uid,async(s,save)=>{
   const g=await db.check(uid);
   const payer=!ctx&&payerValid(g,u,b?.proof)&&g.payer.evidence!==s.usedPayer;
   const family=ctx?await ctx.verify(s,g):null;
   if(!family&&!allowed(g,u)&&!payer)fail('이 계정은 현재 실결제 대상이 아닙니다.',403);
   if(!b||b.noticeVersion!=='sp-notice-v1'||b.policy!==policy||b.price!==price||b.mode!==mode||b.terms!==true||b.renew!==(mode==='public'))fail('결제 조건을 다시 확인하세요.',400);
   if(s.intent?.until<=Date.now())delete s.intent;
   if(uncertain(s)||entitled(s)||s.closing)fail('기존 구독 또는 처리 중인 요청을 먼저 확인하세요.');
   const fullName=String(b.name||'').trim();
   if(!fullName||fullName.length>100||/[\x00-\x1f]/.test(fullName))fail('카드 소유자 이름을 확인하세요.',400);
   if(payer){
    if(b.guardianConsent!=='sp-guardian-v1'||g.payer.nameHash!==digest(g.payer.evidence,fullName.normalize('NFC').replace(/\s/g,'')))fail('법정대리인 동의와 인증한 분의 카드 명의자 이름을 확인하세요.',403);
    s.usedPayer=g.payer.evidence
   }
   s.intent={...(family?{family}:{}),...(payer?{payerId:g.payer.evidence,guardianConsent:b.guardianConsent,payerVerifiedAt:g.payer.at}:{}),noticeVersion:b.noticeVersion,noticeAcceptedAt:Date.now(),termsAccepted:true,recurringAccepted:b.renew,issue:id(),until:Date.now()+600000,mode,policy,price,at:Date.now(),review:g.request,owner:g.owner};
   await save();
   return {storeId:store,channelKey:channel,billingKeyMethod:'CARD',issueId:s.intent.issue,issueName:orderName,customer:{customerId:cid(uid),fullName}}
  })
 }
 function payment(uid,k){return {storeId:store,billingKey:k,channelKey:channel,customer:{id:cid(uid)},orderName,amount:{total:price},currency:'KRW',productCount:1}}
 async function schedule(uid,s,save){
  if(s.next||!s.auto||!entitled(s)||s.pending||!s.cipher)return;
  if(!ready||mode!=='public'){s.auto=false;delete s.cipher;await save();return}
  // SP_RENEW_REVIEW_V1
  const access=await db.check(uid);
  const consent=s.orders?.find(p=>p.id===s.first)?.consent;
  const familyOK=consent?.family&&!consent.family.withdrawnAt&&await familyRenewal(db,uid,access,consent);
  const renewalOk=consent?.payerId?
   access.verified&&access.spGuardian&&access.review==='pending'&&!access.audit?.length&&access.payer?.evidence===consent.payerId&&
   consent.guardianConsent==='sp-guardian-v1'&&consent.termsAccepted&&consent.recurringAccepted&&consent.price===price&&consent.policy===policy:
   eligible(access);
  if(consent?.family?!familyOK:(!renewalOk||!consent?.review||!consent.owner||consent.mode!=='public'||consent.review!==access.request||consent.owner!==access.owner)){
   s.auto=false;delete s.cipher;s.renewalBlocked='eligibility';await save();return
  }
  const k=vault(key,uid,s.cipher,true),pid=id();
  s.next={id:pid,status:'REQUESTED',due:s.end};
  await save(pid);
  const r=await api('/payments/'+pid+'/schedule','POST',{payment:payment(uid,k),timeToPay:new Date(s.end).toISOString()},'schedule'+pid);
  if(!r.schedule?.id)fail('예약 결과를 확인하세요.',502);
  s.next.scheduleId=r.schedule.id;s.next.status='SCHEDULED';await save()
 }
 async function stop(uid,s,save){
  if(s.next){
   const n=s.next;
   if(n.due<=Date.now())fail('갱신 처리 중입니다. 상태를 재확인하세요.');
   s.auto=false;n.status='STOPPING';await save();
   if(n.scheduleId){
    const body={storeId:store,scheduleIds:[n.scheduleId]};
    let revoked=false;
    try{const r=await api('/payment-schedules','DELETE',body,'stop'+n.id);revoked=r.revokedScheduleIds?.includes(n.scheduleId)}catch{}
    if(!revoked){
     const r=await api('/payment-schedules/'+enc(n.scheduleId));
     if(r.status!=='REVOKED'||r.id!==n.scheduleId)fail('예약 취소를 확인하지 못했습니다. 고객지원으로 문의하세요.',502)
    }
   }else{
    const k=vault(key,uid,s.cipher,true);
    const r=await api('/payment-schedules','DELETE',{storeId:store,billingKey:k},'stop'+n.id);
    if(!r.revokedScheduleIds?.length)fail('예약 상태 불명. 포트원에서 예약 여부를 확인하세요.',502)
   }
   s.stopped={...n,at:Date.now()};notice(s,'stop',n.id,s.end||n.due);delete s.next
  }
  const f=s.orders?.find(o=>o.id===s.first)?.consent?.family;
  if(f)f.withdrawnAt=Date.now();
  s.auto=false;delete s.cipher;await save()
 }
 async function reconcile(uid,s,save,pid){
  if(!pid)return;
  const n=s.next?.id===pid?s.next:null;
  let p=s.orders?.find(x=>x.id===pid);
  if(!p&&!n)return;
  if(n&&n.due>Date.now()+60000)fail('갱신 예정 시각 전입니다.',503);
  const r=await api('/payments/'+enc(pid));
  if(r.id!==pid||r.storeId!==store||r.customer?.id!==cid(uid)||!live(r.channel)||r.currency!=='KRW'||r.amount?.total!==price||r.orderName!==orderName)fail('결제 정보 불일치. 고객지원에 문의하세요.',502);
  if(!['PAID','CANCELLED','FAILED'].includes(r.status))fail('PG 결제 처리 중입니다. 결제 내역을 다시 확인하세요.',503);
  if(p?.status==='CANCELLED'){if(s.last===pid&&s.next)await stop(uid,s,save);return}
  if(r.status==='PAID'&&(!Number.isFinite(Date.parse(r.paidAt))||Number(r.amount.cancelled||0)!==0))fail('승인 내역 확인 필요',502);
  if(n){
   if(n.scheduleId&&r.scheduleId!==n.scheduleId)fail('예약 번호 불일치',502);
   p={id:pid,pilot:false,created:n.due,status:'PENDING',renewal:true};s.orders.push(p);delete s.next
  }
  if(r.status==='PAID'&&p.status==='PAID'){
   if(p.refund==='PROCESSING')fail('취소 결과가 아직 반영되지 않았습니다.',503);
   if(pid===s.last&&s.auto&&!s.next)await schedule(uid,s,save);
   return
  }
  if(r.status==='CANCELLED'&&r.amount.cancelled!==price)fail('전액 취소 확인 필요',502);
  if(p.status==='PAID'&&r.status==='FAILED')fail('거래 상태 재확인 필요',502);
  if(s.pending===pid)delete s.pending;
  if(r.status==='PAID'){
   if(p.status!=='PENDING')fail('이미 끝난 주문입니다.');
   p.paidAt=Date.parse(r.paidAt);p.status='PAID';s.last=pid;
   s.end=(n?n.due:p.paidAt)+period;notice(s,'paid',pid,s.end);
   await save();
   if(s.auto)await schedule(uid,s,save);
   return
  }
  p.status=r.status;
  if(r.status==='CANCELLED'){p.refund='DONE';p.cancelled=Date.now();notice(s,'refund',pid)}
  if(n||pid===s.last||s.first===pid&&s.orders.at(-1)===p){
   if(pid===s.last)s.end=0;
   s.auto=false;await save();await stop(uid,s,save)
  }else await save()
 }
 async function charge(uid,u,b,ctx){
  return db.locked(uid,async(s,save)=>{
   const g=await db.check(uid),intent=s.intent,k=b.billingKey;
   if(!!ctx!==!!intent?.family)fail('결제를 시작한 화면에서 확인하세요.',403);
   if(ctx)await ctx.verify(s,g,intent.family);
   const authorized=a=>intent?.payerId?payerValid(a,u,b.proof)&&a.payer.evidence===intent.payerId&&intent.guardianConsent==='sp-guardian-v1':allowed(a,u);
   if((!ctx&&!authorized(g))||!intent||intent.issue!==b.issueId||intent.until<=Date.now()||intent.mode!==mode||intent.review!==g.request||intent.owner!==g.owner||intent.noticeVersion!=='sp-notice-v1'||intent.policy!==policy||b.charge!==price||s.pending||s.next||entitled(s)||s.closing)fail('결제 동의 또는 계정 상태를 다시 확인하세요.',403);
   if(typeof k!=='string'||!/^billing-key-[a-zA-Z0-9_-]{1,220}$/.test(k))fail('카드 등록 응답이 올바르지 않습니다.');
   const card=await api('/billing-keys/'+enc(k));
   if(card.billingKey!==k||card.status!=='ISSUED'||card.storeId!==store||card.channels?.length!==1||!live(card.channels[0])||card.customer?.id!==cid(uid)||card.issueId!==intent.issue)fail('상점·카드 등록 내역이 일치하지 않아 결제를 중단했습니다.',403);
   const latest=await db.check(uid);
   if(ctx)await ctx.verify(s,latest,intent.family);
   if((!ctx&&!authorized(latest))||latest.request!==intent.review||intent.until<=Date.now())fail('승인 상태가 변경됐습니다.',403);
   const pid=id();s.mailOwner=intent.owner;s.pending=s.first=pid;s.orders??=[];s.auto=mode==='public';
   if(s.auto)s.cipher=vault(key,uid,k);
   s.orders.push({id:pid,status:'PENDING',pilot:!s.auto,created:Date.now(),consent:intent});
   delete s.familyInvite;delete s.intent;await save(pid);
   try{await api('/payments/'+pid+'/billing-key','POST',payment(uid,k),'charge'+pid)}catch{}
   await reconcile(uid,s,save,pid);
   return {id:pid,paid:current(s)?.id===pid&&entitled(s)}
  })
 }
 async function sync(uid,pid){
  await db.locked(uid,(s,save)=>reconcile(uid,s,save,pid||s.pending||(s.next?.due<=Date.now()?s.next.id:s.last)))
 }
 async function refund(uid,pid,operator=false){
  return db.locked(uid,async(s,save)=>{
   const p=current(s);
   if(!p||pid!==p.id||p.status!=='PAID'||s.pending)fail('최근 승인된 결제만 처리할 수 있습니다.');
   if(!p.pilot&&!operator){p.refund||='REQUESTED';await save();return {requested:true}}
   if(operator&&!p.pilot&&p.refund!=='REQUESTED')fail('환불 신청이 없습니다.');
   if(p.refund==='PROCESSING')fail('취소를 이미 요청했습니다. 결제 상태를 확인하세요.');
   await stop(uid,s,save);
   await reconcile(uid,s,save,pid);
   if(p.status!=='PAID')return {cancelled:p.status==='CANCELLED'};
   p.refund='PROCESSING';await save();
   try{await api('/payments/'+pid+'/cancel','POST',{storeId:store,amount:price,reason:p.pilot?'스코어패스 실운영 결제 점검 전액 취소':'구독 환불 승인'},'refund'+pid)}catch{}
   await reconcile(uid,s,save,pid);
   return {cancelled:p.status==='CANCELLED'}
  })
 }
 return {ready,mode,start,charge,sync,refund,entitled,stop,
  status:async (u,proof)=>{const uid=String(u.id);return view(await db.read(uid),await db.check(uid),u,proof)}}
}
export function installLive(app,auth,bcrypt,Webhook){
 const db=database(),pay=engine(db),env=process.env;
 if(typeof Webhook?.verify!=='function')throw Error('PortOne webhook SDK missing');
 const err=(res,e)=>{
  console.warn('[ScorePath 9900]',e.display?e.status:'network/configuration');
  res.status(e.display?e.status:503).json({error:e.display?e.message:'처리 상태를 확인할 수 없습니다. 결제를 반복하지 말고 상태를 다시 조회하세요.'})
 };
 mountFamily(app,auth,{db,pay,env,policy,price});
 app.locals.spLivePaid=async uid=>pay.entitled(await db.read(String(uid)));
 const route=(name,fn)=>app[name?'post':'get']('/api/sp-pay'+name,auth,async(req,res)=>{
  try{
   if(name&&(!req.is('application/json')||req.get('x-sp-pay')!=='1'||!req.get('origin')||new URL(req.get('origin')).host!==req.get('host')||!req.get('origin').startsWith('https://')))fail('같은 사이트에서 다시 시도하세요.',403);
   const u=req.currentUser;
   res.json(await fn(String(u.id),u,req.body||{},req)||{ok:true})
  }catch(e){err(res,e)}
 });
 route('',async(_,u,b,req)=>{
  const status=await pay.status(u,req.get('x-sp-payer'));
  if(status.payerReady)return status;
  if(status.ready&&!status.active)status.holderHint=String(u.name||'').trim().slice(0,100);
  return status
 });
 // SP_IDENTITY_FLOW_V1
 const identity=spIdentityFlow(env);
 const idAction=fn=>async(uid,u,b)=>{
  if(!pay.ready||pay.mode!=='public')fail('현재 구독을 시작할 수 없어요.',403);
  try{return await db.locked(uid,async s=>{
   if(entitled(s)||s.pending||s.next||s.closing||s.intent?.until>Date.now())fail('진행 중인 구독 또는 결제를 확인하세요.');
   return fn(u,b)
  })}catch(e){if(e.safe)fail(e.message,e.status);throw e}
 };
 route('/identity/start',idAction((u,b)=>{
  if(b?.confirm!==true)fail('본인인증 안내를 확인해 주세요.',400);
  if(b.payer===true){
   if(!b.proof||b.guardianConsent!=='sp-guardian-v1'||b.policy!==policy||b.price!==price||b.renew!==true||b.terms!==true)fail('보호자 동의 내용을 확인해 주세요.',400);
   return identity.begin(u,b.proof)
  }
  return identity.begin(u)
 }));
 route('/identity/finish',idAction((u,b)=>identity.complete(u,b?.identityVerificationId,b?.proof)));

 route('/intent',async(uid,u,b)=>{
  if(app.locals.scorePathCommerceHasPaid?.(uid))fail('기존 이용권이 있습니다. 만료 후 다시 시도하세요.');
  return pay.start(uid,u,b)
 });
 route('/reset',(uid,u,b)=>db.locked(uid,async(s,save)=>{if(!s.intent?.family&&s.intent?.issue===b.issueId){delete s.intent;await save()}}));
 route('/pay',(uid,u,b)=>pay.charge(uid,u,b));
 route('/sync',uid=>pay.sync(uid));
 route('/stop',(uid,u,b)=>db.locked(uid,async(s,save)=>{
  if(!s.last||s.last!==b.pid||s.pending)fail('주문 상태를 확인하세요.');
  await pay.stop(uid,s,save)
 }));
 route('/refund',(uid,u,b)=>pay.refund(uid,b.pid));
 app.post('/api/scorepath-commerce/delete-account',auth,async(req,res,next)=>{
  try{
   const uid=String(req.currentUser.id);
   if(!await bcrypt.compare(String(req.body?.password||''),req.currentUser.passwordHash))fail('비밀번호가 일치하지 않습니다.',403);
   await db.locked(uid,async(s,save)=>{
    if(s.intent?.until<=Date.now())delete s.intent;
    if(uncertain(s))fail('자동 갱신 해지와 진행 중인 결제·환불 확인을 먼저 마쳐주세요.');
    delete s.familyInvite;s.closing=true;await save()
   });next()
  }catch(e){err(res,e)}
 });
 app.post('/hooks/scorepath-v2',async(req,res)=>{
  if(!env.PORTONE_WEBHOOK_SECRET||typeof req.body!=='string')return res.sendStatus(400);
  let event;
  try{event=await Webhook.verify(env.PORTONE_WEBHOOK_SECRET,req.body,req.headers)}
  catch{return res.sendStatus(401)}
  try{
   const pid=event?.data?.paymentId;
   if(pid&&/^SP[a-f0-9]{28}$/.test(pid)){
    const uid=await db.lookup(pid);
    if(uid)await pay.sync(uid,pid);
   }
   res.sendStatus(200)
  }catch{res.sendStatus(503)}
 });
 console.log('[ScorePath 9900] 신규 결제 설정:',pay.ready?pay.mode:'OFF','/ 포트원 통신은 별도 확인');
 console.log('[ScorePath ID]',pay.ready&&pay.mode==='public'&&spIdView({verified:1},env).canIdentify?'CONFIGURED (실인증 확인 필요)':'OFF');
}
