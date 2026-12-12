'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const GameDuel=require('../../duel-ui.js');
const source=fs.readFileSync(require.resolve('../../game.js'),'utf8');
function declaration(name){
 const match=new RegExp('^  (?:async )?function '+name+'\\(','m').exec(source);
 assert.ok(match,'real game helper '+name+' must exist');
 const rest=source.slice(match.index+match[0].length),next=rest.search(/\n  (?:async )?function /);
 assert.ok(next>=0,'real game helper '+name+' must have a following declaration');
 return source.slice(match.index,match.index+match[0].length+next);
}
const helpers=['isGodValleyCombat','isDuelCombat','isOnlinePvpCombat','duelBlocks',
 'duelPeerTargets','drawDuelPeerEffects','drawDuelPeerProjectiles'].map(declaration).join('\n');
// Extracted consumers share the production dispatch predicates and real duel
// terms. Only absent online state defaults to an ordinary offline fixture.
module.exports=function installGamePvp(scope,{movement=false}={}){
 if(!Object.hasOwn(scope,'ONLINE_GAME'))scope.ONLINE_GAME=null;
 if(movement&&!Object.hasOwn(scope,'onlinePvpMovement'))scope.onlinePvpMovement=null;
 if(movement&&!Object.hasOwn(scope,'onlinePvpSelection'))scope.onlinePvpSelection=null;
 scope.GameDuel=GameDuel;
 if(!vm.isContext(scope))vm.createContext(scope);
 vm.runInContext(helpers,scope,{filename:'game-pvp-helpers.js'});
 if(movement)vm.runInContext(['onlinePvpMovementContext','onlinePvpTargetValid','syncOnlinePvpSelection','flushOnlinePvpMovement'].map(declaration).join('\n'),scope,{filename:'game-pvp-movement-helpers.js'});
 return scope;
};

module.exports.declaration=declaration;
