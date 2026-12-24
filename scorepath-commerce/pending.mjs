import pg from 'pg';
if(!process.env.DATABASE_URL)throw Error('DATABASE_URL 설정을 확인하세요.');
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1,connectionTimeoutMillis:8000,statement_timeout:10000});
try{
 const {rows}=await pool.query("SELECT state->>'ref' AS ref,state->>'requestTime' AS requested FROM scorepath_precheck_v1 WHERE state->>'review'='pending' ORDER BY state->>'requestTime'");
 console.log('검토 대기',rows.length,'건');
 for(const row of rows)if(/^[a-f0-9]{24}$/.test(row.ref))console.log(new Date(Number(row.requested)).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}),row.ref);
 if(rows.length)console.log('실제 확인 기록을 대조한 뒤 기존 gate.mjs review 명령을 사용하세요.');
}catch{console.error('대기 목록 조회 실패. DB 연결과 테이블을 확인하세요.');process.exitCode=1}
finally{await pool.end()}
