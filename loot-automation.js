'use strict';
((root)=>{
  const commonJS=typeof module!=='undefined'&&module.exports;
  const forge=root.MareForge||(commonJS?require('./forge-system.js'):null);
  const batch=root.MareInventoryBatch||(commonJS?require('./inventory-batch.js'):null);
  const rarities=['common','uncommon','rare','epic','legendary','supreme'];
  const maxMaterials=1000000000,maxOnlineGold=9223372036854775807n;
  const keep=Object.freeze({action:'keep',gold:0,materials:0});
  const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);

  function valid(value){
    return record(value)&&Object.keys(value).sort().join()==='action,minPotential,rarities'
      &&['off','sell','dismantle'].includes(value.action)
      &&Number.isInteger(value.minPotential)&&value.minPotential>=0&&value.minPotential<=100
      &&Array.isArray(value.rarities)&&value.rarities.length<=rarities.length
      &&new Set(value.rarities).size===value.rarities.length
      &&value.rarities.every(rarity=>rarities.includes(rarity));
  }

  function normalize(value){
    return valid(value)?{action:value.action,minPotential:value.minPotential,rarities:[...value.rarities]}
      :{action:'off',minPotential:80,rarities:['common','uncommon']};
  }

  function active(value){
    return valid(value)&&value.action!=='off'&&value.minPotential>0&&value.rarities.length>0;
  }

  function goldFits(balance,amount){
    if(typeof balance==='number')return Number.isSafeInteger(balance)&&balance>=0
      &&BigInt(balance)+BigInt(amount)<=BigInt(Number.MAX_SAFE_INTEGER);
    if(typeof balance==='string'){
      if(!/^(0|[1-9][0-9]{0,18})$/.test(balance))return false;
      balance=BigInt(balance);
    }
    return typeof balance==='bigint'&&balance>=0n&&balance+BigInt(amount)<=maxOnlineGold;
  }

  // The callers pass only a newly generated map drop. This never scans or mutates a bag.
  function decision(item,settings,state,defs){
    if(!active(settings)
       ||!record(item)||!record(state)||!Array.isArray(defs)||!forge||!batch)return keep;
    const definition=defs[item.def],equipment=state.equipment??{};
    if(!Number.isSafeInteger(item.def)||item.def<0||!definition||!forge.isGear(item,defs)
       ||typeof item.id!=='string'||!item.id||!Number.isSafeInteger(item.level)||item.level<1
       ||item.generation?.version!==1||typeof item.generation.source!=='string'
       ||!item.generation.source.startsWith('map:')||item.generation.source.length<=4
       ||!Number.isInteger(item.potential)||item.potential<0||item.potential>100
       ||item.potential>=settings.minPotential||!settings.rarities.includes(item.rarity))return keep;
    if(!Number.isSafeInteger(state.materials)||state.materials<0||state.materials>maxMaterials
       ||!record(equipment)||item.locked||item.reserved||item.binding||item.boundToCharacter
       ||item.plus!==0||item.dismantlable===false||definition.dismantlable===false
       ||(state.reservedItemIds!==undefined&&(!Array.isArray(state.reservedItemIds)||state.reservedItemIds.includes(item.id)))
       ||Object.values(equipment).some(equipped=>equipped?.id===item.id)
       ||(item.sockets!==undefined&&(!Array.isArray(item.sockets)||item.sockets.some(Boolean)))
       ||(item.socketBindings!==undefined&&(!Array.isArray(item.socketBindings)||item.socketBindings.some(Boolean)))
       ||batch.quantity(item)!==1||item.quantity!==undefined&&item.quantity!==1
       ||item.qty!==undefined&&item.qty!==1)return keep;
    if(settings.action==='dismantle'){
      const materials=forge.dismantleReturn(item,state,defs);
      return Number.isSafeInteger(materials)&&materials>0&&state.materials<=maxMaterials-materials
        ?{action:'dismantle',gold:0,materials}:keep;
    }
    if(batch.reason(item,defs,equipment))return keep;
    const gold=batch.price(item);
    return Number.isSafeInteger(gold)&&gold>0&&goldFits(state.gold,gold)
      ?{action:'sell',gold,materials:0}:keep;
  }

  const api={normalize,valid,active,decision};
  root.MareLootAutomation=api;
  if(commonJS)module.exports=api;
})(globalThis);
