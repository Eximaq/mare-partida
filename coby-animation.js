/* Coby's canonical class props share the full-visual frame and contact clock. */
(function(root){
 'use strict';
 const shared=root.MareLuffyAnimation||(typeof require==='function'?require('./luffy-animation.js'):null);
 const PRIMARY=Object.freeze({sword:'sword_sabre',brawler:'brawler_bare',gunner:'gunner_rifle',
  rogue:'rogue_dual_daggers',cyborg:'cyborg_cannon',strategist:'strategist_staff',healer:'healer_staff'});
 function loadoutFor(_atlas,input={}){
  if(input.weaponless||input.unarmed||input.weaponEquipped===false)return 'brawler_bare';
  return PRIMARY[input.classId||'sword']||PRIMARY.sword;
 }
 function inputFor(atlas,input={}){
  // Each class intentionally has one thematic prop. The functional weapon
  // stays owned/equipped and still controls all combat rules in the game.
  return {...input,loadout:loadoutFor(atlas,input)};
 }
 const api={PRIMARY,loadoutFor,
  resolve:(atlas,input)=>shared.resolve(atlas,inputFor(atlas,input)),
  pose:(atlas,input)=>shared.pose(atlas,inputFor(atlas,input)),
  draw:(...args)=>shared.draw(...args),
  fitBodyHeight:(atlas,input,...args)=>shared.fitBodyHeight(atlas,inputFor(atlas,input),...args)};
 root.MareCobyAnimation=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
