// Run only on an operator computer. The payer must have requested a refund.
import {engine,database} from './live.mjs';
import {createInterface} from 'node:readline/promises';
const r=createInterface({input:process.stdin,output:process.stdout});
try{
 const db=database(),op=engine(db);
 const pid=(await r.question('주문번호 > ')).trim();
 if(!/^SP[a-f0-9]{28}$/.test(pid))throw Error();
 const uid=await db.lookup(pid);if(!uid)throw Error();
 const s=await db.read(uid),p=s.orders.find(x=>x.id===pid);
 console.log(pid,p.status,p.refund||'환불 요청 없음');
 if(process.argv[2]==='refund'&&p.refund==='REQUESTED'&&s.last===pid){
  if((await r.question('전액 9,900원 환불 및 갱신 중지 승인 시 REFUND 9900 > '))==='REFUND 9900'){
   const out=await op.refund(uid,pid,true);console.log(out.cancelled?'전액 취소 확인':'PG 확인 필요')
  }
 }
}catch(e){console.error(e.display?e.message:'주문번호, DB 또는 운영자 설정을 확인하세요.');process.exitCode=1}
finally{r.close()}
