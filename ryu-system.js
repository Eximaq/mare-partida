'use strict';
((root)=>{
 if(typeof module!=='undefined')require('./ryu-data.js');
 const {rules,clips}=root.MareRyuData,directions={front:'south',back:'north',left:'west',right:'east'};
 const clip=(action='idle',direction='front')=>clips[action]?.[directions[direction]||direction]||clips.idle.south;
 function preload(){root.MareSpriteCombatV2?.preload('ryu');}
 function status(action,direction){return root.MareSpriteCombatV2?.status('ryu',action,direction)??'missing';}
 function drawActor(c,x,y,options={}){return root.MareSpriteCombatV2?.draw(c,'ryu',x,y,{...options,height:root.MareSpriteCombatV2Data?.ryu?.worldHeight*(options.scale??1)})??false;}
 function reduction(target={},hasHaki=false){if(hasHaki)return 0;const id=target.fruitId||target.equippedFruitId||target.fruit?.id;return id==='akuma_beta_beta'?.3:Math.max(0,Math.min(1,Number(target.physicalDamageReduction)||0));}
 const mitigate=(amount,target,hasHaki=false)=>Math.max(1,Math.floor(amount*(1-reduction(target,hasHaki))));
 const damage=(attack,armor,multiplier,penetration=0,target={},hasHaki=false)=>mitigate(Math.max(1,Math.floor(attack*multiplier-armor*(1-penetration)*.3)),target,hasHaki);
 const stunned=(target,now)=>Number(target?.ryuStunUntil)>now;
 function stun(target,now){target.ryuStunUntil=Math.max(target.ryuStunUntil||0,now+3);target.isStunned=true;target.moving=0;target.telegraph=null;}
 const skill=key=>rules.skills.find(s=>s.key===String(key));
 const action=key=>String(key)==='1'?'bite':'tail';
 const timing=(key,direction)=>{const c=clip(action(key),direction);return {duration:c.frames/c.fps,impact:c.impact_frame/c.fps};};
 const api={rules,clips,clip,preload,status,drawActor,reduction,mitigate,damage,stunned,stun,skill,action,timing};root.MareRyu=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
