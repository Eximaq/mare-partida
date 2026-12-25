'use strict'
// Entrada via configuração pg local. Nunca passar credenciais na linha de comando.
const fs=require('fs'),path=require('path'),{Client}=require('pg')
const {plan}=require('./direitos.cjs')
const {stage,hash,collect}=require('./transferir.cjs')
process.umask(0o077)
const [op='simular',dir,approval]=process.argv.slice(2)
async function run(){
 if(!process.env.PGDATABASE||!['simular','congelar','importar'].includes(op))throw Error('Configuração ausente')
 const db=new Client({application_name:'kz25-'+op,connectionTimeoutMillis:5000,statement_timeout:30000})
 await db.connect()
 try{
  if(op==='importar'){
   if(!dir||!approval||process.env.KZ_DESTINO_CONFIRMADO!==process.env.PGDATABASE)throw Error('Destino não confirmado')
   const bundle=JSON.parse(fs.readFileSync(path.join(dir,'corte.json'),'utf8'))
   const review=JSON.parse(fs.readFileSync(approval,'utf8'))
   if(!review.shaBackup||!/^[a-f0-9]{64}$/.test(review.shaBackup))throw Error('Backup obrigatório')
   for(const k of ['backupRestaurado','estornosConciliados','congelado','autorizado'])if(review[k]!==true)throw Error('Sem autorização')
   return await stage(db,bundle,review)
  }
  const query=fs.readFileSync(path.join(__dirname,'../sql/corte.sql'),'utf8')
  const bundle=await collect(db,query)
  const {summary,issues,rights}=plan(bundle.cut)
  if(op==='congelar'){
   if(!dir||!path.isAbsolute(dir)||!(Date.parse(bundle.cut.at)>=Date.parse('2026-12-25T03:00:00Z')))throw Error('Corte não autorizado')
   bundle.entitlements=rights
   fs.mkdirSync(dir,{mode:0o700})
   fs.writeFileSync(path.join(dir,'corte.json'),JSON.stringify(bundle),{flag:'wx',mode:0o600})
   fs.writeFileSync(path.join(dir,'revisar.json'),JSON.stringify(issues),{flag:'wx',mode:0o600})
  }
  if(issues.length)process.exitCode=2
  return {at:bundle.cut.at,digest:hash(bundle),summary}
 }finally{await db.end()}
}
run().then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error('Interrompido',op,e.code||'verificar pré-condições');process.exitCode=1})
