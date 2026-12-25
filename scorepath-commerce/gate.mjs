// SP_GMAIL_R1
import {enabled as gmailOn,sendCode} from './mail.mjs';
// SP_JOIN6

// SP_ABUSE_V1
import {domainToASCII} from 'node:url';
const spTempDomains=new Set(('mailinator.com yopmail.com yopmail.fr yopmail.net guerrillamail.com guerrillamail.net guerrillamail.org guerrillamail.biz guerrillamail.de guerrillamail.info guerrillamailblock.com grr.la sharklasers.com spam4.me 10minutemail.com 10minutemail.net 10minemail.com mail.tm mail.gw temp-mail.org tempmail.com tempmail.net temp-mail.io throwawaymail.com getnada.com dispostable.com trashmail.com maildrop.cc mintemail.com mohmal.com mailnesia.com fakeinbox.com emailondeck.com '+(process.env.SP_BLOCKED_MAIL_DOMAINS||'')).toLowerCase().split(/[\s,]+/).filter(Boolean));
function spAddress(raw){
 const email=emailOf(raw);
 const i=email.lastIndexOf('@');
 if(i<1||i!==email.indexOf('@')||email.length>254||/[\s,;<>]/.test(email))return null;
 let local=email.slice(0,i),domain=domainToASCII(email.slice(i+1));
 if(!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain)||domain!==email.slice(i+1)&&/^[\x00-\x7f]+$/.test(email.slice(i+1)))return null;
 if(domain==='gmail.com'||domain==='googlemail.com'){
  local=local.split('+')[0].replaceAll('.','');domain='gmail.com';
  if(!/^[a-z0-9]+$/.test(local))return null
 }
 return {canonical:local+'@'+domain,domain}
}
function spDenied(address){
 if(!address)return true;
 const parts=address.domain.split('.');
 return parts.some((_,i)=>spTempDomains.has(parts.slice(i).join('.')))
}
function spToken(scope,value){
 const key=process.env.SP_MAIL_SECRET;
 if(!/^[a-f0-9]{64}$/.test(key||''))throw Error('mail settings');
 return createHmac('sha256',key).update(JSON.stringify(['scorepath-abuse-1',scope,value])).digest('hex')
}
let spOpening;
async function spStore(){
 return spOpening??=(async()=>{
  const pool=await db();
  await pool.query('CREATE TABLE IF NOT EXISTS sp_abuse_v1 (k text PRIMARY KEY,n integer NOT NULL,expires timestamptz NOT NULL)');
  await pool.query('CREATE INDEX IF NOT EXISTS sp_abuse_expiry_v1 ON sp_abuse_v1(expires)');
  return pool
 })().catch(e=>{spOpening=null;throw e})
}
async function spAdd(k,base,limit,delta,expires){
 const pool=await spStore();
 await pool.query('DELETE FROM sp_abuse_v1 WHERE expires<=now()');
 if(base+delta>limit)return null;
 const q=await pool.query('INSERT INTO sp_abuse_v1 AS a(k,n,expires) VALUES($1,$2::integer+$3::integer,$4) ON CONFLICT(k) DO UPDATE SET n=greatest(a.n,$2::integer)+$3::integer WHERE greatest(a.n,$2::integer)+$3::integer<=$5 RETURNING n',[k,base,delta,expires,limit]);
 return q.rows[0]?.n??null
}
export async function spSendLimit(req,email){
 const a=spAddress(email);
 if(spDenied(a))fail('계속 사용할 수 있는 이메일 주소로 가입해 주세요.');
 const hour=Math.floor(Date.now()/3600000),expires=new Date((hour+1)*3600000);
 const ip=String(req.ip||req.socket?.remoteAddress||'unknown');
 for(const [kind,value,max] of [['ip',ip,12],['address',a.canonical,5]]){
  if(await spAdd(spToken(kind+hour,value),0,max,1,expires)===null)fail('가입 인증 요청이 많아요. 다음 시간대에 다시 시도해 주세요.',429)
 }
}
function spDaily(u,day){
 const address=spAddress(u.email);
 if(!address)throw Error('email');
 return {key:spToken('basic:'+day,address.canonical),base:u.usageAi?.date===day?Math.max(0,Number(u.usageAi.count)||0):0,expires:new Date(Date.parse(day+'T00:00:00Z')+86400000)}
}
export async function spCarry(user,day){
 const d=spDaily(user,day);
 return spAdd(d.key,d.base,2147483647,0,d.expires)
}
export async function spReserve(user,day,limit){
 const d=spDaily(user,day);
 const n=await spAdd(d.key,d.base,limit,1,d.expires);
 return n===null?null:{key:d.key,n}
}
export async function spRelease(hold){
 const pool=await spStore();
 const q=await pool.query('UPDATE sp_abuse_v1 SET n=greatest(n-1,0) WHERE k=$1 RETURNING n',[hold.key]);
 return q.rows[0]?.n
}
export async function spVerifiedAI(req,res,next){
 try{
  const user=req.currentUser;
  const pool=await db();
  const {rows}=await pool.query('SELECT state FROM scorepath_precheck_v1 WHERE uid=$1',[String(user.id)]);
  const s=rows[0]?.state;
  if(!s?.verified||s.owner!==hash(String(user.id),emailOf(user.email)))return res.status(403).json({error:'이메일 인증 후 AI를 사용할 수 있어요. 새로고침하고 인증해 주세요.',reason:'email_required'})
 }catch{return res.status(503).json({error:'이메일 인증 상태를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'})}
 return next()
}
let spLocks;
export async function spCreateUnique(user,read,save){
 const a=spAddress(user.email);
 if(spDenied(a))return false;
 await spStore();
 if(!spLocks){
  const {default:pg}=await import('pg');
  if(!spLocks){
   spLocks=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1,connectionTimeoutMillis:8000,statement_timeout:10000,allowExitOnIdle:true});
   spLocks.on('error',()=>console.warn('[가입] 연결 확인 필요'))
  }
 }
 const c=await spLocks.connect();
 try{
  await c.query('BEGIN');
  await c.query("SET LOCAL lock_timeout='4s'");
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[spToken('signup-lock',a.canonical)]);
  if(read().users.some(u=>spAddress(u.email)?.canonical===a.canonical)){await c.query('ROLLBACK');return false}
  await save(user);
  await c.query('COMMIT');return true
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
}
import {randomInt,createHmac} from 'node:crypto';
function otpHash(s,code){
 const secret=process.env.SP_MAIL_SECRET||process.env.SCOREPATH_BILLING_KEY_SECRET;
 if(!secret&&process.env.NODE_ENV==='production')fail('메일 인증 설정을 확인해 주세요.',503);
 return createHmac('sha256',secret||'local-test').update(JSON.stringify([s.owner,s.sent,code])).digest('hex')
}
// SP_IDENTITY_FLOW_V1
function spIdentityConfig(env){
 const channel=env.PORTONE_IDENTITY_CHANNEL_KEY;
 return !!(env.PORTONE_API_SECRET&&env.PORTONE_STORE_ID&&/^channel-key-[A-Za-z0-9_-]+$/.test(channel||'')&&channel!==env.PORTONE_CHANNEL_KEY&&channel!==env.PORTONE_KPN_TEST_CHANNEL_KEY)
}
function spIdEligible(s,payer=false){
 return !!(s?.verified&&!s.approved&&(!s.review||s.review==='none'||s.review==='pending')&&!s.audit?.length&&(payer||!s.spGuardian))
}
export function spIdView(s,env){
 return {canPayForStudent:spIdentityConfig(env)&&spIdEligible(s,true),canIdentify:spIdentityConfig(env)&&spIdEligible(s),guardianNeeded:!!s?.spGuardian&&!s.approved}
}
function spAdult(birth,now){
 if(typeof birth!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(birth))return null;
 const date=new Date(birth+'T00:00:00Z');
 const today=new Date(now+32400000).toISOString().slice(0,10);
 if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==birth||birth<'1900-01-01'||birth>today)return null;
 return birth<=String(Number(today.slice(0,4))-19)+today.slice(4)
}
export function spIdentityFlow(env,change=mutate,http=fetch){
 const guard=(s,u,payer)=>{
  if(!spIdentityConfig(env)||!spIdEligible(s,payer)||s.owner!==hash(String(u.id),emailOf(u.email)))fail('계정과 이메일 인증 상태를 다시 확인해 주세요.',403)
 };
 async function begin(u,proof=null){
  return change(String(u.id),s=>{
   guard(s,u,!!proof);enqueueReview(s);
   if(proof&&(!/^[a-f0-9]{64}$/.test(proof)||typeof proof!=='string'))fail('보호자 인증을 다시 시작하세요.');
   
   const t=Date.now(),recent=(s.spIdTimes||[]).filter(n=>n>t-3600000);
   if(recent.length>=5||recent.at(-1)>t-30000)fail('잠시 후 다시 시도해 주세요. 30초 간격으로 시간당 5회까지 가능해요.',429);
   s.spIdTimes=[...recent,t];
   const id='spiv'+ref(),customerId='sp'+ref();
   s.spId={proof:proof?hash(proof):null,id,customerId,at:t,request:s.request,channel:env.PORTONE_IDENTITY_CHANNEL_KEY,store:env.PORTONE_STORE_ID,checks:0};
   return {identityVerificationId:id,storeId:s.spId.store,channelKey:s.spId.channel,customer:{customerId}}
  })
 }
 async function complete(u,id,proof){
  const uid=String(u.id);
  const current=s=>{
   const x=s.spId;
   guard(s,u,!!x?.proof);
   if(x?.proof&&x.proof!==hash(proof))fail('인증을 시작한 창에서 다시 시도하세요.',403);
   if(!x||x.id!==id||x.request!==s.request||x.channel!==env.PORTONE_IDENTITY_CHANNEL_KEY||x.store!==env.PORTONE_STORE_ID||Date.now()-x.at>=600000)fail('인증 요청이 만료됐어요. 다시 시작해 주세요.',409);
   return x
  };
  const x=await change(uid,s=>{const x=current(s);if(++x.checks>5)fail('본인인증을 다시 시작해 주세요.',429);return {...x}});
  const response=await http('https://api.portone.io/identity-verifications/'+encodeURIComponent(x.id)+'?storeId='+encodeURIComponent(x.store),{headers:{Authorization:'PortOne '+env.PORTONE_API_SECRET},redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok)fail('본인인증 결과를 조회할 수 없어요. 잠시 후 다시 확인해 주세요.',502);
  const r=await response.json(),time=Date.parse(r?.verifiedAt);
  const adult=spAdult(r?.verifiedCustomer?.birthDate,Date.now());
  if(r?.status!=='VERIFIED'||r.version!=='V2'||r.id!==x.id||r.channel?.key!==x.channel||r.channel?.type!=='LIVE'||r.verifiedCustomer?.id!==x.customerId||r.storeId!=null&&r.storeId!==x.store||!Number.isFinite(time)||time<x.at-30000||time>Date.now()+30000||adult===null)
   fail('본인인증 결과가 일치하지 않아요. 구독 문의로 알려 주세요.',403);
  return change(uid,s=>{
   current(s);delete s.spId;
   if(!adult){s.spGuardian=true;return {guardianNeeded:true}}
   if(x.proof){
    const name=r.verifiedCustomer.name;
    if(typeof name!=='string'||!name.trim())fail('본인인증 이름을 확인할 수 없습니다.',403);
    s.spGuardian=true;s.payer={proof:x.proof,evidence:x.id,request:x.request,at:Date.now(),channel:x.channel,store:x.store,
     nameHash:hash(x.id,name.trim().normalize('NFC').replace(/\s/g,''))};
    return {verified:true,payer:true}
   }
   review(s,'adult',x.id);
   return {verified:true}
  })
 }
 return {begin,complete}
}
function enqueueReview(s){
 if(!s.verified||s.approved||s.review&&s.review!=='none')return;
 s.request=ref();s.requestTime=Date.now();s.review='pending';s.approved=false
}
const signupKey=email=>'signup:'+hash(email);
export async function spSignupSend(email){
 if(!gmailOn())fail('인증 메일 설정을 확인해 주세요.',503);
 const ticket=ref();
 await (await db()).query("DELETE FROM "+table+" WHERE uid LIKE 'signup:%' AND touched < now()-interval '2 hours'");
 const code=await mutate(signupKey(email),s=>{
  s.owner=hash('signup',email,ticket);
  return generate(s,Date.now())
 });
 await send(email,code);
 return {ticket}
}
export async function spSignupConsume(email,ticket,code){
 if(!gmailOn()||typeof ticket!=='string'||!/^[a-f0-9]{24}$/.test(ticket)||typeof code!=='string'||!/^[0-9]{6}$/.test(code))return false;
 return mutate(signupKey(email),s=>s.owner===hash('signup',email,ticket)&&check(s,code,Date.now()))
}
export async function spBindSignup(user){
 await mutate(String(user.id),s=>{bind(s,user);s.verified=Date.now(); /* SP_SUBSCRIBE_ONLY */})
}
// ScorePath, pre-charge build. Separate table: no change to existing users or paid plans.
import {randomUUID,createHash,timingSafeEqual,randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const hash=(...x)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{safe:true,status})};
const minutes=n=>60000*n;
const emailOf=s=>String(s||'').trim().toLowerCase();
const table='scorepath_precheck_v1';
let opening;
async function connect(){
 if(!process.env.DATABASE_URL) fail('Neon 연결 설정이 필요합니다.',503);
 const {default:pg}=await import('pg');
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:8000,statement_timeout:12000,allowExitOnIdle:true});
 pool.on('error',()=>console.warn('[KPN] DB 연결 재확인 필요'));
 try{await pool.query('CREATE TABLE IF NOT EXISTS '+table+' (uid text PRIMARY KEY, state jsonb NOT NULL, touched timestamptz NOT NULL DEFAULT now())');return pool}
 catch(e){await pool.end();throw e}
}
async function db(){return opening??=connect().catch(e=>{opening=null;throw e})}
async function mutate(id,fn){
 const c=await (await db()).connect();
 try{
  await c.query('BEGIN');
  await c.query('INSERT INTO '+table+' (uid,state) VALUES ($1,$2) ON CONFLICT DO NOTHING',[id,{}]);
  const {rows}=await c.query('SELECT state FROM '+table+' WHERE uid=$1 FOR UPDATE',[id]);
  const s=rows[0].state;
  const result=fn(s);
  await c.query('UPDATE '+table+' SET state=$2,touched=now() WHERE uid=$1',[id,s]);
  await c.query('COMMIT');return result;
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
}
export async function clean(id){
 if(process.env.DATABASE_URL) await (await db()).query('DELETE FROM '+table+' WHERE uid=$1',[String(id)]);
}
const ref=()=>randomBytes(12).toString('hex');
function bind(s,u){
 const email=emailOf(u.email);
 if(!u.id||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||/[\r\n,;<> ]/.test(email)||email.length>254)fail('가입 이메일을 확인해 주세요.');
 const fingerprint=hash(String(u.id),email);
 if(s.owner!==fingerprint){for(const k of Object.keys(s))delete s[k];s.owner=fingerprint;s.ref=ref()}
}
function generate(s,now){
 if(now-(s.sent||0)<60000)fail('1분 후 다시 요청하세요.',429);
 if(!s.window||now-s.window>=minutes(60)){s.window=now;s.count=0}
 if(s.count>=5)fail('시간당 5회로 제한됩니다.',429);
 s.count++;s.sent=now;
 const code=String(randomInt(1000000)).padStart(6,'0');
 s.otp={digest:otpHash(s,code),until:now+minutes(10),left:5};
 return code
}
function check(s,input,now){
 const v=s.otp;
 if(!v||v.until<=now||v.left<=0) return false;
 v.left--;
 const got=otpHash(s,String(input||'').trim());
 if(!timingSafeEqual(Buffer.from(got),Buffer.from(v.digest)))return false;
 delete s.otp;s.verified=now;return true
}
function review(s,decision,evidence){
 if(!s.verified||!s.request||!['adult','guardian','reject','revoke'].includes(decision))fail('인증과 검토 요청을 먼저 확인하세요.');
 if(!/^[a-zA-Z0-9_-]{5,64}$/.test(evidence))fail('개인정보가 없는 내부 기록번호를 입력하세요.');
 if(decision==='revoke'?(!s.approved&&!s.payer):s.review!=='pending') fail('현재 검토 상태와 맞지 않습니다.');
 delete s.payer;delete s.spId;s.review=decision;s.approved=['adult','guardian'].includes(decision);s.reviewTime=Date.now();
 s.audit=[...(s.audit||[]),{decision,evidence,at:s.reviewTime,request:s.request}].slice(-20);
 delete s.issue;delete s.checked;delete s.consent;
}
async function send(email,code){
 if(gmailOn()){
  try{return await sendCode(email,code)}
  catch{fail('발송 한도 또는 연결을 확인해 주세요. 1분 후 다시 요청할 수 있어요.',503)}
 }
 const r=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
 headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},
 body:JSON.stringify({from:process.env.SCOREPATH_MAIL_FROM,to:[email],subject:'스코어패스 이메일 확인',text:'인증코드를 스코어패스에 붙여 넣으세요. 10분 동안 한 번만 사용할 수 있습니다. 본인이 요청하지 않았다면 무시하세요.\n\n'+code})});
 if(!r.ok)fail('메일 발송 실패. 발신 주소와 메일 설정을 확인하세요.',503);
}
function verifyKey(b,s,key,c,now){
 const i=s.issue, ch=b?.channels?.[0];
 if(!s.approved||!i||i.until<=now||b?.status!=='ISSUED'||b.billingKey!==key||b.storeId!==c.storeId||
    b.issueId!==i.issueId||b.customer?.id!==i.customerId||b.channels?.length!==1||
    ch?.key!==c.channel||ch.pgProvider!=='KPN'||ch.type!=='TEST') fail('테스트 상점, 고객, 채널 또는 요청이 일치하지 않습니다.',409);
 s.checked={at:now,issue:i.issueId,channel:hash(c.storeId,c.channel)};delete s.issue;
}
export function mount(app,auth,config,policy,price,change=mutate){
 const path='/api/scorepath-commerce/preflight';
 const channel=String(process.env.PORTONE_KPN_TEST_CHANNEL_KEY||'').trim();
 const c={channel,storeId:config.storeId};
 const ready=!!(config.storeId&&config.apiSecret&&config.channelKey&&channel.startsWith('channel-key-')&&channel!==config.channelKey&&process.env.SCOREPATH_ENABLE_KPN_TEST==='true');
 const auto=gmailOn()||!!(process.env.RESEND_API_KEY&&process.env.SCOREPATH_MAIL_FROM);
 const route=(name,fn)=>app[name?'post':'get'](path+name,auth,async(req,res)=>{
  try{
   if(name&&(!req.is('application/json')||req.get('x-scorepath-check')!=='1'))fail('잘못된 요청입니다.',403);
   const u=req.currentUser;
   const update=f=>change(String(u.id),s=>{bind(s,u);return f(s,Date.now())});
   const response=await fn(update,req.body||{},u);
   if(response?.invalid)fail('코드가 일치하지 않거나 만료됐습니다.');
   res.json(response);
  }catch(e){if(!e.safe)console.warn('[KPN 점검]',String(e.code||'CONFIG_OR_NETWORK').slice(0,30));res.status(e.safe?e.status:503).json({error:e.safe?e.message:'연결 또는 설정을 확인한 뒤 다시 시도하세요.'})}
 });
 route('',update=>update((s,t)=>({chargeEnabled:false,price,policy,ref:s.ref,mail:auto,verified:!!s.verified,review:s.review||'none',approved:s.approved===true,
  consent:!!(s.consent?.policy===policy&&s.consent.until>t),testAvailable:ready,
  checked:!!(s.checked&&s.checked.channel===hash(c.storeId,c.channel)),support:config.supportEmail||''})));
 route('/send',async(update,body,u)=>{
  if(!auto)fail('수동 이메일 확인 모드입니다.');
  const code=await update((s,t)=>{if(s.verified)fail('이미 확인했습니다.');return generate(s,t)});
  await send(emailOf(u.email),code);return {ok:true}
 });
 route('/verify',(update,b)=>update((s,t)=>check(s,b.code,t)?{ok:true}:{invalid:true}));
 route('/review',update=>update((s,t)=>{
  if(!s.verified||s.approved)fail('인증 상태를 확인하세요.');
  if(s.review!=='pending'){s.request=ref();s.review='pending';s.requestTime=t}
  return {ok:true}
 }));
 route('/agree',(update,b)=>update((s,t)=>{
  if(!s.verified||!s.approved||b.policy!==policy||b.confirmed!==true||b.price!==price)fail('검토 결과와 30일 이용 조건을 확인하세요.',403);
  s.consent={policy,price,at:t,until:t+minutes(30),testOnly:true};return {ok:true}
 }));
 route('/start',(update,b)=>update((s,t)=>{
  if(!ready||!s.approved||!s.verified||s.consent?.policy!==policy||s.consent.until<=t)fail('테스트 채널 설정과 확인 절차가 필요합니다.',403);
  const fullName=String(b.fullName||'').trim();
  if(!fullName||fullName.length>100||/[\x00-\x1f]/.test(fullName))fail('구매자 이름을 확인하세요.');
  if(s.issue&&s.issue.until>t)fail('진행 중인 테스트가 있습니다. 취소 후 다시 시작하세요.',409);
  const issueId='sp'+randomUUID().replaceAll('-',''),customerId='sp'+hash(s.owner,s.ref).slice(0,23);
  s.issue={issueId,customerId,until:Math.min(t+minutes(10),s.consent.until)};
  return {storeId:c.storeId,channelKey:channel,issueId,issueName:'스코어패스 카드 등록 테스트',billingKeyMethod:'CARD',customer:{customerId,fullName}}
 }));
 route('/finish',async(update,b)=>{
  const key=String(b.billingKey||'');
  if(!ready||!/^billing-key-[\w-]{1,230}$/.test(key))fail('발급 응답을 확인하세요.');
  const iid=await update((s,t)=>{
   if(!s.issue||s.issue.until<=t||!s.approved||s.issue.issueId!==b.issueId||s.issue.busy)fail('유효한 카드 등록 요청이 없습니다.',409);
   s.issue.busy=true;return s.issue.issueId
  });
  try{
   const r=await fetch('https://api.portone.io/billing-keys/'+encodeURIComponent(key)+'?storeId='+encodeURIComponent(c.storeId),{method:'GET',headers:{Authorization:'PortOne '+config.apiSecret},redirect:'error',signal:AbortSignal.timeout(10000)});
   if(!r.ok)fail('포트원 발급 내역 조회 실패',502);
   const result=await r.json();
   return await update((s,t)=>{if(s.issue?.issueId!==iid)fail('만료된 요청입니다.');verifyKey(result,s,key,c,t);return {ok:true,charged:0}})
  }finally{await update(s=>{if(s.issue?.issueId===iid)delete s.issue})}
 });
 route('/reset',update=>update(s=>{delete s.issue;delete s.consent;delete s.checked;return {ok:true}}));
}
export const testHelpers={check,generate,review,verifyKey,bind};
async function operator(){
 const {createInterface}=await import('node:readline/promises');
 const io=createInterface({input:process.stdin,output:process.stdout});
 try{
  const op=process.argv[2];
  if(!['mail','review','revoke'].includes(op))fail('사용법: node scorepath-commerce/gate.mjs mail 또는 review 또는 revoke');
  const ticket=(await io.question('사용자 화면의 접수번호: ')).trim();
  if(!/^[a-f0-9]{24}$/.test(ticket))fail('접수번호 형식 오류');
  const email=emailOf(await io.question('가입 이메일: '));
  const {rows}=await (await db()).query("SELECT uid,state FROM "+table+" WHERE state->>'ref'=$1",[ticket]);
  if(rows.length!==1||rows[0].state.owner!==hash(rows[0].uid,email))fail('가입 이메일과 접수번호를 확인하세요.');
  const {uid,state}=rows[0];
  const guarded=f=>mutate(uid,s=>{if(s.owner!==state.owner||s.ref!==ticket||s.request!==state.request)fail('상태가 변경됐습니다.');return f(s)});
  if(op==='mail'){
   const code=await guarded(s=>{if(s.verified)fail('이미 인증됨');return generate(s,Date.now())});
   console.log('가입 이메일 '+email+'로만 직접 발송하세요. 채팅으로 전달 금지.\n스코어패스 이메일 확인 코드 (10분 유효)\n'+code);return
  }
  const kind=op==='revoke'?'revoke':(await io.question('외부 확인 완료 유형 adult 또는 guardian, 거절은 reject: ')).trim();
  const evidence=(await io.question('개인정보가 없는 증빙 관리번호: ')).trim();
  if(kind==='revoke'&&op!=='revoke')fail('철회는 revoke 명령으로 진행하세요.');
  if(op==='revoke')console.log('구매 자격을 철회하고 연결된 다음 자동결제 예약을 중단합니다. 기존 결제는 환불되지 않습니다.');
  if(await io.question('실제 확인 기록과 대조했으면 CONFIRM 입력: ')!=='CONFIRM')fail('중단');
  if(op==='revoke'){
   // SP_RENEW_REVIEW_V1
   const {engine,database}=await import('./live.mjs');
   const ledger=database(),pay=engine(ledger);
   try{
    await ledger.locked(uid,async(s,save)=>{
     await guarded(g=>{
      if(g.review==='revoke'&&!g.approved)return;
      review(g,kind,evidence)
     });
     console.log('구매 자격 철회 저장 완료. 예약 상태 확인 중');
     delete s.intent;
     if(s.pending){s.auto=false;delete s.cipher;await save();fail('처리 중인 결제 내역을 확인하세요.')}
     if(s.next||s.auto||s.cipher)await pay.stop(uid,s,save);
     else await save();
     console.log('사이트의 다음 자동결제 예약 없음. 기존 결제 환불 없음.')
    })
   }catch(e){if(e.safe)throw e;fail('철회 또는 예약 취소 확인 실패. 포트원 예약 및 검토 기록을 확인하고 필요 시 revoke를 다시 실행하세요.')}
   return
  }
  await guarded(s=>review(s,kind,evidence));console.log('검토 기록 저장 완료. 결제 없음.');
 }finally{io.close();if(opening)await (await opening).end()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)operator().catch(e=>{console.error(e.safe?e.message:'DB 연결 설정 및 pg 설치 여부를 확인하세요.');process.exitCode=1});
