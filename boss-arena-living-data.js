'use strict';
/* Render-only art for the existing quest-dungeons world. Authoritative floor,
 * prop IDs, interaction IDs, spawn points and collision remain in boss-arena-map-data.js. */
((root)=>{
 const layout=root.MareBossArenaLayout||(typeof module!=='undefined'?require('./boss-arena-map-data.js'):null);
 if(!layout)throw new Error('Carregue boss-arena-map-data.js antes da arte modular.');
 const source=layout.source,atlas={
  vaultGate:{sheet:'architecture',rect:[10,5,493,478]},gallery:{sheet:'architecture',rect:[514,65,522,416]},bastion:{sheet:'architecture',rect:[1056,24,469,467]},
  gatePier:{sheet:'architecture',rect:[68,514,282,484]},seawall:{sheet:'architecture',rect:[403,675,636,300]},bridge:{sheet:'architecture',rect:[1067,755,450,212]},
  brazier:{sheet:'props',rect:[48,109,416,398]},banner:{sheet:'props',rect:[563,8,414,501]},weaponRack:{sheet:'props',rect:[1062,7,427,501]},
  cannon:{sheet:'props',rect:[11,604,490,401]},rewardChest:{sheet:'props',rect:[552,596,434,373]},chainedAnchor:{sheet:'props',rect:[1061,507,427,509]}
 };
 const objects=[],round=n=>Math.round(n*100)/100;
 function dimensions(kind,w,maxH){const r=atlas[kind].rect;let h=w*r[3]/r[2];if(maxH&&h>maxH){w*=maxH/h;h=maxH;}return{w:round(w),h:round(h)};}
 for(const old of source.props){
  const kind=old.id.endsWith('brazier')?'brazier':old.id.includes('gate-pier')?'gatePier':old.id.endsWith('-wall')?'seawall':'rewardChest';
  const ground={...old.ground},feet=(old.feet||[old.ground]).map(f=>({...f}));
  const cx=ground.x+ground.w/2,w=kind==='rewardChest'?old.w:ground.w,size=dimensions(kind,w,kind==='seawall'?450:kind==='gatePier'?660:kind==='brazier'?180:145);
  const p={id:old.id,kind,x:round(cx-size.w/2),y:round(old.base-size.h),...size,base:old.base,ground,feet,sourcePropId:old.id};
  if(kind==='brazier')p.fire={x:.5,y:.205,w:round(size.w*.64),h:round(size.w*.85)};
  objects.push(p);
 }
 function decor(id,kind,cx,base,w,maxH,options={}){
  const size=dimensions(kind,w,maxH),footW=Math.min(size.w*.72,options.contactWidth||size.w*.72),footH=options.contactHeight||16;
  const p={id:'boss-living-'+id,kind,x:round(cx-size.w/2),y:round(base-size.h),...size,base,feet:[],ground:null,
   visualFoot:{x:round(cx-footW/2),y:round(base-footH),w:round(footW),h:footH},...options};
  objects.push(p);return p;
 }
 const bannerCloth=[{x:86/414,y:85/501,w:243/414,h:316/501,anchor:'top',amplitude:1.6,role:'flag'}];
 decor('north-vault','vaultGate',1536,452,450,440,{contactWidth:400});
 decor('west-gallery','gallery',1040,452,500,410,{contactWidth:360});
 decor('east-gallery','gallery',2032,452,500,410,{contactWidth:360,flip:true});
 decor('west-outer-gallery','gallery',550,600,500,410,{contactWidth:360});
 decor('east-outer-gallery','gallery',2522,600,500,410,{contactWidth:360,flip:true});
 decor('west-bastion','bastion',248,760,360,390,{contactWidth:205,contactHeight:28});
 decor('east-bastion','bastion',2824,760,360,390,{contactWidth:205,contactHeight:28,flip:true});
 decor('west-banner','banner',700,618,140,180,{contactWidth:24,clothRegions:bannerCloth});
 decor('east-banner','banner',2372,618,140,180,{contactWidth:24,clothRegions:bannerCloth});
 decor('vault-banner-left','banner',1260,455,120,150,{contactWidth:20,clothRegions:bannerCloth});
 decor('vault-banner-right','banner',1812,455,120,150,{contactWidth:20,clothRegions:bannerCloth});
 decor('west-weapon-rack','weaponRack',420,710,140,165,{contactWidth:110,contactHeight:20});
 decor('east-weapon-rack','weaponRack',2652,710,140,165,{contactWidth:110,contactHeight:20,flip:true});
 decor('west-coastal-cannon','cannon',130,1240,150,140,{contactWidth:105,contactHeight:28});
 decor('east-coastal-cannon','cannon',2942,1240,150,140,{contactWidth:105,contactHeight:28,flip:true});
 decor('west-chained-anchor','chainedAnchor',310,2304,145,190,{contactWidth:95,contactHeight:20});
 decor('east-chained-anchor','chainedAnchor',2762,2304,145,190,{contactWidth:95,contactHeight:20,flip:true});
 const data={version:1,mapId:'quest-dungeons',renderOnly:true,width:layout.width,height:layout.height,step:16,
  walkableAreas:layout.walkableAreas,spawn:{...source.spawn},enemySpawn:{...source.enemySpawn},chest:{...source.chest},
  assets:{architecture:'assets/quest-dungeons/boss-arena-living/architecture.png',props:'assets/quest-dungeons/boss-arena-living/props.png',materials:'assets/quest-dungeons/boss-arena-living/materials.png'},
  atlas,objects,byId:Object.fromEntries(objects.map(o=>[o.id,o])),
  arena:{cx:1536,cy:1210,rx:1160,ry:660,centerRadius:300},
  // Raised masonry behind the arena curb; these supports are never navigation data.
  foundationAreas:[[[130,0],[2942,0],[2942,790],[2760,790],[2590,720],[2360,630],[2090,540],[1780,452],[1290,452],[980,540],[710,630],[480,720],[312,790],[130,790]].map(([x,y])=>({x,y:y?y+45:0}))],
  cannonPlinths:[{x:130,y:1240,rx:103,ry:48},{x:2942,y:1240,rx:103,ry:48}],
  materialRects:{warmArena:[0,0,512,512],wetSlate:[512,0,512,512],deepWater:[1024,0,512,512],darkBasalt:[0,512,512,512],sandstoneWall:[512,512,512,512],edgeGravel:[1024,512,512,512]},
  dustZones:[{id:'arena-west-edge',x:450,y:1275,w:190,h:115,count:8},{id:'arena-east-edge',x:2430,y:1275,w:180,h:115,count:8}],
  mistZones:[{id:'western-sea',x:0,y:820,w:135,h:680,count:8},{id:'eastern-sea',x:2940,y:820,w:130,h:680,count:8}],
  groundBridge:{kind:'bridge',areaIndex:1},
  provenance:{authoritativeLayout:'boss-arena-map-data.js',art:'new boss arena artwork; no town or vegetation atlases'}
 };
 root.MareBossArenaLivingData=data;if(typeof module!=='undefined')module.exports=data;
})(globalThis);
