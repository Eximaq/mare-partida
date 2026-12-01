'use strict';
/* Persistent unlock/resource, ephemeral combat state. No offline regeneration or auto re-arm at zero. */
((root)=>{
  const P=root.MareHakiProgression||(typeof require==='function'?require('./haki-progression.js'):null);
  const ids=['armament','observation','conqueror'];
  const rules=Object.freeze({level:50,maxWillpower:100,drain:5,regen:5,kingCost:50,kingCooldown:8,stun:P.limits.stun,bossDuration:P.limits.bossDuration,radius:P.limits.radius,bookChance:.025,minBossLevel:30});
  const catalog=[
    {id:'armament',name:'Haki do Armamento',subtitle:'Busoshoku',description:'+15 pontos percentuais de penetração física e +10% de defesa.',cost:'5 Vontade/s'},
    {id:'observation',name:'Haki da Observação',subtitle:'Kenbunshoku',description:'+15 pontos percentuais de esquiva e precisão.',cost:'5 Vontade/s'},
    {id:'conqueror',name:'Domínio do Conquistador',subtitle:'Haoshoku',description:'Atordoa monstros comuns por 3s. Chefes perdem 15% de ataque e defesa por 8s. Alcance: 360.',cost:'50 Vontade por uso'}
  ];
  const book={id:'will-book',name:'Livro da Vontade',kind:'haki-book',slot:'consumable',rarity:'epic',attack:0,defense:0,hp:0,symbol:'▤'};
  const clamp=n=>Math.min(100,Math.max(0,Number.isFinite(n)?n:100));
  function migrate(g){
    const h=g.haki||{},unlocked=g.has_haki_unlocked===true||h.unlocked===true;
    return {...g,has_haki_unlocked:unlocked,haki:{version:2,unlocked,mastery:P.normalize(h,unlocked),current:clamp(h.current),kingReadyAt:Number.isFinite(h.kingReadyAt)&&h.kingReadyAt>0?h.kingReadyAt:0,auto:['armament','observation'].includes(h.auto)?h.auto:null,equipped:['armament','observation'].includes(h.equipped)?h.equipped:'armament'}};
  }
  const start=()=>({active:null,inCombat:false,remaining:0,exhausted:false,kingFX:0,eyeFX:0});
  function touch(g,rt){
    if(!g.has_haki_unlocked)return;
    const first=!rt.inCombat;rt.inCombat=true;rt.remaining=6;
    if(first&&!rt.active&&g.haki.auto&&P.learned(g,g.haki.auto)&&g.haki.current>0&&!rt.exhausted)rt.active=g.haki.auto;
  }
  function stop(rt){rt.active=null;rt.inCombat=false;rt.remaining=0;rt.exhausted=false;rt.kingFX=0;rt.eyeFX=0;}
  function tick(g,rt,dt,{alive=true,inHunt=true}={}){
    dt=Math.max(0,Number.isFinite(dt)?dt:0);
    rt.kingFX=Math.max(0,rt.kingFX-dt);rt.eyeFX=Math.max(0,rt.eyeFX-dt);
    if(!g.has_haki_unlocked)return;
    if(!alive||!inHunt){stop(rt);if(alive)g.haki.current=clamp(g.haki.current+dt*rules.regen);return;}
    if(rt.active&&!P.learned(g,rt.active))rt.active=null;
    const wasCombat=rt.inCombat,combatTime=wasCombat?Math.min(dt,rt.remaining):0;rt.remaining=Math.max(0,rt.remaining-dt);
    const activeWindow=rt.active?(wasCombat?combatTime:dt):0,activeTime=Math.min(activeWindow,g.haki.current/rules.drain);
    if(rt.active){g.haki.current=clamp(g.haki.current-activeTime*rules.drain);if(g.haki.current<=1e-8){g.haki.current=0;rt.active=null;rt.exhausted=wasCombat;}}
    if(rt.inCombat&&rt.remaining<=0){rt.active=null;rt.inCombat=false;rt.exhausted=false;}
    const rest=wasCombat?dt-combatTime:rt.active?0:dt-activeTime;
    if(!rt.inCombat&&!rt.active){g.haki.current=clamp(g.haki.current+rest*rules.regen);rt.exhausted=false;}
  }
  function toggle(g,rt,id,{alive=true,inHunt=true}={}){
    if(!g.has_haki_unlocked||!alive||!inHunt||!['armament','observation'].includes(id))return {ok:false,message:'Ative este Haki durante uma expedição, com o personagem vivo.'};
    if(!P.learned(g,id))return {ok:false,message:'Conclua o ramo para desbloquear sua habilidade ativa.'};
    if(rt.active===id){rt.active=null;return {ok:true};}
    if(g.haki.current<=0)return {ok:false,message:'Vontade esgotada. Descanse fora de combate.'};
    g.haki.equipped=id;rt.active=id;return {ok:true};
  }
  function configure(g,id,enabled){
    if(!g.has_haki_unlocked||!P.learned(g,id)||!['armament','observation'].includes(id))return null;
    const next=migrate(g);next.haki.auto=enabled?id:(next.haki.auto===id?null:next.haki.auto);if(enabled)next.haki.equipped=id;return next;
  }
  function stats(s,g,rt){
    if(!g.has_haki_unlocked)return s;
    const p=P.passives(g),active=rt?.active&&P.learned(g,rt.active)&&g.haki.current>0?P.effects(g,rt.active):{};
    const physical=(s.physical||0)*(1+(p.physicalBonus||0)),elemental=(s.elemental||0)*(1+(p.elementalBonus||0));
    const attack=(s.attack||0)*(1+(s.attack===s.elemental&&s.attack!==s.physical?p.elementalBonus||0:p.physicalBonus||0));
    const defense=(s.defense||0)*(1+(p.defenseBonus||0))*(1+(active.defense||0));
    const penetration=Math.min(.95,(s.penetration||0)+(1-(s.penetration||0))*(p.penetrationBonus||0)+(active.penetration||0));
    const accuracy=Math.min(1,(s.accuracy||0)+(1-(s.accuracy||0))*(p.accuracyBonus||0)+(active.accuracy||0));
    const evasion=Math.min(.75,(s.evasion||0)+(1-(s.evasion||0))*(p.evasionBonus||0)+(active.evasion||0));
    const powerGain=(attack-(s.attack||0))*8+(defense-(s.defense||0))*5+
      (penetration-(s.penetration||0))*250+(accuracy-(s.accuracy||0))*450+(evasion-(s.evasion||0))*220;
    return {...s,physical,elemental,attack,defense,penetration,accuracy,evasion,
      ...(s.magicDefense===undefined?{}:{magicDefense:s.magicDefense*(1+(p.defenseBonus||0))}),
      power:(s.power||0)+Math.ceil(Math.max(0,powerGain-1e-9))};
  }
  function unlock(g,itemId,defs){
    const next=migrate(g),item=next.inventory?.find(i=>i.id===itemId);
    if(next.has_haki_unlocked)return {ok:false,message:'Seu Haki já foi despertado. O livro foi preservado.'};
    if(g.level<rules.level)return {ok:false,message:'Alcance o nível 50 antes de consumir o Livro da Vontade.'};
    if(!item||item.locked||defs[item.def]?.kind!=='haki-book')return {ok:false,message:'Tenha um Livro da Vontade desbloqueado na mochila.'};
    const batch=root.MareInventoryBatch||(typeof require==='function'?require('./inventory-batch.js'):null);
    const inventory=batch.consume(next.inventory,itemId);
    if(!inventory)return {ok:false,message:'Quantidade de livros inválida.'};
    next.inventory=inventory;next.has_haki_unlocked=true;next.haki.unlocked=true;next.haki.current=100;
    return {ok:true,state:next};
  }
  function eligibleBoss(m){return !!m&&(m.boss===true||m.type==='boss')&&['world','daily'].includes(m.source)&&Number.isFinite(m.level)&&m.level>=rules.minBossLevel;}
  function drop(m,random=Math.random,multiplier=1){return eligibleBoss(m)&&random()<rules.bookChance*multiplier;}
  const cooldown=(g,now=Date.now())=>Math.max(0,Math.min(rules.kingCooldown,((g.haki?.kingReadyAt||0)-now)/1000));
  function cast(g,rt,hero,enemies,{alive=true,inHunt=true,clear=()=>true,now=Date.now()}={}){
    if(!g.has_haki_unlocked||!alive||!inHunt)return {ok:false,message:'Use o Haki do Rei durante uma expedição, com o personagem vivo.'};
    if(!P.learned(g,'conqueror'))return {ok:false,message:'Conclua os dois ramos iniciais e o Domínio do Conquistador.'};
    if(cooldown(g,now)>0)return {ok:false,message:'Haki do Rei recarregando: '+Math.ceil(cooldown(g,now))+'s.'};
    if(g.haki.current<rules.kingCost)return {ok:false,message:'O Haki do Rei exige 50 de Vontade.'};
    g.haki.kingReadyAt=now+rules.kingCooldown*1000;
    g.haki.current-=rules.kingCost;if(g.haki.current===0){rt.active=null;rt.exhausted=true;}
    rt.kingFX=.8;touch(g,rt);
    const effect=P.effects(g,'conqueror');
    const targets=enemies.filter(m=>m.alive&&Math.hypot(m.x-hero.x,m.y-hero.y)<=effect.radius&&clear(hero,m));
    for(const m of targets){if(m.type==='boss'||m.boss)m.hakiDebuff=effect.bossDuration;else m.talentControl={type:'stun',remaining:Math.max(effect.stun,m.talentControl?.remaining||0)};}
    return {ok:true,targets:targets.length};
  }
  const eligibleOffensive=(g,rt)=>P.learned(g,'armament')&&rt?.active==='armament'&&g.haki.current>0;
  const api={progression:P,eligibleOffensive,available:true,rules,catalog,book,migrate,start,touch,stop,tick,toggle,configure,stats,unlock,eligibleBoss,drop,cast,cooldown,ids};root.MareHaki=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
