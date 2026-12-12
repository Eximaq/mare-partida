import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {createServer,type AddressInfo} from 'node:net';
import {authDatabase} from './auth-support.mjs';

async function launch(databaseUrl:string){
 const reserve=createServer().listen(0,'127.0.0.1');await once(reserve,'listening');
 const port=(reserve.address() as AddressInfo).port;await new Promise<void>(resolve=>reserve.close(()=>resolve()));
 const child=fork('apps/game-server/dist/main.js',[],{env:{PATH:process.env.PATH,HOST:'127.0.0.1',PORT:String(port),NODE_ENV:'test',AUTH_ENABLED:'false',DATABASE_URL:databaseUrl},stdio:['ignore','pipe','pipe','ipc']});
 let output='',error='';const exit=once(child,'exit');
 child.stdout!.on('data',chunk=>{output+=chunk;});child.stderr!.on('data',chunk=>{error+=chunk;});
 try{
  const event=await new Promise<string>((resolve,reject)=>{
   const check=()=>{if(output.includes('"event":"listening"'))done('listening');else if(error.includes('"event":"startup_failed"'))done('startup_failed');};
   const done=(value:string)=>{clearTimeout(timeout);child.stdout!.off('data',check);child.stderr!.off('data',check);resolve(value);};
   const timeout=setTimeout(()=>{child.kill();reject(Error('API did not report startup outcome'));},10000);
   child.stdout!.on('data',check);child.stderr!.on('data',check);check();
  });
  if(event==='listening')child.send('local-stop');
  const [code]=await exit;return {event,code,output,error};
 }finally{if(child.exitCode===null)child.kill();}
}

test('actual server refuses a pending economy migration before listening and starts after the schema is restored',()=>authDatabase(async({pool})=>{
 const migration=(await pool.query("DELETE FROM mare_meta.schema_migrations WHERE name='0137_berry_economy.sql' RETURNING name,checksum")).rows[0];
 assert.ok(migration);
 const blocked=await launch(pool.options.connectionString!);
 assert.equal(blocked.event,'startup_failed');assert.equal(blocked.code,1);assert.equal(blocked.output.includes('listening'),false);
 await pool.query('INSERT INTO mare_meta.schema_migrations(name,checksum) VALUES($1,$2)',[migration.name,migration.checksum]);
 const started=await launch(pool.options.connectionString!);assert.equal(started.event,'listening');assert.equal(started.code,0);
}));
