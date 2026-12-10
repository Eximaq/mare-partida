type RewardTotals={gold:string;xp:string;lastRequestId:string};
type RewardBattle={rewardTotals?:RewardTotals};

/** Presentation counters persisted with the battle in the reward transaction.
 * Inputs come from awardWorldLoot after validation, never from a wallet delta. */
export function recordExpeditionRewards(battle:RewardBattle,reward:{gold:bigint;xp:bigint},requestId:string){
 if(reward.gold<0n||reward.xp<0n)throw new RangeError('Invalid expedition reward');
 if(battle.rewardTotals?.lastRequestId===requestId)return;
 const previous=battle.rewardTotals;
 const read=(value:string|undefined)=>value&&/^\d+$/.test(value)?BigInt(value):0n;
 battle.rewardTotals={
  gold:(read(previous?.gold)+reward.gold).toString(),
  xp:(read(previous?.xp)+reward.xp).toString(),
  lastRequestId:requestId,
 };
}
