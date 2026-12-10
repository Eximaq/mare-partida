type BattleResources={hp:number;energy:number;godValleyInstanceId?:string|undefined};
type ArenaPeer={id:string;instanceId?:string|undefined;hp:number;maxHp:number;energy:number;maxEnergy:number};
type ArenaView={arena?:{id:string}|null|undefined;peers?:readonly ArenaPeer[]|undefined};

/** Project only resources from the authenticated character's existing arena
 * snapshot. The authoritative personal battle remains unchanged. */
export function projectGodValleyBattle<T extends BattleResources>(battle:T|null,id:string,view:ArenaView|null|undefined):T|null{
 const arenaId=view?.arena?.id;
 if(!battle||typeof arenaId!=='string'||!arenaId||battle.godValleyInstanceId!==arenaId)return battle;
 const peer=view?.peers?.find(peer=>peer.id===id&&peer.instanceId===arenaId);
 if(!peer||![peer.hp,peer.maxHp,peer.energy,peer.maxEnergy].every(Number.isFinite)||
  peer.maxHp<=0||peer.maxEnergy<0||peer.hp<0||peer.hp>peer.maxHp||peer.energy<0||peer.energy>peer.maxEnergy)return battle;
 if(battle.hp===peer.hp&&battle.energy===peer.energy)return battle;
 return {...battle,hp:peer.hp,energy:peer.energy};
}
