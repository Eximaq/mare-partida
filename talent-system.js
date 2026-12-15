'use strict';
/* Data-driven passive trees. Future points come only from claimed achievements; legacy balances are frozen. */
((root)=>{
  const U=root.MareUltimates||(typeof require==='function'?require('./ultimate-system.js'):null),A=root.MareAchievements||(typeof require==='function'?require('./achievement-system.js'):null);
  const VERSION=3,MAX_RANK=10,KEYSTONE_COST=1,KEYSTONE_GATE=10,ULTIMATE_COST=3,ULTIMATE_GATE=50;
  const clone=x=>JSON.parse(JSON.stringify(x)),integer=n=>Number.isSafeInteger(n)&&n>=0?n:0;
  const earned=level=>integer(level),empty=()=>({nodes:{},keystone:null,ultimate:null});
  // A frozen migration allowance preserves old balances without granting future level PT.
  const totalEarned=g=>integer(g.talentLegacyBudget??(g.talentVersion===VERSION?0:g.level))+(A?.bonus(g)||0);
  const statNames={physical:'Dano físico',elemental:'Dano mágico',penetration:'Penetração física',magicPen:'Penetração mágica',maxHP:'Vida máxima',hpPct:'Vida máxima',defense:'Defesa',defPct:'Defesa',mitigation:'Redução de dano',lifesteal:'Roubo de vida',crit:'Chance crítica',critDamage:'Dano crítico',speed:'Velocidade de ataque',evasion:'Esquiva',moveSpeed:'Movimento',accuracy:'Precisão',range:'Alcance',energyRegen:'Regeneração de energia',healthRegen:'Regeneração de vida',maxEnergy:'Energia máxima',energyPct:'Energia máxima',energyEfficiency:'Eficiência de energia',aoe:'Dano em área',rareChance:'Chance de raros',healing:'Potência de cura',healingPct:'Potência de cura',shieldBonus:'Eficiência de proteção'};
  const percent=new Set(['penetration','magicPen','hpPct','defPct','mitigation','lifesteal','crit','critDamage','speed','evasion','accuracy','energyPct','energyEfficiency','aoe','rareChance','healingPct','shieldBonus']);
  const effects={
    concussion:{name:'Impacto Concussivo',description:'Ataques básicos têm 15% de chance de atordoar o alvo por 1 segundo.'},
    fury:{name:'Fúria da Batalha',description:'Abaixo de 30% de vida: 25% de redução adicional de dano e 12% de roubo de vida.'},
    growing:{name:'Golpes Crescentes',description:'Cada ataque básico consecutivo no mesmo alvo ganha 4% de dano, até 8 acúmulos. Trocar de alvo reinicia.'},
    wear:{name:'Fio Desgastante',description:'Ataques básicos reduzem a defesa física do alvo em 4% por 5 segundos, até 5 acúmulos.'},
    bloodlust:{name:'Ímpeto Sanguinário',description:'Abater um inimigo concede 20% de velocidade de ataque e 15% de movimento por 6 segundos.'},
    parry:{name:'Aparar Perfeito',description:'12% de chance de anular um ataque físico e contra-atacar com 100% do dano físico base, respeitando alcance e obstáculos.'},
    longshot:{name:'Tiro de Longo Alcance',description:'Dano aumenta com a distância: até 30% de bônus a 180 pixels ou mais.'},
    pierce:{name:'Munição Perfurante',description:'Projéteis têm 30% de chance de atingir até 2 inimigos atrás do alvo, com 50% do dano e respeitando obstáculos.'},
    focus:{name:'Foco Extremo',description:'Com 100% de vida no impacto, o primeiro acerto em cada inimigo é sempre crítico. Erros e projéteis bloqueados não consomem o efeito.'},
    poison:{name:'Lâminas Envenenadas',description:'Acertos aplicam veneno: 20% do dano físico base por segundo durante 4 segundos. Reaplicar renova; não acumula.'},
    lightHands:{name:'Mãos Leves',description:'Chance relativa de equipamentos raros ou melhores +20%. Críticos têm 15% de chance de roubar 2 Berry, até 6 por inimigo. Não cria Gemas ou Pérolas.'},
    backstab:{name:'Golpe Furtivo',description:'O primeiro acerto pelas costas em cada inimigo causa 150% do dano físico base como dano verdadeiro.'},
    energyShield:{name:'Escudo de Energia',description:'Um golpe letal deixa 1 de vida e ativa escudo de 30% da vida máxima por 5 segundos. Recarga: 90 segundos, preservada ao recarregar.'},
    unstable:{name:'Núcleo Instável',description:'Golpes recebidos têm 20% de chance de causar explosão térmica: 60% do ataque em um raio de 120 pixels.'},
    adaptive:{name:'Armadura Adaptativa',description:'Cada golpe físico recebido aumenta a defesa em 3%, até 15 acúmulos. Reinicia ao fim do combate.'},
    echo:{name:'Eco Arcano',description:'Acertos mágicos têm 20% de chance de repetir automaticamente 50% do dano após 0,18 segundo. O eco não gera outro eco.'},
    freeze:{name:'Congelamento Estático',description:'Dano mágico aplica lentidão de 25% por 3 segundos. Reaplicar renova a duração.'},
    siphon:{name:'Sifão de Mana',description:'Abater um inimigo restaura 10% da energia máxima.'},
    chain:{name:'Cura em Corrente',description:'30% da cura efetiva de alvo único é distribuída entre outros aliados reais a até 180 pixels. Requer aliados; não duplica cura no próprio alvo.'},
    rejuvenation:{name:'Aura de Revigoramento',description:'O suporte e aliados reais na mesma tela recebem 20% de regeneração de vida e energia. Auras iguais não se acumulam.'},
    intervention:{name:'Intervenção Divina',description:'Atordoamento e congelamento no suporte ou em aliados próximos duram metade do tempo. Reduções iguais não se acumulam.'}
  };
  const utility=[['accuracy',.002],['speed',.008],['energyRegen',.05],['healthRegen',.06],['moveSpeed',1]];
  const themes={
    brawler:{name:'Lutador',branches:[['Força Bruta',[['physical',2],['penetration',.01],['physical',2],['crit',.003],['physical',3]]],['Vitalidade',[['maxHP',6],['defense',1],['hpPct',.005],['mitigation',.003],['lifesteal',.002]]],['Disciplina',utility]],keystones:['concussion','fury','growing']},
    sword:{name:'Espadachim',branches:[['Letalidade',[['crit',.004],['critDamage',.015],['penetration',.005],['physical',2],['crit',.003]]],['Agilidade',[['speed',.01],['evasion',.003],['moveSpeed',1],['accuracy',.002],['maxHP',5]]],['Guarda Naval',[['defense',1],['healthRegen',.06],['maxHP',6],['mitigation',.002],['physical',1]]]],keystones:['wear','bloodlust','parry']},
    gunner:{name:'Atirador',branches:[['Precisão Cirúrgica',[['critDamage',.015],['accuracy',.002],['physical',2],['penetration',.005],['crit',.003]]],['Posicionamento',[['moveSpeed',1],['evasion',.003],['maxHP',5],['range',2],['accuracy',.002]]],['Arsenal',[['physical',1],['speed',.008],['maxEnergy',2],['energyRegen',.05],['mitigation',.002]]]],keystones:['longshot','pierce','focus']},
    rogue:{name:'Gatuno',branches:[['Letalidade Rápida',[['physical',2],['penetration',.007],['crit',.003],['speed',.008],['critDamage',.01]]],['Oportunismo',[['evasion',.003],['crit',.002],['rareChance',.005],['moveSpeed',1],['maxHP',5]]],['Astúcia',utility]],keystones:['poison','lightHands','backstab']},
    cyborg:{name:'Ciborgue',branches:[['Blindagem Metálica',[['defense',1],['maxHP',8],['mitigation',.003],['hpPct',.005],['defPct',.01]]],['Sobrecarga de Armas',[['physical',2],['aoe',.01],['penetration',.005],['maxEnergy',2],['speed',.008]]],['Manutenção',[['healthRegen',.08],['energyRegen',.06],['maxHP',5],['accuracy',.002],['moveSpeed',1]]]],keystones:['energyShield','unstable','adaptive']},
    strategist:{name:'Estrategista Elemental',branches:[['Poder Elemental',[['elemental',2],['magicPen',.01],['crit',.003],['elemental',2],['critDamage',.01]]],['Fluxo de Mana',[['energyRegen',.06],['maxEnergy',3],['energyEfficiency',.003],['energyPct',.005],['energyRegen',.08]]],['Concentração',[['defense',1],['evasion',.002],['maxHP',5],['moveSpeed',1],['aoe',.01]]]],keystones:['echo','freeze','siphon']},
    healer:{name:'Suporte',branches:[['Devoção',[['healing',2],['shieldBonus',.01],['energyEfficiency',.003],['healingPct',.01],['maxEnergy',2]]],['Presença',[['maxHP',8],['healthRegen',.08],['mitigation',.003],['hpPct',.005],['energyRegen',.06]]],['Peregrinação',utility]],keystones:['chain','rejuvenation','intervention']}
  };
  const trees=Object.fromEntries(Object.entries(themes).map(([classId,t])=>[classId,{classId,name:t.name,branches:t.branches.map(([name,stats],b)=>({id:classId+'-branch-'+b,name,nodes:stats.map(([stat,value],tier)=>({id:classId+'-'+b+'-'+tier,branch:b,tier,stat,value,maxRank:MAX_RANK,requires:[],name:statNames[stat]+' '+['I','II','III','IV','V'][tier]}))})),ultimates:U.trees[classId],keystones:t.keystones.map(id=>({id,...effects[id]}))}]));
  // Secondary sockets use modifiers already supported by both combat engines.
  for(const tree of Object.values(trees)){
    const attack=['healer','strategist'].includes(tree.classId)?'elemental':'physical';
    const paths=[
      [['accuracy',.002],['speed',.005],[attack,1],['critDamage',.008],['aoe',.005]],
      [['maxEnergy',2],['energyRegen',.04],['evasion',.002],['energyEfficiency',.002],['moveSpeed',1]],
      [['maxHP',4],['hpPct',.003],['defense',1],['healthRegen',.05],['mitigation',.002]]
    ];
    tree.branches.forEach((branch,b)=>paths[b].forEach(([stat,value],tier)=>{
      branch.nodes.push({id:tree.classId+'-'+b+'-s'+tier,branch:b,tier,side:true,stat,value,
        maxRank:MAX_RANK,requires:[],name:['Maré','Brisa','Âncora'][b]+' · '+statNames[stat]});
    }));
  }
  // Optional Arsenal entry. Existing node IDs, investments and tier-V gates stay intact.
  trees.gunner.branches[2].nodes.push({id:'gunner-2-5',branch:2,tier:0,stat:'lifesteal',value:.005,maxRank:MAX_RANK,requires:[],name:'Roubo de Vida',optional:true});
  const getTree=id=>trees[id]||null;
  const nodes=classId=>getTree(classId)?.branches.flatMap(b=>b.nodes)||[];
  const commonSpent=build=>Object.values(build?.nodes||{}).reduce((sum,n)=>sum+integer(n),0);
  const spent=build=>commonSpent(build)+(build?.keystone?KEYSTONE_COST:0)+(build?.ultimate?ULTIMATE_COST:0);
  const branchCount=(classId,build)=>getTree(classId)?.branches.filter(b=>b.nodes.some(n=>integer(build?.nodes?.[n.id])>0)).length||0;
  const branchLayer=(branch,build,tier)=>branch.nodes.reduce((n,x)=>n+(x.tier===tier?integer(build.nodes[x.id]):0),0);
  function validate(classId,build,budget,prior=empty()){
    const tree=getTree(classId);if(!tree||!build||typeof build.nodes!=='object'||!build.nodes)return 'Árvore inválida.';
    const all=nodes(classId);
    if(Object.entries(build.nodes).some(([id,n])=>!all.some(node=>node.id===id)||!Number.isInteger(n)||n<0||n>MAX_RANK))return 'Investimento inválido.';
    // Keep the original save constraints for purchases made before branch gates.
    for(let tier=1;tier<5;tier++){
      if(layer(classId,build,tier)&&layer(classId,build,tier-1)<5)return 'Invista 5 PT na camada '+['I','II','III','IV'][tier-1]+'.';
    }
    const mid=tree.keystones.findIndex(k=>k.id===build.keystone);
    const end=tree.ultimates.findIndex(u=>u.id===build.ultimate);
    if(build.keystone&&mid<0)return 'Talento exclusivo inválido.';
    if(build.ultimate&&end<0)return 'Talento final inválido.';
    if(build.keystone&&commonSpent(build)<KEYSTONE_GATE)return 'Invista 10 PT nos ramos antes de escolher um talento exclusivo.';
    if(build.ultimate&&(!build.keystone||commonSpent(build)<ULTIMATE_GATE||layer(classId,build,4)<5))return 'O final requer 50 PT comuns, um intermediário e 5 pontos na camada V.';
    const newFinal=build.ultimate&&build.ultimate!==prior.ultimate;
    if(newFinal&&mid!==end)return 'Requer '+tree.keystones[end].name+' de '+tree.branches[end].name+'.';
    for(const [index,branch] of tree.branches.entries()){
      // Recheck the full path, including gaps in previously saved builds.
      let depth=newFinal&&index===end?5:index===mid&&build.keystone!==prior.keystone?1:0;
      for(const node of branch.nodes){
        if(build.nodes[node.id]>integer(prior.nodes?.[node.id]))depth=Math.max(depth,node.tier);
      }
      for(let i=0;i<depth;i++){
        if(branchLayer(branch,build,i)<5)return 'Invista 5 PT na camada '+['I','II','III','IV','V'][i]+' de '+branch.name+'.';
      }
    }
    if(spent(build)>budget)return 'Pontos de Talento insuficientes.';return '';
  }
  function normalize(classId,build,budget){
    const result=empty(),tree=getTree(classId);let remaining=budget;
    for(const node of nodes(classId).sort((a,b)=>a.tier-b.tier)){
      if(node.tier&&layer(classId,result,node.tier-1)<5)continue;
      const rank=Math.min(MAX_RANK,integer(build?.nodes?.[node.id]),remaining);
      if(rank){result.nodes[node.id]=rank;remaining-=rank;}
    }
    if(remaining&&tree.keystones.some(k=>k.id===build?.keystone)&&spent(result)>=KEYSTONE_GATE)result.keystone=build.keystone;
    if(remaining>=ULTIMATE_COST+Number(!!result.keystone)&&tree.ultimates.some(u=>u.id===build?.ultimate)&&!validate(classId,{...result,ultimate:build.ultimate},budget,build))result.ultimate=build.ultimate;
    return result;
  }
  function migrate(original){
    const save=A.migrate(clone(original)),old=[1,2,VERSION].includes(save.talentVersion)?save.talentBuilds||{}:{};
    if(save.talentVersion!==VERSION){
      const claims=A?.bonus(save)||0,invested=Math.max(0,...Object.entries(old).filter(([id,b])=>!validate(id,b,Infinity,b)).map(([,b])=>spent(b)));
      save.talentLegacyBudget=Math.max(integer(save.talentLegacyBudget??save.level),invested-claims);
    }
    save.talentLegacyBudget=integer(save.talentLegacyBudget);const budget=totalEarned(save);
    save.talentVersion=VERSION;save.talentSeq=integer(save.talentSeq);
    save.talentBuilds=Object.fromEntries(Object.keys(trees).map(id=>[id,normalize(id,old[id],budget)]));
    save.talentPvpBuilds=Object.fromEntries(Object.keys(trees).map(id=>[id,normalize(id,save.talentPvpBuilds?.[id],budget)]));
    save.talentPayments=Object.fromEntries(Object.keys(trees).map(id=>[id,refundable(save,id)]));
    save.talentCooldowns=Object.fromEntries(['energyShieldUntil','immortalUntil','guardianUntil','empUntil'].map(id=>[id,Number.isFinite(Number(save.talentCooldowns?.[id]))?Math.max(0,Number(save.talentCooldowns?.[id])):0]));return save;
  }
  const buildFor=(g,classId=g.classId,mode='pve')=>(mode==='pvp'?g.talentPvpBuilds:g.talentBuilds)?.[classId]||empty();
  const available=(g,mode='pve')=>Math.max(0,totalEarned(g)-spent(buildFor(g,g.classId,mode)));
  const refundable=(g,id=g.classId)=>integer(g.talentPayments?.[id]);
  const layer=(id,build,tier)=>nodes(id).reduce((n,x)=>n+(x.tier===tier?integer(build.nodes[x.id]):0),0);
  const prices=[500,2200,9000,32000,100000];
  // Count ranks across all branches, never across tiers. Match the most expensive
  // new ranks first so batch prices are independent of JSON key / click order.
  function price(id,old,next,other){
    let total=0;
    prices.forEach((base,tier)=>{
      const charges=[];
      for(const n of nodes(id)){
        if(n.tier!==tier)continue;
        for(let r=integer(old.nodes[n.id]);r<integer(next.nodes[n.id]);r++)
          charges.push(Math.ceil(base*13**r/10**r));
      }
      const free=Math.max(0,layer(id,other,tier)-layer(id,old,tier));
      total+=charges.sort((a,b)=>b-a).slice(free).reduce((a,b)=>a+b,0);
    });
    if(next.keystone&&!old.keystone&&!other.keystone)total+=12000;
    if(next.ultimate&&!old.ultimate&&!other.ultimate)total+=450000;
    return total;
  }
  const quote=(g,next,mode='pve')=>price(g.classId,buildFor(g,g.classId,mode),next,buildFor(g,g.classId,mode==='pve'?'pvp':'pve'));
  function propose(g,build,id,budget,mode){
    const next=clone(build),tree=getTree(g.classId),node=nodes(g.classId).find(n=>n.id===id);
    if(node){if((next.nodes[id]||0)>=node.maxRank)return {ok:false,message:'Talento no nível máximo.'};next.nodes[id]=(next.nodes[id]||0)+1;}
    else if(tree.keystones.some(k=>k.id===id)){if(next.keystone&&next.keystone!==id)return {ok:false,message:'Escolha apenas um talento exclusivo. Redefina a árvore para trocar.'};if(next.keystone===id)return {ok:false,message:'Talento exclusivo já escolhido.'};next.keystone=id;}
    else if(tree.ultimates.some(u=>u.id===id)){if(next.ultimate)return {ok:false,message:'Escolha apenas um talento final. Redefina a árvore para trocar.'};next.ultimate=id;}
    else return {ok:false,message:'Talento desconhecido.'};
    const message=validate(g.classId,next,budget,buildFor(g,g.classId,mode));return message?{ok:false,message}:{ok:true,build:next};
  }
  const invest=(g,build,id,mode='pve')=>propose(g,build,id,totalEarned(g),mode);
  const eligibility=(g,build,id,mode='pve')=>propose(g,build,id,Infinity,mode);
  function commit(g,{classId,expectedSeq,build,mode='pve'}){
    if(!['pve','pvp'].includes(mode))return {ok:false,message:'Modo inválido.'};
    if(classId!==g.classId||expectedSeq!==integer(g.talentSeq))return {ok:false,message:'A árvore mudou. Reabra a prévia antes de confirmar.'};
    const message=validate(classId,build,totalEarned(g),buildFor(g,classId,mode));if(message)return {ok:false,message};
    const old=buildFor(g,classId,mode);if(nodes(classId).some(n=>(build.nodes[n.id]||0)<(old.nodes[n.id]||0))||(old.keystone&&old.keystone!==build.keystone)||(old.ultimate&&old.ultimate!==build.ultimate)||spent(build)<=spent(old))return {ok:false,message:'Não é possível remover pontos nesta confirmação.'};
    const cost=quote(g,build,mode);
    if(cost>integer(g.gold))return {ok:false,message:'Berries insuficientes.'};
    const state=migrate(g);
    state.gold=integer(g.gold)-cost;
    state.talentPayments[classId]+=cost;
    (mode==='pvp'?state.talentPvpBuilds:state.talentBuilds)[classId]=clone(build);
    state.talentSeq++;
    return {ok:true,state,cost};
  }
  function reset(g){
    const state=migrate(g);
    state.gold=integer(g.gold)+refundable(g);
    state.talentPayments[g.classId]=0;
    state.talentBuilds[g.classId]=empty();
    state.talentPvpBuilds[g.classId]=empty();
    state.talentSeq++;
    return state;
  }
  const bonuses=g=>{const result={};for(const n of nodes(g.classId)){const rank=integer(buildFor(g).nodes[n.id]);if(rank)result[n.stat]=(result[n.stat]||0)+rank*n.value;}return result;};
  const keystone=g=>buildFor(g).keystone;
  function applyStats(base,g,runtime=null){
    const b=bonuses(g),d={...base},key=keystone(g);
    d.physical+=b.physical||0;d.elemental+=b.elemental||0;d.maxHP=((d.maxHP+(b.maxHP||0))*(1+(b.hpPct||0)));d.maxEnergy=((d.maxEnergy+(b.maxEnergy||0))*(1+(b.energyPct||0)));
    d.defense=((d.defense+(b.defense||0))*(1+(b.defPct||0)+(key==='adaptive'?(runtime?.adaptive||0)*.03:0)));
    d.speed=Math.min(3,d.speed*(1+(b.speed||0)+(key==='bloodlust'&&runtime?.bloodlust>0?.20:0)));
    d.crit=Math.min(.65,d.crit+(b.crit||0));d.evasion=Math.min(.45,d.evasion+(b.evasion||0));d.accuracy=Math.min(1,d.accuracy+(b.accuracy||0));
    d.range+=b.range||0;d.moveSpeed=(d.moveSpeed+(b.moveSpeed||0))*(key==='bloodlust'&&runtime?.bloodlust>0?1.15:1);d.huntSpeed=(d.huntSpeed+(b.moveSpeed||0))*(key==='bloodlust'&&runtime?.bloodlust>0?1.15:1);
    d.healing=((d.healing+(b.healing||0)*(1+(d.spiritHealingBonus||0)))*(1+(b.healingPct||0)));d.protection=Math.min(.8,d.protection*(1+(b.shieldBonus||0)));d.mitigation=Math.min(.6,d.mitigation+(b.mitigation||0));
    d.energyRegen=(d.energyRegen+(b.energyRegen||0)*(1+(d.spiritRegenBonus||0)))*(key==='rejuvenation'?1.2:1);d.healthRegen=(d.healthRegen-(d.vitalityHealthRegen||0)+(b.healthRegen||0))*(key==='rejuvenation'?1.2:1);
    d.vitalityHealthRegen=0;
    d.critMultiplier=(base.critMultiplier||1.65)+(b.critDamage||0);d.penetration=Math.min(.6,b.penetration||0);d.magicPen=Math.min(.6,b.magicPen||0);d.lifesteal=Math.min(.3,b.lifesteal||0);d.energyEfficiency=Math.min(.4,b.energyEfficiency||0);d.aoeBonus=Math.min(.5,b.aoe||0);d.rareChance=Math.min(.5,(b.rareChance||0)+(key==='lightHands'?.2:0));
    Object.assign(d,U.stats(d,g,runtime?.ultimate));
    d.attack=['strategist','healer'].includes(g.classId)?d.elemental:d.physical;
    d.power=Math.round(d.attack*8+d.defense*5+d.maxHP*.22+d.maxEnergy*.1+d.crit*100+d.evasion*100+(g.classId==='healer'?d.healing*2:0));return d;
  }
  const describeNode=n=>'+'+(percent.has(n.stat)?Number((n.value*100).toFixed(2))+'%':n.value)+' '+statNames[n.stat]+' por ponto';
  const api={branchLayer,statLabel:stat=>statNames[stat],isPercent:stat=>percent.has(stat),layer,price,quote,refundable,VERSION,MAX_RANK,KEYSTONE_GATE,ULTIMATE_COST,ULTIMATE_GATE,totalEarned,commonSpent,trees,effects,getTree,nodes,empty,earned,spent,branchCount,validate,migrate,buildFor,available,invest,eligibility,commit,reset,bonuses,keystone,applyStats,describeNode};
  root.MareTalents=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
