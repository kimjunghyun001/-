import {createHash,createHmac,timingSafeEqual,randomUUID} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const env=process.env;
const key=()=>env.SP_MAIL_SECRET||'';
const mac=x=>createHmac('sha256',key()).update(x).digest('hex');
export const enabled=()=>env.SP_MAIL_ENABLED==='true'&&/^[a-f0-9]{64}$/.test(key())&&/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(env.SP_MAIL_URL||'');
let opening;
async function pool(){
 if(!env.DATABASE_URL)throw Error('DB');
 if(!opening)opening=(async()=>{
  const {default:pg}=await import('pg');
  const p=new pg.Pool({connectionString:env.DATABASE_URL,max:2,connectionTimeoutMillis:8000,statement_timeout:10000,allowExitOnIdle:true});
  p.on('error',()=>console.warn('[SP Mail] DB'));
  try{await p.query('CREATE TABLE IF NOT EXISTS sp_mail_log_v1 (id text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), n int NOT NULL DEFAULT 1)');return p}
  catch(e){await p.end();throw e}
 })().catch(e=>{opening=null;throw e});
 return opening
}
export async function deliver(to,kind,id,value=''){
 if(!enabled()||!/^\S+@\S+\.\S+$/.test(to)||/[\r\n,;<>]/.test(to))throw Error('config');
 const payload=JSON.stringify({to,kind,id:hash(id),value,ts:Date.now()});
 const r=await fetch(env.SP_MAIL_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload,signature:mac('send:'+payload)}),signal:AbortSignal.timeout(20000)});
 if(!r.ok||(await r.json()).ok!==true)throw Error('delivery');
}
export async function sendCode(email,code){
 const p=await pool();
 // Same mailbox across account recreation. Reserve quota for payment notices.
 for(const [id,limit] of [['otp:'+hash(email)+':'+Math.floor(Date.now()/3600000),5],['daily:'+Math.floor(Date.now()/86400000),60]]){
  const q=await p.query('INSERT INTO sp_mail_log_v1(id) VALUES($1) ON CONFLICT(id) DO UPDATE SET n=sp_mail_log_v1.n+1 WHERE sp_mail_log_v1.n<$2 RETURNING n',[id,limit]);
  if(!q.rowCount)throw Error('limit');
 }
 await deliver(email,'otp',randomUUID(),code)
}
export function notice(s,type,id,value=0){
 if(!enabled()||!s.mailOwner)return;
 const now=Date.now();
 s.mailEvents=(s.mailEvents||[]).filter(x=>x.at>now-7*86400000);
 if(!s.mailEvents.some(x=>x.type===type&&x.id===id))s.mailEvents.push({id,type,at:now,value,owner:s.mailOwner});
}
export function events(s,now){
 const items=(s.mailEvents||[]).filter(x=>x.at>now-7*86400000);
 const n=s.next;
 if(s.auto&&n?.status==='SCHEDULED'&&n.due>now&&n.due-now<=3*86400000&&s.mailOwner)
  items.push({id:n.id,type:'due',value:n.due,owner:s.mailOwner});
 return items
}
let lookup,working=false,rerun=false;
async function flush(){
 const p=await pool();
 await p.query("DELETE FROM sp_mail_log_v1 WHERE at<now()-interval '10 days'");
 const {rows}=await p.query("SELECT uid FROM sp_pay_v1 WHERE state ? 'mailOwner' AND (state ? 'mailEvents' OR state ? 'next')");
 for(const {uid} of rows){
  const q=await p.query("SELECT state FROM sp_pay_v1 WHERE uid=$1",[uid]);
  const s=q.rows[0]?.state;
  if(!s)continue;
  for(const e of events(s,Date.now())){
   const id=hash(JSON.stringify([uid,e.type,e.id]));
   if((await p.query('SELECT 1 FROM sp_mail_log_v1 WHERE id=$1',[id])).rowCount)continue;
   try{
    const email=String(lookup(uid)||'').trim().toLowerCase();
    if(!email||hash(JSON.stringify([uid,email]))!==e.owner)continue;
    if(e.type==='due'){
     const latest=(await p.query('SELECT state FROM sp_pay_v1 WHERE uid=$1',[uid])).rows[0]?.state;
     if(!latest||latest.closing||!events(latest,Date.now()).some(x=>x.type==='due'&&x.id===e.id))continue;
    }
    await deliver(email,e.type,id,e.value);
    await p.query('INSERT INTO sp_mail_log_v1(id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
   }catch{console.warn('[SP Mail] retry',e.type);break}
  }
 }
}
export function wake(){
 if(!enabled()||!lookup)return;
 if(working){rerun=true;return}
 working=true;
 setImmediate(async()=>{try{await flush()}catch{console.warn('[SP Mail] queue unavailable')}finally{working=false;if(rerun){rerun=false;wake()}}})
}
export function installMail(app,getEmail){
 lookup=getEmail;
 let last=0;
 app.post('/hooks/sp-mail-tick',(req,res)=>{
  const {ts,signature}=req.body||{};
  if(!enabled()||!Number.isSafeInteger(ts)||Math.abs(Date.now()-ts)>300000||typeof signature!=='string'||!/^[a-f0-9]{64}$/.test(signature)||!timingSafeEqual(Buffer.from(signature),Buffer.from(mac('tick:'+ts))))return res.sendStatus(403);
  if(ts>last){last=ts;wake()}
  res.sendStatus(202)
 });
 console.log('[SP Mail]',enabled()?'configured':'OFF');
}
