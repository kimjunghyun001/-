import {engine} from './live.mjs';
import assert from 'node:assert/strict';
const uid='a',u={id:uid,email:'test@example.org'};
const {createHash}=await import('node:crypto');
const g={verified:1,review:'guardian',audit:[{evidence:'MOCK'}],approved:true,request:'req',ref:'tester',owner:createHash('sha256').update(JSON.stringify([uid,u.email])).digest('hex')};
const env={SCOREPATH_LIVE_STAGE:'pilot',SCOREPATH_PAYMENT_MODE:'portone',SCOREPATH_PG_ENV:'live',SCOREPATH_ALLOW_LIVE_CHARGES:'true',SCOREPATH_LEGAL_RELEASE_READY:'true',SCOREPATH_POLICIES_APPROVED:'true',SCOREPATH_BUSINESS_NAME:'mock',SCOREPATH_SUPPORT_EMAIL:u.email,PORTONE_CHANNEL_KEY:'channel-key-live',PORTONE_API_SECRET:'mock',PORTONE_WEBHOOK_SECRET:'mock',PORTONE_STORE_ID:'store-mock',SCOREPATH_LIVE_VAULT_KEY:'1'.repeat(64),SCOREPATH_PILOT_REF:'tester'};
let data={},locked=false,post=0,book=0,stop=0,refund=0,card,lose=false,omit=false;
const db={check:async()=>g,read:async()=>data,locked:async(_,fn)=>{if(locked)throw Error();locked=true;try{const s=structuredClone(data);return await fn(s,async()=>{data=structuredClone(s)})}finally{locked=false}}};
const channel={key:env.PORTONE_CHANNEL_KEY,pgProvider:'KPN',type:'LIVE'},payments={},key='billing-key-mock';
async function http(url,opt){
 const path=new URL(url).pathname,body=opt.body&&JSON.parse(opt.body),pid=path.split('/')[2];
 let x;
 if(path.startsWith('/billing-keys/'))x=card;
 else if(opt.method==='GET'){if(omit)throw Error();x=payments[pid]}
 else if(path.endsWith('/billing-key')){
 post++;assert.equal(body.amount.total,9900);
 x=payments[pid]={...body,channel,id:pid,status:'PAID',paidAt:new Date().toISOString()};if(lose)throw Error()
 }else if(path.endsWith('/schedule')){book++;payments[pid]={...body.payment,channel,id:pid,scheduleId:'mock',paidAt:body.timeToPay,status:'PAID'};x={schedule:{id:'mock'}}}
 else if(path.endsWith('/cancel')){refund++;payments[pid].status='CANCELLED';payments[pid].amount.cancelled=9900;x={}}
 else if(opt.method==='DELETE'){stop++;x={revokedScheduleIds:['mock']}}
 else throw Error('unexpected');
 return {ok:true,json:async()=>x}
}
let op=engine(db,env,http);
const start=async()=>{
 const v=await op.status(u);
 const q=await op.start(uid,u,{mode:v.mode,noticeVersion:'sp-notice-v1',terms:true,renew:v.mode==='public',policy:v.policy,price:9900,name:'테스트'});
 card={status:'ISSUED',billingKey:key,issueId:q.issueId,customer:{id:q.customer.customerId},storeId:q.storeId,channels:[channel]};
 return {billingKey:key,issueId:q.issueId,charge:9900}
};
assert.equal((await engine(db,{...env,SCOREPATH_ALLOW_LIVE_CHARGES:'false'},http).status(u)).ready,false);
g.ref='wrong';await assert.rejects(start());g.ref='tester';g.approved=false;await assert.rejects(start());g.approved=true;
await assert.rejects(op.start(uid,u,{mode:'pilot',terms:true,renew:false,policy:(await op.status(u)).policy,price:9900,name:'mock'}));
let b=await start();
assert.equal(data.intent.noticeVersion,'sp-notice-v1');
assert(data.intent.noticeAcceptedAt>0);
channel.type='TEST';await assert.rejects(op.charge(uid,u,b));channel.type='LIVE';
await assert.rejects(op.charge(uid,u,{...b,charge:100}));await assert.rejects(op.charge(uid,{...u,email:'different'},b));assert.equal(post,0);
lose=true;const results=await Promise.allSettled([op.charge(uid,u,b),op.charge(uid,u,b)]);assert(results[0].value.paid);
assert(op.entitled(data));assert.equal(post,1);assert.equal(book,0);await assert.rejects(op.charge(uid,u,b));
await op.refund(uid,data.last);assert(!op.entitled(data));assert.equal(refund,1);
data={};env.SCOREPATH_RECURRING_CONFIRMED='true';env.SCOREPATH_LIVE_STAGE='public';op=engine(db,env,http);g.ref='ordinary';assert((await op.status(u)).ready);
g.approved=false;await assert.rejects(start());g.approved=true;
await assert.rejects(op.start(uid,u,{mode:'public',policy:(await op.status(u)).policy,price:9900,terms:true,renew:false,name:'mock'}));
b=await start();
omit=true;await assert.rejects(op.charge(uid,u,b));await assert.rejects(start());omit=false;await op.sync(uid);assert.equal(book,1);
assert(!JSON.stringify(data).includes(key));await op.sync(uid,data.last);assert.equal(book,1);
const end=data.end,renew=data.next.id;await assert.rejects(op.sync(uid,renew));data.next.due=Date.now()-1;const due=data.next.due;await op.sync(uid,renew);assert.equal(data.end-due,2592000000);
await op.sync(uid,renew);assert.equal(book,2);assert.equal(post,2);
await db.locked(uid,(s,save)=>op.stop(uid,s,save));assert(op.entitled(data));assert(!data.next);assert.equal(stop,1);
await op.refund(uid,renew);assert.equal(refund,1);await op.refund(uid,renew,true);assert.equal(refund,2);assert(!op.entitled(data));
// SP_RENEW_REVIEW_V1
data={};b=await start();await op.charge(uid,u,b);
const before=book,queued=data.next.id;
g.approved=false;g.review='revoke';
data.next.due=Date.now()-1;
await op.sync(uid,queued);assert.equal(book,before);assert(!data.next&&!data.auto&&!data.cipher);
console.log('PASS public, non-pilot account, consent, eligibility revoked / mock only');
console.log('PASS • pilot, amount, consent, channel, duplicate, timeout, 30 days, cancel, refund / mock only');
