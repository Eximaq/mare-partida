/* Read-only result presentation from the authoritative PvP snapshots. */
(function(root,factory){
 'use strict';const api=factory();root.MarePvpResultEvents=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis,function(){
 'use strict';
 const factions={pirate:'Piratas',marine:'Marinha',revolutionary:'Revolucionários',government:'Governo Mundial'};
 function remember(set,key){set.add(key);if(set.size>64)set.delete(set.values().next().value);}
 function createGodValleyTracker(){
  let character=null,observed=null;const ended=new Set();
  return {update(data,id){
   if(character!==id){character=id;observed=null;ended.clear();}
   if(!id||!data?.available||!data.event?.id)return null;
   const event=data.event,key=event.id,registration=data.registration;
   if(observed&&observed.id!==key)observed=null;
   if(ended.has(key))return null;
   if(event.status==='cancelled'||registration?.status==='left'){
    if(observed?.id===key)observed=null;remember(ended,key);return null;
   }
   if(event.status==='active'&&data.arena?.id===key&&registration?.status==='active'&&Object.hasOwn(factions,registration.factionId)){
    observed={id:key,factionId:registration.factionId};return null;
   }
   if(event.status!=='finished'||observed?.id!==key)return null;
   // The server rewards every faction tied at a positive maximum; no scores
   // means no winner. Missing/malformed scoreboard data must not invent a loss.
   if(!Object.keys(factions).every(f=>Number.isSafeInteger(event.scores?.[f])&&event.scores[f]>=0))return null;
   const high=Math.max(...Object.keys(factions).map(f=>event.scores[f]));
   const faction=observed.factionId,score=event.scores[faction];
   const outcome=high===0?'draw':score===high?'win':'loss';
   observed=null;remember(ended,key);
   return {key:'god-valley:'+id+':'+key,outcome,mode:'God Valley',
    detail:high===0?'Guerra encerrada sem uma facção vencedora.':
     (Number.isSafeInteger(event.roomIndex)&&event.roomIndex>0?'Sala '+event.roomIndex+' · ':'')+factions[faction]+' · '+score+' '+(score===1?'abate':'abates')};
  }};
 }
 function createKingdomWarTracker(){
  let character=null,edition=null;const observed=new Map(),ended=new Set();
  return {update(data,id){
   if(character!==id){character=id;edition=null;observed.clear();ended.clear();}
   if(!id||!data||data.me?.id!==id||!data.times?.id)return null;
   if(edition!==data.times.id){edition=data.times.id;observed.clear();ended.clear();}
   if(data.me.player?.withdrawn){observed.clear();return null;}
   const active=data.arena;
   // Loading previews include players who can still fail readiness or leave.
   // The countdown roster confirms admission; defeated actors stay in it.
   if(active?.id&&!ended.has(active.id)&&['countdown','fighting'].includes(active.phase)){
    const actor=(active.actors??[]).find(a=>a.id===id);
    if(actor&&['attack','defend'].includes(actor.side)){
     observed.set(active.id,actor.side);if(observed.size>16)observed.delete(observed.keys().next().value);
    }
   }
   for(const note of data.notes??[]){
    const side=observed.get(note.battle);if(!side)continue;
    if(!['attack','defend','technical','no-attackers'].includes(note.reason))continue;
    observed.delete(note.battle);remember(ended,note.battle);
    if(!['attack','defend'].includes(note.reason))continue;
    const territory=(data.territories??[]).find(t=>t.id===note.island)?.name;
    return {key:'kingdom-war:'+id+':'+edition+':'+note.battle,outcome:note.reason===side?'win':'loss',mode:'Guerra dos Reinos',
     detail:territory?'Batalha de '+territory:'Confronto encerrado'};
   }
   return null;
  }};
 }
 return {createGodValleyTracker,createKingdomWarTracker};
});
