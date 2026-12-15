'use strict';
/* Contextual item contributions. Every stage uses the normal character derivation. */
((root)=>{
  const forge=()=>root.MareForge||(typeof require==='function'?require('./forge-system.js'):null);
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const sources=[
    {id:'base',name:'Base',note:'Nível, raridade e condição atual do item, antes das fontes seguintes.'},
    {id:'potential',name:'Potencial',note:'Escala dos atributos base pelo potencial salvo. Os extras já sorteados entram na etapa Extras da reforja; nenhum atributo é sorteado nesta comparação.'},
    {id:'upgrade',name:'Aprimoramento (+)',note:'Efeito do nível de aprimoramento sobre a base e o potencial já aplicados.'},
    {id:'extras',name:'Extras da reforja',note:'Todos os extras atuais da instância, sejam originais ou reforjados. O histórico anterior à reforja não é reconstruído.'},
    {id:'pearls',name:'Pérolas',note:'Efeito das pérolas instaladas sobre os atributos do personagem nesta etapa.'},
    {id:'sets',name:'Conjuntos',note:'Mudança dos bônus de conjunto causada por esta peça. Os conjuntos que continuam ativos com o slot vazio já fazem parte das etapas anteriores.'},
  ];
  const metrics=[
    ['strength','Força','attribute'],['dexterity','Destreza','attribute'],['vitality','Vitalidade','attribute'],['intelligence','Inteligência','attribute'],['spirit','Espírito','attribute'],
    ['attack','Ataque'],['physical','Dano físico'],['elemental','Dano mágico'],['defense','Defesa'],['magicDefense','Defesa mágica'],
    ['maxHP','Vida máxima'],['maxEnergy','Energia máxima'],['speed','Ataques por segundo','speed'],['crit','Chance crítica','percent'],
    ['critMultiplier','Multiplicador crítico','multiplier'],['evasion','Esquiva','percent'],['accuracy','Precisão','percent'],
    ['healing','Potência de cura'],['healthRegen','Regeneração de vida','regen'],['energyRegen','Regeneração de energia','regen'],
    ['damageCooldownReduction','Redução de recarga','percent'],['protection','Proteção','percent'],
    ['penetration','Penetração física','percent'],['magicPen','Penetração mágica','percent'],['moveSpeed','Movimento'],
  ].map(([key,name,unit='number'])=>({key,name,unit}));
  const value=(stats,metric)=>metric.unit==='attribute'?stats?.attributes?.[metric.key]:stats?.[metric.key];
  const clean=n=>Math.abs(n)<1e-9?0:n;
  const valid=stats=>['power','attack','defense','maxHP','maxEnergy'].every(key=>Number.isFinite(stats?.[key]));
  function metricChanges(before,after){
    return metrics.flatMap(metric=>{
      const current=value(before,metric),selected=value(after,metric);
      return Number.isFinite(current)&&Number.isFinite(selected)?[{...metric,current,selected,delta:clean(selected-current)}]:[];
    });
  }
  // Only permanent inputs consumed by getDerived; health, cooldowns and play time
  // must not recalculate thirteen projections in the periodic HUD refresh.
  function cacheKey(state,item,context={}){
    return JSON.stringify([item,state.classId,state.factionId,state.level,state.attributes,state.equipment,
      state.hierarchyTier,state.talentBuilds,state.has_haki_unlocked,state.haki?.mastery,
      state.swords,state.akumaCompendium,state.zoanTransformed,context.crewVitality||0,context.territory||{}]);
  }
  function analyze({state,item,defs,derive}={}){
    const F=forge(),def=defs?.[item?.def];
    if(!state||typeof derive!=='function'||!F?.isGear(item,defs)||!F.meetsLevelRequirement(item,defs,state.level)||
      (def.slot==='weapon'&&def.type!==state.classId))return null;
    const slot=def.slot,reference=state.equipment?.[slot]||null;
    // Each projection is a distinct state: no live combat runtime or authoritative
    // current-loadout override may be used for only one side of a comparison.
    const baseState={...state,zoanAltitudeUntil:0,equipment:{...state.equipment,[slot]:null}};
    const baseline=derive(baseState),baselineBonuses=F.aggregate(baseState.equipment,defs,state.level).setBonuses||{};
    if(!valid(baseline))return null;
    function steps(original){
      if(!original)return sources.map(()=>baseline);
      const stripped={...original,potential:original.generation?.version===1?0:original.potential,plus:0,extras:[],sockets:[]};
      const variants=[stripped,{...stripped,potential:original.potential}];
      variants.push({...variants[1],plus:original.plus});
      variants.push({...variants[2],extras:original.extras});
      variants.push({...variants[3],sockets:original.sockets});
      variants.push(original);
      return variants.map((variant,index)=>derive({...baseState,equipment:{...baseState.equipment,[slot]:variant}},
        index===sources.length-1?{}:{equipmentSetBonuses:baselineBonuses}));
    }
    const current=steps(reference),selected=reference===item?current:steps(item);
    if(![...current,...selected].every(valid))return null;
    const stages=sources.map((source,index)=>{
      const previousCurrent=index?current[index-1]:baseline,previousSelected=index?selected[index-1]:baseline;
      const currentPower=current[index].power-previousCurrent.power,selectedPower=selected[index].power-previousSelected.power;
      const changes=metrics.flatMap(metric=>{
        const numbers=[value(current[index],metric),value(previousCurrent,metric),value(selected[index],metric),value(previousSelected,metric)];
        if(!numbers.every(Number.isFinite))return [];
        const a=clean(numbers[0]-numbers[1]),b=clean(numbers[2]-numbers[3]);
        return a||b?[{...metric,current:a,selected:b,delta:clean(b-a)}]:[];
      });
      return {...source,current:currentPower,selected:selectedPower,delta:selectedPower-currentPower,changes};
    });
    const before=current[current.length-1],after=selected[selected.length-1];
    return {slot,baseline,before,after,delta:after.power-before.power,stages,changes:metricChanges(before,after)};
  }
  const number=(n,digits=2)=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:digits});
  const signed=(n,digits=2)=>(n>0?'+':n<0?'−':'')+number(Math.abs(n),digits);
  const tone=n=>n>0?'gain':n<0?'loss':'equal';
  function metricValue(n,unit,delta=false){
    if(!Number.isFinite(n))return '—';
    const scaled=unit==='percent'?n*100:n,formatted=delta?signed(scaled,3):number(scaled,3);
    return formatted+(unit==='percent'?(delta?' p.p.':'%'):unit==='multiplier'?'×':unit==='speed'?' /s':unit==='regen'?' /s':'');
  }
  function table(rows,{incremental=false}={}){
    if(!rows.length)return '<p class="op-source-note">Esta etapa não altera os atributos do personagem.</p>';
    return '<div class="op-comparison-table-wrap"><table class="op-comparison-table"><caption>'+ (incremental?'Mudança dos atributos nesta etapa':'Personagem antes e depois da troca')+'</caption><thead><tr><th scope="col">Atributo</th><th scope="col">Atual</th><th scope="col">Selecionado</th><th scope="col">Troca</th></tr></thead><tbody>'+rows.map(row=>
      '<tr data-comparison-stat="'+row.key+'"><th scope="row">'+escape(row.name)+'</th><td>'+metricValue(row.current,row.unit,incremental)+'</td><td>'+metricValue(row.selected,row.unit,incremental)+'</td><td data-change="'+tone(row.delta)+'">'+metricValue(row.delta,row.unit,true)+'</td></tr>').join('')+'</tbody></table></div>';
  }
  function render(model){
    if(!model)return '';
    const totals={current:model.before.power-model.baseline.power,selected:model.after.power-model.baseline.power,delta:model.delta};
    const powerCells=row=>'<span aria-label="Atual: '+signed(row.current,0)+' de poder">'+signed(row.current,0)+'</span><span aria-label="Selecionado: '+signed(row.selected,0)+' de poder">'+signed(row.selected,0)+'</span><span data-change="'+tone(row.delta)+'" aria-label="Troca: '+signed(row.delta,0)+' de poder">'+signed(row.delta,0)+'</span>';
    const rows=model.stages.map((row,index)=>'<details class="op-comparison-source" data-comparison-source="'+row.id+'"><summary><span>'+(index+1)+'. '+escape(row.name)+'</span>'+powerCells(row)+'</summary><p class="op-source-note">'+escape(row.note)+'</p>'+table(row.changes,{incremental:true})+'</details>').join('');
    return '<details class="op-power-breakdown" data-comparison-details><summary>Poder e atributos por fonte</summary><div class="op-power-breakdown-content">'+
      '<p>Prévia permanente para este personagem, sem efeitos temporários. O slot vazio é a referência comum; os outros equipamentos permanecem.</p>'+
      '<p>As fontes entram na ordem abaixo. Cada valor mede o ganho daquela etapa, já com interações, arredondamentos e limites. Abra uma fonte para conferir os atributos.</p>'+
      '<div class="op-source-columns" aria-hidden="true"><span>Fonte de poder</span><span>Atual</span><span>Selecionado</span><span>Troca</span></div>'+rows+
      '<div class="op-source-total"><span>Contribuição no slot</span>'+powerCells(totals)+'</div>'+
      '<p class="op-power-equation">Poder do personagem: <b>'+number(model.before.power,0)+'</b> → <b>'+number(model.after.power,0)+'</b> <span data-change="'+tone(model.delta)+'">('+signed(model.delta,0)+')</span></p>'+
      '<h4>Efeito real da troca</h4><p>O poder resume vários atributos. Alguns efeitos podem melhorar mesmo quando esse número não muda.</p>'+table(model.changes)+
      '</div></details>';
  }
  const api={analyze,cacheKey,render};root.MareEquipmentComparison=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
