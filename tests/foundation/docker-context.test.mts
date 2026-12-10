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
  const result=spawnSync(process.execPath,['-e',`
   const assert=require('node:assert/strict'),E=require('./world-battle.cjs');
   const pets=require('./pet-rules.cjs');
   assert.equal(pets.byId('gonbe').name,'Gonbe');
   assert.equal(pets.incomingDamage(100,'onimaru',{pvp:true}),90);
   require('./akuma-system.js');require('./world-catalog.cjs').load();require('./fruit-runtime.cjs');
   const war=require('./kingdom-war.js'),arena=require('./kingdom-war-combat.cjs');
   arena.checkArena(war.rules.arena);arena.checkArena('impel-down');
   const coliseu=require('./coliseu-combat.cjs');
   if(!coliseu.navigation().walkable(1536,1180))throw Error('Coliseu navigation missing in shipped runtime');
   // Exercise lazy artwork metadata imports through actual server casts too:
   // loading the entry points alone cannot reveal a missing Supa dependency.
   const C=require('./character-system.js'),F=require('./forge-system.js'),V=require('./fruit-lower-visuals.cjs');
   const nav=require('./kingdom-war-navigation.cjs').navigation(),now=Date.now();
   for(const [fruitId,key,lane,kind]of [
    ['akuma_supa_supa','1','bursts','supa-slash'],['akuma_horu_horu','2','bursts','horu-heal'],
    ['akuma_beta_beta','1','bursts','beta-burst'],['akuma_bomu_bomu','1','bursts','bomu-impact'],
    ['akuma_jiki_jiki','2','bursts','jiki-impact'],['akuma_ryu_ryu','1','actions','ryu']]){
    const stats=C.derive({classId:'sword',level:60},E.catalog.classes.sword,E.catalog.factions.pirate,F.aggregate({},[]));
    stats.maxEnergy=1000;const battle=E.create(null,stats,now),hero={x:1100,y:850,direction:'right'};
    Object.assign(battle,{area:'good-valley',auto:false,autoSkills:false,hp:stats.maxHP*.5,
     mobs:[{id:'enemy',alive:true,hp:1e7,maxHP:1e7,x:1150,y:850,defense:0,magicDefense:0,attack:10}],targetId:'enemy'});
    const context={hero,nav,stats,baseStats:stats,fruitId,classId:'sword',factionId:'pirate',level:60,now,
     dt:.05,rng:()=>.5,shared:{actorId:'self',owns:()=>false},pvp:{hit:()=>{}}};
    E.fruitTransform(battle,true,context);assert.equal(E.fruitCast(battle,key,context),true,fruitId+' real cast');
    for(let ms=50;ms<=1200;ms+=50)E.step(battle,{...context,now:now+ms});
    assert.ok(V.view(battle.fruit,(now+1200)/1000)?.[lane]?.some(e=>e.kind===kind),fruitId+' captured '+kind);
   }
  `],{cwd:directory,encoding:'utf8'});
  assert.equal(result.status,0,`Container runtime import failed: ${result.error?.message||result.stderr}`);
 }finally{rmSync(directory,{recursive:true,force:true});}
});
