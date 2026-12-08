'use strict';
/* Shared equipment-set rules. Membership is a catalog identity, never saved on an instance. */
((root)=>{
  const slots=['head','coat','gloves','belt','legs','boots','cloak'];
  const labels={attackPercent:'de ataque',physicalDamagePercent:'de dano físico',elementalDamagePercent:'de dano elemental',
    defensePercent:'de defesa',maxHpPercent:'de Vida máxima',maxEnergyPercent:'de Energia máxima',
    attackSpeedPercent:'de velocidade de ataque',critDamagePercent:'no multiplicador de dano crítico',
    healingPercent:'de cura',energyRegenPercent:'de regeneração de Energia'};
  function freeze(value){
    if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}
    return value;
  }
  const bonus=(required,stats)=>({required,stats,label:Object.entries(stats).map(([key,value])=>'+'+(value*100).toLocaleString('pt-BR',{maximumFractionDigits:2})+'% '+labels[key]).join(' e ')});
  const set=(id,name,first,bonuses)=>({id,name,total:7,pieces:slots.map((slot,index)=>({catalogId:first+index,slot})),bonuses});
  const definitions=freeze([
    set('corsario-das-mares','Corsário das Marés',129,[bonus(2,{attackPercent:.02}),bonus(4,{attackSpeedPercent:.04}),bonus(7,{physicalDamagePercent:.06})]),
    set('peregrino-de-alabasta','Peregrino de Alabasta',136,[bonus(2,{maxHpPercent:.04}),bonus(4,{defensePercent:.05}),bonus(7,{maxHpPercent:.06,defensePercent:.04})]),
    set('navegador-arcano','Navegador Arcano',143,[bonus(2,{maxEnergyPercent:.04}),bonus(4,{elementalDamagePercent:.04}),bonus(7,{energyRegenPercent:.08,elementalDamagePercent:.03})]),
    set('almirante-carmesim','Almirante Carmesim',150,[bonus(2,{attackPercent:.03}),bonus(4,{defensePercent:.05}),bonus(7,{physicalDamagePercent:.08})]),
    set('arauto-das-tempestades','Arauto das Tempestades',157,[bonus(2,{elementalDamagePercent:.04}),bonus(4,{attackSpeedPercent:.04}),bonus(7,{elementalDamagePercent:.08,maxEnergyPercent:.05})]),
    set('mare-sagrada','Maré Sagrada',164,[bonus(2,{maxEnergyPercent:.05}),bonus(4,{healingPercent:.06}),bonus(7,{maxHpPercent:.08,energyRegenPercent:.05})]),
    set('soberano-da-grand-line','Soberano da Grand Line',171,[bonus(2,{attackPercent:.04}),bonus(4,{critDamagePercent:.08}),bonus(7,{physicalDamagePercent:.08,elementalDamagePercent:.08})]),
    set('horizonte-final','Horizonte Final',178,[bonus(2,{maxHpPercent:.05}),bonus(4,{attackPercent:.05}),bonus(7,{physicalDamagePercent:.10,elementalDamagePercent:.10})]),
  ]);
  const byId=Object.freeze(Object.fromEntries(definitions.map(def=>[def.id,def])));
  const byCatalogId=Object.freeze(Object.fromEntries(definitions.flatMap(def=>def.pieces.map(piece=>[piece.catalogId,def]))));
  const piecesById=Object.freeze(Object.fromEntries(definitions.flatMap(def=>def.pieces.map(piece=>[piece.catalogId,piece]))));
  const catalogId=item=>typeof item==='number'?item:item?.def??item?.catalogId;
  function forItem(item,defs){
    const id=catalogId(item),piece=Number.isInteger(id)&&piecesById[id];
    if(!piece)return null;
    if(defs&&(!defs[id]||defs[id].slot!==piece.slot||defs[id].kind||defs[id].type==='akuma_no_mi'))return null;
    return byCatalogId[id];
  }
  function equippedPieceIds(equipment,defs){
    const equipped=new Set(),seenIds=new Set(),seenItems=new Set();
    for(const slot of slots){
      const item=equipment?.[slot],def=forItem(item,defs),id=catalogId(item);
      if(!def||!item||typeof item!=='object'||piecesById[id].slot!==slot||item.pearlId||item.type==='akuma_no_mi')continue;
      const identity=item.id??item.instanceId;
      if(seenItems.has(item)||(identity!=null&&seenIds.has(identity)))continue;
      seenItems.add(item);if(identity!=null)seenIds.add(identity);
      equipped.add(id);
    }
    return equipped;
  }
  function progress(equipment,defs){
    const equipped=equippedPieceIds(equipment,defs);
    return definitions.map(def=>{
      const pieces=def.pieces.map(piece=>({...piece,name:defs?.[piece.catalogId]?.name||'',equipped:equipped.has(piece.catalogId)}));
      const count=pieces.filter(piece=>piece.equipped).length,stats={};
      const bonuses=def.bonuses.map(row=>{
        const active=count>=row.required;
        if(active)for(const [key,value] of Object.entries(row.stats))stats[key]=(stats[key]||0)+value;
        return {...row,active};
      });
      return {id:def.id,name:def.name,total:def.total,count,pieces,bonuses,stats};
    });
  }
  function aggregate(equipment,defs){
    const counts={},stats={};
    for(const id of equippedPieceIds(equipment,defs)){
      const setId=byCatalogId[id].id;counts[setId]=(counts[setId]||0)+1;
    }
    for(const [id,count] of Object.entries(counts))for(const bonus of byId[id].bonuses){
      if(count<bonus.required)continue;
      for(const [key,value] of Object.entries(bonus.stats))stats[key]=(stats[key]||0)+value;
    }
    return stats;
  }
  function applyStats(stats,modifiers,{magic=false}={}){
    const result={...stats};
    const value=key=>Number.isFinite(modifiers?.[key])?Math.max(0,modifiers[key]):0;
    const scale=(key,amount)=>{if(amount&&Number.isFinite(result[key]))result[key]*=1+amount;};
    scale('physical',value('attackPercent')+value('physicalDamagePercent'));
    scale('elemental',value('attackPercent')+value('elementalDamagePercent'));
    scale('defense',value('defensePercent'));
    scale('maxHP',value('maxHpPercent'));
    scale('maxEnergy',value('maxEnergyPercent'));
    scale('speed',value('attackSpeedPercent'));
    scale('critMultiplier',value('critDamagePercent'));
    scale('healing',value('healingPercent'));
    scale('regenBuff',value('healingPercent'));
    scale('energyRegen',value('energyRegenPercent'));
    result.attack=magic?result.elemental:result.physical;
    return result;
  }
  const api={definitions,byId,byCatalogId,forItem,progress,aggregate,applyStats};
  root.MareEquipmentSets=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
