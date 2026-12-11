'use strict';
// The online path always delegates to the character command. Offline demos
// publish the pure plan only after the existing save writer has persisted it.
((root)=>{
 const W=root.MareAwakening||(typeof module!=='undefined'?require('./awakening-system.js'):null);
 const fault=code=>Object.assign(new Error(code),{code});
 function create({getGame,setGame,getOnline,canWrite,defs,persist,sync=()=>{}}){
  let pending=false;
  function canAwaken(){
   const online=getOnline();
   return !pending&&canWrite()&&getGame()?.fruitAwakening?.available!==false&&(!online||online.available&&online.controlled&&!online.busy&&!online.pending);
  }
  async function awaken(fruitId,expectedTier){
   if(pending)throw fault('pending_command');
   if(!canAwaken())throw fault('fruit_awakening_unavailable');
   const game=getGame(),plan=W.plan(game,fruitId,defs,{expectedTier});
   if(!plan.ok)throw fault(plan.error);
   pending=true;
   try{
    const online=getOnline();
    if(online){
     try{return await online.command('fruit.awaken',{fruitId,expectedTier});}
     finally{sync();}
    }
    if(!Number.isSafeInteger(game.gold))throw fault('original_inventory_unavailable');
    const next={...game,gold:Number(plan.goldAfter),inventory:plan.inventory,fruitAwakening:plan.awakening};
    if(persist(next)===false)throw fault('save_failed');
    setGame(next);
    return {ok:true,fromTier:plan.fromTier,toTier:plan.toTier};
   }finally{pending=false;}
  }
  return {canAwaken,awaken};
 }
 const api={create};root.MareAwakeningClient=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
