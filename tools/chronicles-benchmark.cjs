#!/usr/bin/env node
'use strict';
// Reproducible isolated combat, deliberately bypassing access/inventory gates.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{gzipSync}=require('node:zlib');
const E=require('../world-battle.cjs'),S=require('../chronicles-battle.cjs'),R=require('../chronicles-rules.cjs');
const W=require('../world-catalog.cjs').load(),Arena=require('../chronicles-world.js');
const F=require('./chronicles/fixtures.cjs'),Forge=require('../forge-system.js'),Fruit=require('../akuma-system.js');
const root=path.resolve(__dirname,'..');
const nav=W.navigation(Arena.MAP_ID),start=1000000,stock=100000;
const sum=values=>values.reduce((total,value)=>total+value,0);
const mean=values=>values.length?sum(values)/values.length:null;
const rounded=value=>Number.isFinite(value)?Math.round(value*1000)/1000:null;
function rngFor(seed){return function(){let t=seed+=0x6D2B79F5;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}

function configurations({profiles=['equipped','strong'],pilots=['auto']}={}){
  const result=[];
  const add=(g,profile,pilot,kind,members,tag)=>result.push({guardianId:g.id,kind,profile,pilot,members,tag});
  for(const g of R.guardians)for(const profile of profiles)for(const pilot of pilots){
    for(const classId of F.classIds)for(const offset of [0,10,20,40])add(g,profile,pilot,'solo',[{classId,level:g.level+offset}],classId+'+'+offset);
    // Preserve the defensive Bari build and compare the same investment with
    // Gura at every requested level offset, not only the favorable level 80.
    if(g.id==='benn-beckman'&&profile==='strong')for(const offset of [0,10,20,40])
      add(g,profile,pilot,'solo',[{classId:'brawler',level:g.level+offset,fruitId:'akuma_gura_gura'}],'brawler-gura+'+offset);
    // Rotations include every class, with each class also tested as first
    // participant. These are composition samples, not all combinatorial parties.
    for(const size of [2,3,4])for(let anchor=0;anchor<F.classIds.length;anchor++){
      const members=Array.from({length:size},(_,i)=>({classId:F.classIds[(anchor+i)%F.classIds.length],level:g.level}));
      add(g,profile,pilot,'party',members,'rotation-'+size+'-'+anchor);
    }
    for(const members of [['cyborg','healer'],['sword','strategist','healer'],['brawler','gunner','rogue','healer']])
      add(g,profile,pilot,'support',members.map(classId=>({classId,level:g.level})),'support-'+members.length);
    add(g,profile,pilot,'mixed',['cyborg','sword','strategist','healer'].map((classId,i)=>({classId,level:g.level+[-10,0,10,20][i]})),'mixed-4');
  }
  return result;
}

function evade(actor,boss,now){
  const warning=boss.telegraph,shapes=warning?.shapes||[];
  if(actor.evadeUntil>now){actor.b.auto=false;return;}
  actor.b.auto=true;actor.manualPath.length=0;
  // Optional sensitivity pilot sees only a committed visible telegraph, reacts
  // after 250ms, walks a legal path and sacrifices attacks while moving away.
  if(!warning||now-warning.startedAt<250||!shapes.some(shape=>S.contains(shape,actor.hero)))return;
  let best=null;
  for(const radius of [90,150,220,300])for(let i=0;i<16;i++){
    const angle=i*Math.PI/8,destination={x:actor.hero.x+Math.cos(angle)*radius,y:actor.hero.y+Math.sin(angle)*radius};
    if(!nav.walkable(destination.x,destination.y)||shapes.some(shape=>S.contains(shape,destination)))continue;
    const route=nav.path(actor.hero,destination);if(!route.length)continue;
    let length=0,previous=actor.hero;for(const point of route){length+=Math.hypot(point.x-previous.x,point.y-previous.y);previous=point;}
    if(!best||length<best.length)best={length,route};
  }
  if(best){actor.b.auto=false;actor.manualPath.splice(0,actor.manualPath.length,...best.route);actor.manualStart=now;actor.evadeUntil=warning.endAt+100;}
}

function run(config,{seed=1,seconds=600,dt=.1}={}){
  if(!R.getGuardian(config.guardianId)||!F.profiles[config.profile]||!['auto','dodge'].includes(config.pilot))throw Error('Invalid benchmark configuration');
  if(!(seconds>0)||!(dt>0)||dt>.25||!Number.isInteger(seed))throw RangeError('Invalid simulation limits');
  const rng=rngFor(seed),room=R.createRoom(config.guardianId,'benchmark:'+config.guardianId+':'+seed,config.members.length,start);
  const boss=room.mobs[0],initialHP=boss.hp;
  const actors=config.members.map((member,index)=>{
    const fighter=F.fighter(member.classId,member.classId+'-'+index,{level:member.level,profile:config.profile,fruitId:member.fruitId});
    const b=E.create(null,fighter.stats,start,rng);
    Object.assign(b,{area:Arena.MAP_ID,chroniclesInstanceId:room.id,mobs:room.mobs,auto:true,autoSkills:true,haki:structuredClone(fighter.haki)});
    const actor={...fighter,b,hero:{...Arena.partySpawns[index],direction:'back'},connected:true,potions:stock,manaPotions:stock,manualPath:[],manualStart:start};
    actor.wear={owner:actor.id,begin:()=>Forge.beginWear(actor.equipment,F.items),confirm:action=>Forge.confirmWear(action,{equipment:actor.equipment,inventory:[]},F.items)};
    actor.telemetry={sequence:0,damageBySource:{},damageReceived:0,damageReceivedBy10s:{},healthRecovered:0,healthRecoveredBy10s:{},initialHp:b.hp,clockSeconds:0,healthPotions:0,manaPotions:0,skills:[0,0],deaths:0,respawns:0,basicAttempts:0,misses:0,travel:0,firstDamage:null,last:{...actor.hero}};
    // Observe exactly the assignments performed by the real engine, including
    // passive fruit regeneration and potion restores that emit no heal event.
    // No callback or PvP context is injected into combat rules.
    let hp=b.hp;
    Object.defineProperty(b,'hp',{enumerable:true,configurable:true,get:()=>hp,set:value=>{
      if(value>hp){const amount=value-hp,m=actor.telemetry,bucket=Math.floor(m.clockSeconds/10)*10;
        m.healthRecovered+=amount;m.healthRecoveredBy10s[bucket]=(m.healthRecoveredBy10s[bucket]||0)+amount;}
      hp=value;
    }});
    return actor;
  });
  let elapsed=0;
  while(elapsed<seconds-1e-8&&boss.alive&&boss.hp>0&&actors.some(actor=>actor.b.hp>0)){
    const step=Math.min(dt,seconds-elapsed);elapsed+=step;const now=start+elapsed*1000;
    for(const actor of actors){
      actor.telemetry.clockSeconds=elapsed;
      if(actor.b.hp<=0)continue;
      if(config.pilot==='dodge')evade(actor,boss,now);
      // A healer retains class healing instead of locking it behind Zoan form.
      if(actor.classId!=='healer'&&Fruit.isZoan(Fruit.byId(actor.fruitId))&&!actor.b.fruit?.transformed)E.fruitTransform(actor.b,true,{...actor,nav,now});
      if(actor.haki.unlocked&&actor.b.haki.current>=50&&Math.hypot(actor.hero.x-boss.x,actor.hero.y-boss.y)<=360)E.hakiCast(actor.b,{...actor,nav,now});
    }
    const results=S.step(room,actors,{nav,now,dt:step,rng});
    for(const actor of actors){
      const result=results.find(result=>result.id===actor.id),m=actor.telemetry;
      actor.potions-=result.potionsUsed;actor.manaPotions-=result.manaPotionsUsed;
      m.healthPotions+=result.potionsUsed;m.manaPotions+=result.manaPotionsUsed;
      m.travel+=Math.hypot(actor.hero.x-m.last.x,actor.hero.y-m.last.y);m.last={...actor.hero};
      const events=actor.b.events.filter(event=>event.seq>m.sequence);
      if(events.length&&events[0].seq>m.sequence+1)throw Error('Telemetry events dropped; reduce --dt');
      for(const event of events){
        if(event.type==='hurt'){const amount=event.amount||0,bucket=Math.floor(elapsed/10)*10;
          m.damageReceived+=amount;m.damageReceivedBy10s[bucket]=(m.damageReceivedBy10s[bucket]||0)+amount;}
        if(event.type==='death')m.deaths++;
        if(event.type==='respawn')m.respawns++;
        if(event.type==='attack')m.basicAttempts++;
        if(event.type==='miss')m.misses++;
        if(event.type==='skill')m.skills[event.index]++;
        if(event.type==='damage'){
          const key=event.source==='class'?'class-'+event.skillIndex:event.source||'talents-or-other';
          m.damageBySource[key]=(m.damageBySource[key]||0)+(event.amount||0);
          if(m.firstDamage===null)m.firstDamage=(event.at??now)-start;
        }
        m.sequence=event.seq;
      }
    }
  }
  const outcome=!boss.alive||boss.hp<=0?'victory':actors.every(actor=>actor.b.hp<=0)?'defeat':'timeout';
  const details=actors.map(actor=>{
    const m=actor.telemetry,contribution=room.contributions[actor.id]||{},current=E.combatStats(actor.b,actor);
    const minimumDurability=Math.min(...Object.values(actor.equipment).filter(item=>Forge.hasDurability(item,F.items)).map(item=>Forge.durabilityOf(item)/Forge.hitsPerPercent));
    // The server refreshes attributes after wear. These short simulations never
    // reach the 80% efficiency breakpoint; fail rather than silently diverge.
    if(minimumDurability<80)throw Error('Durability crossed stat breakpoint; extend fixture refresh before using this duration');
    return {id:actor.id,classId:actor.classId,level:actor.level,damage:contribution.damage||0,dps:(contribution.damage||0)/elapsed,
      healing:contribution.healing||0,support:contribution.support||0,damageReceived:m.damageReceived,
      initialHp:m.initialHp,healthRecovered:m.healthRecovered,healthRecoveredBy10s:m.healthRecoveredBy10s,damageReceivedBy10s:m.damageReceivedBy10s,
      healthPotions:m.healthPotions,manaPotions:m.manaPotions,deaths:m.deaths,respawns:m.respawns,
      basicAttempts:m.basicAttempts,misses:m.misses,skills:m.skills,damageBySource:m.damageBySource,
      firstDamageSeconds:m.firstDamage===null?null:m.firstDamage/1000,travel:m.travel,
      hp:actor.b.hp,maxHp:current.maxHP,energy:actor.b.energy,maxEnergy:current.maxEnergy,minimumDurabilityPercent:minimumDurability};
  });
  return {...config,seed,seconds:rounded(elapsed),outcome,initialGuardianHP:initialHP,remainingGuardianHP:Math.max(0,boss.hp),
    pressure:boss.chroniclesPressure?{...boss.chroniclesPressure}:null,
    guardianHealed:boss.chronicles.healed||0,guardianCasts:{...boss.chronicles.counts},guardianDamageBySkill:{...boss.chronicles.damageBySkill},
    damageDealt:sum(details.map(actor=>actor.damage)),dps:sum(details.map(actor=>actor.damage))/elapsed,
    damageReceived:sum(details.map(actor=>actor.damageReceived)),healthPotions:sum(details.map(actor=>actor.healthPotions)),manaPotions:sum(details.map(actor=>actor.manaPotions)),
    healthRecovered:sum(details.map(actor=>actor.healthRecovered)),
    healing:sum(details.map(actor=>actor.healing)),support:sum(details.map(actor=>actor.support)),survivors:details.filter(actor=>actor.hp>0).length,
    respawns:sum(details.map(actor=>actor.respawns)),actors:details};
}

const configurationKey=row=>JSON.stringify([row.guardianId,row.kind,row.profile,row.pilot,row.members]);
function summarize(rows){
  const groups=new Map();for(const row of rows){const key=configurationKey(row);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
  return [...groups.values()].map(trials=>{
    const first=trials[0],wins=trials.filter(trial=>trial.outcome==='victory');
    return {guardianId:first.guardianId,kind:first.kind,profile:first.profile,pilot:first.pilot,members:first.members,
      participants:first.members.length,runs:trials.length,wins:wins.length,defeats:trials.filter(trial=>trial.outcome==='defeat').length,timeouts:trials.filter(trial=>trial.outcome==='timeout').length,
      successRate:wins.length/trials.length,meanSeconds:mean(trials.map(trial=>trial.seconds)),meanVictorySeconds:mean(wins.map(trial=>trial.seconds)),
      meanDps:mean(trials.map(trial=>trial.dps)),meanDamageReceived:mean(trials.map(trial=>trial.damageReceived)),
      meanHealthRecovered:mean(trials.map(trial=>trial.healthRecovered)),
      meanHealthPotions:mean(trials.map(trial=>trial.healthPotions)),meanManaPotions:mean(trials.map(trial=>trial.manaPotions)),meanHealing:mean(trials.map(trial=>trial.healing)),
      meanGuardianRemainingPercent:mean(trials.map(trial=>trial.remainingGuardianHP/trial.initialGuardianHP*100))};
  });
}
function csv(rows){
  if(!rows.length)return '';
  const keys=Object.keys(rows[0]),cell=value=>{const string=typeof value==='object'?JSON.stringify(value):String(value??'');return /[",\r\n]/.test(string)?'"'+string.replaceAll('"','""')+'"':string;};
  return [keys.join(','),...rows.map(row=>keys.map(key=>cell(row[key])).join(','))].join('\n')+'\n';
}
function evidenceBytes(data){
  // Simulation evidence is reproducible across fast and slow machines. Gzip
  // carries no wall clock timestamp; runtime duration remains in CLI output.
  const {wallSeconds,...evidence}=data;
  return gzipSync(JSON.stringify(evidence)+'\n',{level:9,mtime:0});
}
const format=value=>value===null?'—':rounded(value).toLocaleString('pt-BR',{maximumFractionDigits:2});
function report(data){
  const rows=data.summary,profiles=[...new Set(rows.map(row=>row.profile))];
  const near=rows.filter(row=>row.kind==='solo'&&row.profile==='strong'&&row.members[0].level-R.getGuardian(row.guardianId).level<20&&row.wins>0);
  const autoNear=near.filter(row=>row.pilot==='auto'),dodgeNear=near.filter(row=>row.pilot==='dodge');
  const benn80=rows.filter(row=>row.guardianId==='benn-beckman'&&row.kind==='solo'&&row.profile==='strong'&&row.members[0].level===80);
  const output=['# Crônicas do Século Perdido — medições de combate','',
    '**Resultados medidos; este relatório não declara o balanceamento aprovado.** A calibração está explícita nas regras versionadas. O executor lê essas regras e nunca as modifica durante uma simulação.','',
    `Execução: ${data.runs.length} tentativas, ${rows.length} configurações, ${data.options.runs} sementes por configuração, limite ${data.options.seconds}s, passo externo ${data.options.dt}s e subpassos reais de 0,05s.`,`Motor: \`${data.provenance.engineRulesHash}\`.`,`Crônicas: \`${data.provenance.files['chronicles-rules.js']}\` (regras), \`${data.provenance.files['chronicles-battle.cjs']}\` (simulador).`,'',
    '## Critérios e achados','',
    `- Solo forte no mesmo nível/+10, modo automático nativo: **${autoNear.length?'NÃO ATENDIDO':'nenhuma vitória observada'}**; ${autoNear.length} configurações com ao menos uma vitória.`,
    `- Solo forte no mesmo nível/+10, piloto de desvio: **${dodgeNear.length?'critério literal NÃO ATENDIDO':rows.some(row=>row.pilot==='dodge')?'nenhuma vitória observada':'não medido neste recorte'}**; ${dodgeNear.length} configurações com ao menos uma vitória. O desvio é movimento legal, não alteração de atributos.`,
    `- Benn Nv.40 contra personagens Nv.80 fortes: ${benn80.length?benn80.map(row=>`${row.members[0].classId}${row.members[0].fruitId?' (Gura)':''}/${row.pilot}: ${row.wins}/${row.runs}, ${format(row.meanVictorySeconds)}s nas vitórias`).join('; '):'não incluído neste recorte'}.`,
    '- Restrições de acesso não participam desta simulação; cada solo foi realmente resolvido pelo combate.',
    '- Falta de Poneglyph, atomicidade, inventário cheio, desconexão/reconexão e duplicação de recompensas pertencem aos testes de integração do servidor; não são resultados deste benchmark.',''];
  output.push('## Alcance da viabilidade demonstrada','',
    '| Perfil | Piloto | Vitórias/tentativas | Duplas | Trios | Quartetos |','|---|---|---:|---:|---:|---:|');
  for(const profile of profiles)for(const pilot of [...new Set(rows.filter(row=>row.profile===profile).map(row=>row.pilot))]){
    const trials=data.runs.filter(row=>row.profile===profile&&row.pilot===pilot),rate=group=>group.length?sum(group.map(row=>row.outcome==='victory'?1:0))+'/'+group.length:'—';
    output.push(`| ${profile} | ${pilot} | ${rate(trials)} | ${[2,3,4].map(size=>rate(trials.filter(row=>row.kind!=='solo'&&row.members.length===size))).join(' | ')} |`);
  }
  const equipped=data.runs.filter(row=>row.profile==='equipped'&&row.pilot==='auto');
  if(equipped.length&&!equipped.some(row=>row.outcome==='victory'))output.push('',
    `**O perfil equipped não venceu nenhuma das ${equipped.length} tentativas, inclusive em Party.** A viabilidade cooperativa observada nesta calibração pertence às builds strong, com refino +20, pérolas Nv.5 e progressão veterana descrita abaixo. Os dados não demonstram uma experiência viável para o investimento intermediário +10/pérolas Nv.3; essa limitação permanece visível, em vez de ser omitida ou substituída por uma build diferente.`);
  const marcoFar=data.runs.filter(row=>row.guardianId==='marco'&&row.profile==='strong'&&row.pilot==='auto'&&row.kind==='solo'&&row.members[0].level===220);
  if(marcoFar.length&&!marcoFar.some(row=>row.outcome==='victory'))output.push('',
    `**Marco permanece um encontro cooperativo nas builds medidas:** não houve vitória solo Nv.220 em ${marcoFar.length} tentativas. O teto de equipamento Nv.180 reduz a diferença real de atributos; a seção de progressão abaixo apresenta os números. Não se afirma que +40 níveis garantem vitória nesse guardião.`);
  output.push('',
    '## Fixtures e limites','',
    '- `equipped`: arma lendária nativa, conjuntos épicos nativos, demais acessórios disponíveis; refino +10, potencial 90, pérolas Nv. 3.',
    '- `strong`: +20, potencial 100 e pérolas Nv. 5; arma lendária nativa; abaixo de 100, peças de armadura lendárias obtidas pela fusão básica habilitada; a partir de 100, conjunto lendário nativo. Supremo foi excluído porque sua receita de fusão está desabilitada.',
    `- Equipamentos limitados ao nível do personagem e ao maior nível de drop disponível (${F.maximumDropLevel}). Armas abaixo de 100 usam o contrato de síntese existente. Custos de refino são pagos pela função real, condicionando o sorteio ao sucesso; tempo/custo de aquisição de toda a build não é modelado.`,
    '- Perfis de atributos reais da classe. Veterano com saldo de PT legado congelado em min(nível,100), mais conquistas realmente validadas para o histórico controlado de riqueza/poder/nível/Haki. Esse saldo não é concedido a personagens novos. Sem bônus de tripulação, território, coleção de espadas ou cosméticos; hierarquia inicial 1.',
    '- Paridade verificada pelo teste `tests/foundation/chronicles-benchmark-fixtures.test.mts`: as instâncias passam no schema compartilhado e os atributos coincidem com `deriveOriginalFighter` do servidor para todas as classes nos níveis 40, 80 e 180.',
    '- Haki completo aprendido pelas transições reais de investimento somente a partir do nível 50; uso de Vontade, recargas e esgotamento reais. Frutas por classe e talentos constam integralmente no JSON de fixtures; não é busca exaustiva de todas as builds possíveis. O suporte usa Phoenix sem forçar transformação, preservando as curas de classe.',
    '- Estoque de poções suficiente para a tentativa, recuperação e recarga compartilhada reais de 15 s. A ferramenta desconta cada uso. Sem respawn; uma derrota encerra o solo ou remove o integrante do combate.',
    '- Navegação e spawns reais do santuário. `auto` usa ataques, skills, frutas, kiting e comportamento nativo do jogo. `dodge`, quando incluído, é um piloto separado que reage 250 ms após a sinalização e percorre uma rota legal, interrompendo ataques; nunca é agregado ao piloto `auto`.',
    '- Desgaste real a cada ação confirmada. A ferramenta rejeita uma simulação que cruze 80% de durabilidade sem recalcular atributos; todos os resultados emitidos permaneceram acima desse patamar.',
    '- DPS = dano efetivamente registrado / duração total, incluindo aproximação e movimento. Tempo de vitória exclui derrotas/timeouts. Dano por habilidade do guardião = perda efetiva de HP medida pelo motor, após mitigação; escudos e curas reativas podem produzir diferenças em relação aos eventos de dano recebido.',
    '- Recuperação de HP é observada em cada aumento real de HP escrito pelo motor, sem trocar fórmulas ou inserir contexto PvP. Inclui regeneração, poções, curas e talentos reativos; os registros por intervalo de 10 s permitem inspecionar a sustentação antes/depois da pressão. Cura aliada elegível para recompensa continua sendo o campo separado `healing` do simulador.',
    '- Sementes independentes medem variação do combate sobre um sorteio fixo e reproduzível de equipamento. Taxas observadas em poucas tentativas não provam impossibilidade universal nem estimam com precisão a população de jogadores.','',
    '## Atributos reais dos guardiões','',
    '| Guardião | Nível | HP1 | HP2 | HP3 | HP4 | Atq físico/mágico | Def física/mágica | Precisão | Movimento | Básico(s) | Alcance | Teto por impacto |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for(const g of data.guardians){const p=g.profiles[0];output.push(`| ${g.name} | ${g.level} | ${g.profiles.map(v=>format(v.maxHP)).join(' | ')} | ${format(p.attack)}/${format(p.magicAttack)} | ${format(p.defense)}/${format(p.magicDefense)} | ${format(p.accuracy)} | ${format(p.speed)} | ${format(p.attackSec)} | ${format(p.reach)} | ${format(p.damageLimit)} |`);}
  output.push('','Os perfis partem das masmorras finais de nível equivalente, com interpolação quando necessário. O multiplicador de ataque da masmorra é calculado uma vez; o motor de Crônicas recebe esse ataque efetivo. Os orçamentos calibrados, HP e tetos são fixos por guardião e iguais nas Parties de 1–4 participantes. Nenhum ataque consulta nível, HP ou tamanho da Party. A referência completa está no JSON.','',
    '### Pressão por tempo de combate','',
    '| Guardião | Pressão ativa a partir(s) | Aviso antecipado(s) | Multiplicador após aviso |',
    '|---|---:|---:|---:|');
  for(const g of data.guardians){const p=g.profiles[0],enabled=p.pressureMultiplier>1;output.push(`| ${g.name} | ${enabled?format(p.pressureAfterMs/1000):'desativada'} | ${enabled?format(p.pressureWarningMs/1000):'—'} | ${enabled?format(p.pressureMultiplier):'1'} |`);}
  output.push('','Quando habilitada, a pressão usa somente o cronômetro do combate ativo e é sinalizada antes de intensificar impactos. Desconexões com a sala pausada não avançam esse relógio. A fase não depende dos atributos ou do nível do jogador.');
  output.push('','## Habilidades e dano efetivo','', '| Guardião | Habilidade | Mira | Recarga(s) | Preparação(s) | Conjurações | Perda HP total | Perda HP/conjuração |','|---|---|---|---:|---:|---:|---:|---:|');
  for(const g of data.guardians)for(const skill of [g.basicAttack,...g.skills]){
    const trials=data.runs.filter(row=>row.guardianId===g.id),casts=sum(trials.map(row=>row.guardianCasts[skill.id]||0)),damage=sum(trials.map(row=>row.guardianDamageBySkill[skill.id]||0));
    output.push(`| ${g.name} | ${skill.name} | ${skill.tracking?'acompanhada':'fixa ao anunciar'} | ${format(skill.cooldownMs/1000)} | ${format(skill.windupMs/1000)} | ${casts} | ${format(damage)} | ${format(casts?damage/casts:0)} |`);
  }
  output.push('','A mira acompanhada, quando habilitada no rifle básico de Benn, atualiza a linha visível durante a preparação e exige alvo travado, alcance e linha de visão no impacto. Os especiais conservam as áreas anunciadas. Essa pressão pode ser interrompida por distância/cobertura; não é dano sem sinalização.');
  for(const profile of profiles){
    output.push('',`## Solos — ${profile}`,'','Cada célula informa vitórias/tentativas. O tempo de vitória +40 usa somente vitórias; DPS e consumo de poções são médias de todas as tentativas +40, incluindo derrotas.','', '| Guardião | Classe | Piloto | Mesmo nível | +10 | +20 | +40 | Tempo vitória+40(s) | DPS+40 | Poções HP/MP+40 |','|---|---|---|---:|---:|---:|---:|---:|---:|---:|');
    for(const g of data.guardians)for(const classId of F.classIds)for(const pilot of data.options.pilots){
      const find=offset=>rows.find(row=>row.guardianId===g.id&&row.kind==='solo'&&row.profile===profile&&row.pilot===pilot&&!row.members[0].fruitId&&row.members[0].classId===classId&&row.members[0].level===g.level+offset),cases=[0,10,20,40].map(find);if(cases.every(row=>!row))continue;
      const last=cases[3];output.push(`| ${g.name} | ${classId} | ${pilot} | ${cases.map(row=>row?row.wins+'/'+row.runs:'—').join(' | ')} | ${format(last?.meanVictorySeconds??null)} | ${format(last?.meanDps??null)} | ${format(last?.meanHealthPotions??null)}/${format(last?.meanManaPotions??null)} |`);
    }
  }
  const variants=rows.filter(row=>row.kind==='solo'&&row.members[0].fruitId);
  if(variants.length){
    output.push('','## Variante ofensiva — Lutador/Gura','',
      'Comparação com os mesmos níveis, atributos distribuídos, arma, refino, pérolas e política de talentos. A troca legal da fruta de Bari para Gura continua sujeita às fórmulas reais de atributos. Os resultados da build defensiva Bari permanecem na tabela principal. Todos os quatro níveis são testados para impedir que a conclusão dependa apenas do caso favorável +40.','',
      '| Guardião | Classe/nível | Piloto | Vitórias | Tempo vitória(s) | DPS | Dano recebido | HP recuperado | Poções HP/MP |',
      '|---|---|---|---:|---:|---:|---:|---:|---:|');
    for(const row of variants)output.push(`| ${R.getGuardian(row.guardianId).name} | ${row.members[0].classId} Nv.${row.members[0].level} | ${row.pilot} | ${row.wins}/${row.runs} | ${format(row.meanVictorySeconds)} | ${format(row.meanDps)} | ${format(row.meanDamageReceived)} | ${format(row.meanHealthRecovered)} | ${format(row.meanHealthPotions)}/${format(row.meanManaPotions)} |`);
  }
  const extraPilots=rows.filter(row=>row.kind==='solo'&&!data.options.pilots.includes(row.pilot)&&!row.members[0].fruitId);
  if(extraPilots.length){
    output.push('','## Sensibilidade separada — desvio ativo','',
      'O piloto se move após 250 ms de uma sinalização visível, paga o tempo de deslocamento e só percorre caminhos válidos. Resultados desta seção não são somados ao modo automático. Vitórias próximas do nível do guardião são contraexemplos reais à hipótese de impossibilidade universal, embora a regra de entrada do produto limite o acesso solo.','',
      '| Guardião | Classe | Mesmo nível | +10 | +20 | +40 | Tempo vitória+40(s) |','|---|---|---:|---:|---:|---:|---:|');
    for(const g of data.guardians)for(const classId of F.classIds){
      const cases=[0,10,20,40].map(offset=>extraPilots.find(row=>row.guardianId===g.id&&row.members[0].classId===classId&&row.members[0].level===g.level+offset));
      if(cases.every(row=>!row))continue;
      output.push(`| ${g.name} | ${classId} | ${cases.map(row=>row?row.wins+'/'+row.runs:'—').join(' | ')} | ${format(cases[3]?.meanVictorySeconds??null)} |`);
    }
  }
  if(data.capProgression?.length){
    output.push('','## Limite de progressão em Marineford','',
      `O nível de equipamento obtível para estas fixtures para em ${F.maximumDropLevel}. Contra Marco180, +40 níveis não fornecem quarenta níveis adicionais de equipamento. A tabela usa atributos derivados antes dos gatilhos temporários de combate; o ganho vem da progressão de atributos e demais regras realmente disponíveis. Por isso uma separação grande e universal entre solo180/190 e solo220 não pode ser presumida.`,``,
      '| Classe | HP180 | HP220 | Variação HP | Ataque180 | Ataque220 | Variação ataque |','|---|---:|---:|---:|---:|---:|---:|');
    for(const row of data.capProgression)output.push(`| ${row.classId} | ${format(row.hp180)} | ${format(row.hp220)} | ${format((row.hp220/row.hp180-1)*100)}% | ${format(row.attack180)} | ${format(row.attack220)} | ${format((row.attack220/row.attack180-1)*100)}% |`);
  }
  output.push('','## Parties — todas as configurações medidas','', '| Guardião | Perfil/piloto | Tipo | Classes e níveis | Vitórias | Tempo vitória(s) | DPS | Poções HP/MP | Cura aliada |','|---|---|---|---|---:|---:|---:|---:|---:|');
  for(const row of rows.filter(row=>row.kind!=='solo'))output.push(`| ${R.getGuardian(row.guardianId).name} | ${row.profile}/${row.pilot} | ${row.kind} | ${row.members.map(member=>member.classId+' Nv.'+member.level).join(', ')} | ${row.wins}/${row.runs} | ${format(row.meanVictorySeconds)} | ${format(row.meanDps)} | ${format(row.meanHealthPotions)}/${format(row.meanManaPotions)} | ${format(row.meanHealing)} |`);
  output.push('','## Arquivos e reprodução','', '- `balance-results/chronicles-summary.csv`: uma linha por configuração; inclui vitórias, derrotas, timeout, duração, DPS, poções e HP restante.', '- `balance-results/chronicles-runs.json.gz`: todas as tentativas, atores, dano por origem e contagens de habilidades; JSON completo em gzip determinístico.', '- `balance-results/chronicles-fixtures.json.gz`: uma fixture por combinação perfil/classe/nível, identificada pela chave `perfil:classe:nível` (com sufixo da fruta nas variantes); contém atributos derivados, talentos, equipamentos, custos e progressão. O mesmo registro é reutilizado por todos os cenários e sementes correspondentes.', '', '```sh',`node tools/chronicles-benchmark.cjs --runs ${data.options.runs} --seconds ${data.options.seconds} --profiles ${data.options.profiles.join(',')} --pilots ${data.options.pilots.join(',')}${data.options.sensitivity!=='none'?' --sensitivity '+data.options.sensitivity:''}`,'```','', 'Para comparar o desvio explícito em toda a matriz, repita com `--pilots auto,dodge`; `--sensitivity benn` acrescenta somente o recorte solo forte do Benn com desvio, separado do modo automático. Para uma calibração rápida use `--runs 1 --profiles strong --guardians benn-beckman --kinds solo --seconds 180`. A ferramenta substitui somente seus relatórios, nunca módulos de combate. Os arquivos `.json.gz` abrem em qualquer descompactador gzip; a compressão preserva todos os valores medidos e não inclui tempo de máquina.','');
  return output.join('\n');
}

function main(argv=process.argv.slice(2)){
  const options={runs:3,seconds:600,dt:.1,profiles:['equipped','strong'],pilots:['auto'],sensitivity:'none',guardians:R.guardians.map(g=>g.id),kinds:['solo','party','support','mixed'],out:'docs/chefes-regionais/balance-results',report:'docs/chefes-regionais/CHRONICLES-BALANCE.md'};
  for(let i=0;i<argv.length;i++){
    const key=argv[i].replace(/^--/,'');if(!Object.hasOwn(options,key))throw Error('Unknown argument '+argv[i]);
    const value=argv[++i];if(value===undefined)throw Error('Missing value for '+key);
    options[key]=['runs','seconds','dt'].includes(key)?Number(value):Array.isArray(options[key])?value.split(','):value;
  }
  if(!Number.isInteger(options.runs)||options.runs<1||options.runs>100)throw Error('Runs must be an integer between1 and100');
  if(!['none','benn'].includes(options.sensitivity))throw Error('Sensitivity must be none or benn');
  const cases=configurations(options).filter(row=>options.guardians.includes(row.guardianId)&&options.kinds.includes(row.kind));
  if(options.sensitivity==='benn'&&options.guardians.includes('benn-beckman')&&options.profiles.includes('strong')&&options.kinds.includes('solo')&&!options.pilots.includes('dodge'))
    cases.push(...configurations({profiles:['strong'],pilots:['dodge']}).filter(row=>row.guardianId==='benn-beckman'&&row.kind==='solo'));
  if(!cases.length)throw Error('No configurations selected');
  const hashes=Object.fromEntries(['chronicles-rules.cjs','chronicles-rules.js','chronicles-battle.cjs','chronicles-world.js','world-battle.cjs','character-system.js','attribute-rules.js','forge-system.js','talent-system.js','talent-runtime.cjs','talent-combat.js','ultimate-system.js','haki-system.js','haki-progression.js','fruit-runtime.cjs','akuma-passives.js','tools/chronicles/fixtures.cjs','tools/chronicles-benchmark.cjs'].map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')]));
  const provenance={engineRulesHash:E.rulesHash,worldRulesHash:W.rulesHash,files:hashes};
  const runs=[],fixtures=new Map();
  const started=performance.now();let completed=0;
  for(const config of cases){
    for(const member of config.members){const key=[config.profile,member.classId,member.level,...(member.fruitId?[member.fruitId]:[])].join(':');if(!fixtures.has(key))fixtures.set(key,F.fighter(member.classId,key,{level:member.level,profile:config.profile,fruitId:member.fruitId}));}
    for(let seed=1;seed<=options.runs;seed++)runs.push(run(config,{seed,seconds:options.seconds,dt:options.dt}));
    if(++completed%25===0)console.error(`Chronicles benchmark: ${completed}/${cases.length} configurations (${rounded((performance.now()-started)/1000)}s)`);
  }
  const summary=summarize(runs),guardians=R.guardians.filter(g=>options.guardians.includes(g.id)).map(g=>({...g,profiles:[1,2,3,4].map(size=>R.combatProfile(g.id,size))}));
  const capProgression=options.guardians.includes('marco')?F.classIds.map(classId=>{
    const low=F.fighter(classId,classId,{level:180,profile:'strong'}).stats,high=F.fighter(classId,classId,{level:220,profile:'strong'}).stats;
    return {classId,hp180:low.maxHP,hp220:high.maxHP,attack180:low.attack,attack220:high.attack};
  }):[];
  const data={options,provenance,guardians,capProgression,summary,runs,wallSeconds:(performance.now()-started)/1000};
  const directory=path.resolve(root,options.out);fs.mkdirSync(directory,{recursive:true});
  fs.writeFileSync(path.join(directory,'chronicles-runs.json.gz'),evidenceBytes(data));
  fs.writeFileSync(path.join(directory,'chronicles-summary.csv'),csv(summary));
  fs.writeFileSync(path.join(directory,'chronicles-fixtures.json.gz'),evidenceBytes({provenance,fixtures:Object.fromEntries(fixtures)}));
  // Replace only these two obsolete generated artifacts, never unrelated files.
  for(const filename of ['chronicles-runs.json','chronicles-fixtures.json'])fs.rmSync(path.join(directory,filename),{force:true});
  if(options.report!=='none'){const destination=path.resolve(root,options.report);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,report(data));}
  const near=summary.filter(row=>row.kind==='solo'&&row.profile==='strong'&&row.members[0].level-R.getGuardian(row.guardianId).level<20);
  console.log(JSON.stringify({trials:runs.length,configurations:summary.length,wallSeconds:rounded(data.wallSeconds),nearLevelSoloVictories:sum(near.map(row=>row.wins)),nearLevelSoloTrials:sum(near.map(row=>row.runs)),autoNearVictories:sum(near.filter(row=>row.pilot==='auto').map(row=>row.wins)),dodgeNearVictories:sum(near.filter(row=>row.pilot==='dodge').map(row=>row.wins)),out:directory}));
  return data;
}
if(require.main===module)main();
module.exports={configurations,run,summarize,report,evidenceBytes,main};
