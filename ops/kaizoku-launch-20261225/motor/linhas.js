  const affinities={
    sword:[55,30,15,0,0],brawler:[50,15,35,0,0],gunner:[30,60,10,0,0],rogue:[30,65,5,0,0],cyborg:[40,10,50,0,0],
    strategist:[0,0,10,60,30],healer:[0,0,10,30,60],
    head:[15,15,15,30,25],coat:[25,10,30,15,20],gloves:[30,25,10,20,15],belt:[25,15,25,15,20],legs:[20,25,20,15,20],boots:[15,35,10,20,20],cloak:[15,15,15,25,30],
    ring:[25,20,10,25,20],necklace:[15,15,20,20,30],charm:[20,20,15,25,20]
  };
  function rollExtras(item,def,random){
    const tier=Object.keys(rarity).indexOf(item.rarity);
    const category=def.slot==='weapon'?def.type:def.slot;
    const weights=[...(affinities[category]||affinities.charm)];
    const center=Math.max(1,Math.round((item.level+5)*[16,20,26,36,47,60][tier]/100));
    const value=Math.max(1,Math.round(center*(8500+30*(item.potential??0))/10000));
    return Array.from({length:rarity[item.rarity].extras},()=>{
      let r=draw(random)*weights.reduce((a,b)=>a+b,0);
      const i=weights.findIndex(w=>(r-=w)<0);
      if(i<0)throw Error('Peso inválido');
      weights[i]=0;
      return {stat:keys[i],value};
    });
  }
  function officialBases(result,item,def){
    const tier=Object.keys(rarity).indexOf(item.rarity);
    result.attack=Math.max(1,result.attack+Math.min(result.attack*[5,10,15,30,30,30][tier]/100,Math.max(1,Math.round(.18*item.level))));
    const armor=['head','coat','legs','boots','belt','cloak'].includes(def.slot);
    result.hp=Math.max(1,result.hp*(armor?1.2:1));
    result.defense=Math.max(1,result.defense*(armor?1.12:1));
    for(const {stat,value} of item.extras)if(keys.includes(stat))result.attributes[stat]=value;
    return result;
  }
