'use strict';
/* Pure monetary policy. Online stock and fractional balances are server-owned. */
((root)=>{
 const VERSION=2,KILL_CAP=300,REFERENCE_PLAYERS=2000,REFERENCE_PER_PLAYER=250000;
 function finite(value,min,max=Number.MAX_SAFE_INTEGER){if(!Number.isFinite(value)||value<min||value>max)throw new RangeError('Parâmetro monetário inválido');return value;}
 function factor(stock,referencePlayers=REFERENCE_PLAYERS,perPlayer=REFERENCE_PER_PLAYER){
  finite(stock,0);finite(referencePlayers,1);finite(perPlayer,1);const reference=finite(referencePlayers*perPlayer,1);
  return .1+.9/(1+1.25*(stock/reference)**2);
 }
 // Server-owned monster level, never the recipient's level. Non-hunt callers
 // with no content metadata still have the universal hard ceiling.
 function killCap(level){
  if(level===undefined)return KILL_CAP;
  finite(level,1);
  return level<30?150:level<70?250:level<120?275:KILL_CAP;
 }
 function monsterBase(raw,level,combatLevel=level){
  finite(raw,0);finite(level,1);
  // A veteran cannot turn a low map into the best farm through kill speed.
  const excess=Math.max(0,finite(combatLevel,1)-level-10);
  const difficulty=Math.max(.05,1/(1+(excess/38)**2));
  if(level<=34)return Math.round(raw*difficulty);
  // Preserve the roll within the catalogue's exponential range. After Lv34
  // the upper end climbs slowly instead of every roll saturating the cap.
  const upper=Math.round(70*1.055**(level-18));
  const target=level<=50?165+3*(level-34):level<=100?213+.7*(level-50):Math.min(280,248+.4*(level-100));
  return Math.round(raw*Math.min(1,target/upper)*difficulty);
 }
 function issue(raw,multiplier,remainder=0,{kill=false,level,used=0}={}){
  finite(raw,0);finite(multiplier,.1,1);finite(remainder,0);if(remainder>=1)throw new RangeError('Resto monetário inválido');
  finite(used,0);
  const eligible=kill?Math.min(Math.max(0,killCap(level)-used),raw):raw,expected=finite(eligible*multiplier+remainder,0);
  let amount=Math.floor(expected),rest=expected-amount;
  // Preserve decimal carries such as ten rewards of 0.1, without a minimum-one grant.
  if(1-rest<1e-9){amount++;rest=0;}
  if(!Number.isSafeInteger(amount))throw new RangeError('Emissão fora do limite');
  return {amount,remainder:rest,eligible,factor:multiplier};
 }
 const api=Object.freeze({VERSION,KILL_CAP,REFERENCE_PLAYERS,REFERENCE_PER_PLAYER,factor,killCap,monsterBase,issue});
 root.MareBerryEconomy=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
