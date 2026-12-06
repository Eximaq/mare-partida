import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
test('the restricted Docker build context includes every explicitly copied root runtime dependency',()=>{
 const root=new URL('../../',import.meta.url),docker=readFileSync(new URL('infra/docker/game-server.Dockerfile',root),'utf8');
 const allow=new Set(readFileSync(new URL('.dockerignore',root),'utf8').split(/\r?\n/));
 for(const line of docker.split(/\r?\n/).filter(l=>l.startsWith('COPY ')&&!l.includes('--from='))){
  for(const file of line.trim().split(/\s+/).slice(1,-1))if(file.includes('.')){
   assert(existsSync(new URL(file,root)),`Missing runtime source: ${file}`);
   assert(allow.has('!'+file),`Docker context excludes runtime source: ${file}`);
  }
 }
 assert(allow.has('**'),'Build context remains deny-by-default');
 assert(![...allow].some(l=>l.startsWith('!.env')||l==='!infra/local/**'));
});

test('the shipped modules can load the authoritative catalog and battle runtime without omitted imports',async()=>{
 const {mkdtempSync,copyFileSync,rmSync,mkdirSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join,dirname,basename}=await import('node:path'),{spawnSync}=await import('node:child_process');
 const root=new URL('../../',import.meta.url),docker=readFileSync(new URL('infra/docker/game-server.Dockerfile',root),'utf8'),directory=mkdtempSync(join(tmpdir(),'mare-container-modules-'));
 try{
  // Mirror modules and JSON explicitly shipped by COPY, including nested map data.
  // Node resolves their real transitive imports inside this isolated directory.
  for(const line of docker.split(/\r?\n/).filter(l=>l.startsWith('COPY ')&&!l.includes('--from='))){
   const parts=line.trim().split(/\s+/),destination=parts.at(-1)!;
   for(const file of parts.slice(1,-1))if(/\.(?:js|cjs|json)$/.test(file)){
    const target=join(directory,destination.endsWith('/')?destination+basename(file):destination);
    mkdirSync(dirname(target),{recursive:true});copyFileSync(new URL(file,root),target);
   }
  }
  const result=spawnSync(process.execPath,['-e',"require('./akuma-system.js');require('./world-catalog.cjs').load();require('./world-battle.cjs');require('./fruit-runtime.cjs');const war=require('./kingdom-war.js'),arena=require('./kingdom-war-combat.cjs');arena.checkArena(war.rules.arena);arena.checkArena('impel-down');const coliseu=require('./coliseu-combat.cjs');if(!coliseu.navigation().walkable(1536,1180))throw Error('Coliseu navigation missing in shipped runtime');"],{cwd:directory,encoding:'utf8'});
  assert.equal(result.status,0,`Container runtime import failed: ${result.error?.message||result.stderr}`);
 }finally{rmSync(directory,{recursive:true,force:true});}
});
