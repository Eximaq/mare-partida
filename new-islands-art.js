'use strict';
/* Island monsters share the directional compositor used by the map. */
((root)=>{
  function prepare(id){if(root.MareSpriteCombatV2?.hasMonster(id))root.MareSpriteCombatV2.preload(id);}
  function monster(ctx,actor,time){return root.MareSpriteCombatV2?.monster(ctx,actor,time)??false;}
  root.MareNewIslandArt={monster,prepare};
})(globalThis);
