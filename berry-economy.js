'use strict';
/* Pure monetary policy. Online stock and fractional balances are server-owned. */
((root)=>{
 const VERSION=1,KILL_CAP=300,REFERENCE_PLAYERS=2000,REFERENCE_PER_PLAYER=250000;
 function finite(value,min,max=Number.MAX_SAFE_INTEGER){if(!Number.isFinite(value)||value<min||value>max)throw new RangeError('Parâmetro monetário inválido');return value;}
 function factor(stock,referencePlayers=REFERENCE_PLAYERS,perPlayer=REFERENCE_PER_PLAYER){
  finite(stock,0);finite(referencePlayers,1);finite(perPlayer,1);const reference=finite(referencePlayers*perPlayer,1);
  return .1+.9/(1+1.25*(stock/reference)**2);
 }
 function issue(raw,multiplier,remainder=0,{kill=false}={}){
  finite(raw,0);finite(multiplier,.1,1);finite(remainder,0);if(remainder>=1)throw new RangeError('Resto monetário inválido');
  const eligible=kill?Math.min(KILL_CAP,raw):raw,expected=finite(eligible*multiplier+remainder,0);
  let amount=Math.floor(expected),rest=expected-amount;
  // Preserve decimal carries such as ten rewards of 0.1, without a minimum-one grant.
  if(1-rest<1e-9){amount++;rest=0;}
  if(!Number.isSafeInteger(amount))throw new RangeError('Emissão fora do limite');
  return {amount,remainder:rest,eligible,factor:multiplier};
 }
 const api=Object.freeze({VERSION,KILL_CAP,REFERENCE_PLAYERS,REFERENCE_PER_PLAYER,factor,issue});
 root.MareBerryEconomy=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
