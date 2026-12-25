import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {once} from 'node:events'
const processServer=spawn(process.execPath,['dist/main.js'],{env:{...process.env,NODE_ENV:'production',HOST:'127.0.0.1',PORT:'8787',TRUSTED_PROXY_IP:'127.0.0.1',DATABASE_URL:'postgresql://postgres@localhost/kz25_prova_25122026?host=%2Fvar%2Frun%2Fpostgresql',AUTH_ENABLED:'true',AUTH_PUBLIC_ORIGIN:'https://localhost',SUPABASE_URL:'https://laboratorio-nao-conectado.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_local_test',AUTH_ENCRYPTION_KEY:randomBytes(32).toString('base64'),SESSION_ABSOLUTE_SECONDS:'86400',SESSION_IDLE_SECONDS:'7200',PROVIDER_RECHECK_SECONDS:'300'},stdio:'inherit'})
const local='http://127.0.0.1:8787'
try{
 let ready
 for(let i=0;i<60;i++){
  assert.equal(processServer.exitCode,null)
  try{ready=await fetch(local+'/health/ready',{signal:AbortSignal.timeout(800)});if(ready.ok)break}catch{}
  await new Promise(r=>setTimeout(r,500))
 }
 assert.equal(ready?.status,200)
 const noCookie=await fetch(local+'/v1/character/state',{headers:{origin:'https://localhost'}})
 assert([400,401,403,404].includes(noCookie.status))
 console.log('PASS inicialização HTTP com autenticação configurada e simuladores ativos. Resposta sem sessão',noCookie.status)
}finally{
 if(processServer.exitCode===null){processServer.kill('SIGTERM');await once(processServer,'exit')}
}
