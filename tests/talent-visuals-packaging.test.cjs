'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');

test('the Docker runtime can load combat and project talent visuals using only shipped files',t=>{
 const runtime=fs.mkdtempSync(path.join(os.tmpdir(),'kaizoku-talent-runtime-'));
 t.after(()=>fs.rmSync(runtime,{recursive:true,force:true}));
 const rules=fs.readFileSync(path.join(root,'.dockerignore'),'utf8').split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#'));
 const included=file=>{
  let allow=true;
  for(const rule of rules){const negate=rule.startsWith('!'),pattern=(negate?rule.slice(1):rule).replace(/^\/|\/$/g,'');
   if(path.matchesGlob(file,pattern))allow=negate;
  }
  return allow;
 };
 const dockerfile=fs.readFileSync(path.join(root,'infra/docker/game-server.Dockerfile'),'utf8');
 let runtimeStage=false;
 for(const line of dockerfile.split(/\r?\n/)){
  if(/^FROM\s/i.test(line)){runtimeStage=/\sAS runtime$/i.test(line);continue;}
  if(!runtimeStage||!line.startsWith('COPY ')||line.startsWith('COPY --'))continue;
  const parts=line.trim().split(/\s+/),destination=parts.at(-1);
  for(const source of parts.slice(1,-1)){
   if(!/\.(?:c?js|json)$/.test(source)||!included(source))continue;
   const target=path.join(runtime,destination==='./'?path.basename(source):destination);
   fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(root,source),target);
  }
 }
 const result=spawnSync(process.execPath,['-e',`
  const assert=require('node:assert/strict');
  const engine=require('./world-battle.cjs'),visuals=require('./talent-visuals.cjs');
  assert.equal(typeof engine.create,'function');
  const battle={area:'beach',hp:100,seq:7};
  visuals.record(battle,{type:'talent',kind:'meteor',seq:7,x:10,y:20,at:1000});
  assert.deepEqual(visuals.view(battle,1100),{version:1,at:1100,
   events:[{seq:7,kind:'meteor',x:10,y:20,at:1000,durationMs:500}],fields:[]});
 `],{cwd:runtime,encoding:'utf8'});
 assert.equal(result.status,0,result.stderr||result.stdout||String(result.error));
});
