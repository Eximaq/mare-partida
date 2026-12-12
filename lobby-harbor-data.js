/* Presentation-only harbor. Positions and physical contracts come from the current lobby export. */
'use strict';
((root)=>{
  const remap={
  "export-14436f8b05ddc40898b1f60d": "pirateShip",
  "export-448e9c4be89e6a980f5cbdbd": "lionShip",
  "export-30292d3b9c0c36f29770f2b3": "merchantShip",
  "export-713218c77116ddc4a208e21d": "rock",
  "export-0fb122262d420a05ffd47c51": "rock",
  "export-af25e9126a8b9af6aab8869e": "rock",
  "export-8c1a1475ef5399e1049da2d4": "barrel",
  "export-91e3f074fc5425ca97340bd6": "broadleaf",
  "export-41269b3b673842ebdbac436f": "rock",
  "export-7e0d166d9b11f5478a08ed1d": "shrub",
  "export-5787449186820bfc699d77d9": "forge",
  "export-c084415b49cf4ea18791fd64": "tavern",
  "export-16dcd61d2d20b801b1d98373": "lamp",
  "export-bb7395db45c2f9903ada368c": "treeGroup",
  "export-74129340249915c991dbe46c": "contracts",
  "export-05bccf8da16ee087c3a12fea": "marketStall",
  "export-297f09c2532f236f7b6e0d6b": "anchor",
  "export-ef1ef6538360073e16a45f7f": "supplies",
  "export-9697fceb42bc6d3e5d835e5c": "supplies",
  "export-1bba955cc0396a0067d69b9e": "treeA",
  "export-d74e5d197a8621b5081b626d": "palmPair",
  "export-f778e9f21ce2f99845217ab0": "crane",
  "export-61f889b5309206081f0c64d2": "pottedPlant",
  "export-ebd4e060adc047455d7f683d": "palmLeft",
  "export-066eac72692efa7f989e84b6": "palmLeft",
  "export-d41901230d86bad58491122c": "palmRight",
  "export-dec48b250a2970051f690141": "blueShip",
  "export-cbaa31e7820a4fa49d01d287": "fishing",
  "export-1adf5e9db7256ed13e077a4c": "palmRight",
  "export-7361f5a510764201f88bea78": "rope",
  "export-ab31d08f6abf93fbcff3bc8e": "palmLeft",
  "export-d76dcbdcb17dc83315b94d3e": "fishing",
  "export-4b900bea09d3eb65f68cf608": "lighthouse",
  "export-d237a316b42829d1c95e191b": "buoy",
  "export-580d70e685242cebbdf5a861": "harborOffice",
  "export-a045072590951c31586d97d4": "marketCrates",
  "export-7718ba60f9940e6df1fcdeee": "market",
  "export-6e75a3c331b485fc74435ff2": "merchantShip",
  "export-e3951e710b38bf8ac7fee22b": "anchor",
  "export-a4f66c98e1acd8eb3f3d322e": "sign",
  "export-1c2c465ce80a558c7fa17516": "treeB",
  "export-26368465b75d5f59e66b47a6": "brazier",
  "export-d992abc207e1f29343fb1708": "mast",
  "export-f33770e499c42dd8148cdef4": "warehouse",
  "export-9e2fb430902c2d744280b110": "warehouse",
  "export-9faca6576f7edd5dc8da5c05": "chartTable"
};
  const sharedSheets={materials:'shared/dawn-materials-v3.png',groundDetails:'shared/dawn-ground-details-v3.webp',nature:'shared/dawn-nature-v2.webp',plants:'shared/dawn-plants-v4.webp',supplies:'shared/dawn-props-v2.webp',objects:'shared/dawn-objects.webp'};
  const sharedFrames={
    treeA:{sheet:'nature',rect:[48,62,418,389],pivotNormalized:[.478,.995]},
    treeB:{sheet:'nature',rect:[553,79,426,368],pivotNormalized:[.354,.995]},
    treeC:{sheet:'nature',rect:[1123,37,322,431],pivotNormalized:[.5,.995]},
    pirateShip:{sheet:'nature',rect:[1047,539,417,414],pivotNormalized:[.5,.995]},
    marketStall:{sheet:'nature',rect:[95,661,323,277],pivotNormalized:[.5,.995]},
    supplies:{sheet:'supplies',rect:[1037,591,429,374],pivotNormalized:[.5,.995]},
    lamp:{sheet:'supplies',rect:[1156,18,193,478],pivotNormalized:[.17,.995]},
    sign:{sheet:'supplies',rect:[101,548,317,454],pivotNormalized:[.49,.995]},
    rock:{sheet:'objects',rect:[720,798,352,228],pivotNormalized:[.5,.995]},
    shrub:{sheet:'plants',rect:[60,164,434,232],pivotNormalized:[.5,.995]},
    coastalGrass:{sheet:'plants',rect:[570,128,364,279],pivotNormalized:[.5,.995]},
    fern:{sheet:'plants',rect:[1030,164,442,244],pivotNormalized:[.5,.995]},
    flowerShrub:{sheet:'plants',rect:[51,667,435,205],pivotNormalized:[.5,.995]},
    broadleaf:{sheet:'plants',rect:[569,647,398,243],pivotNormalized:[.5,.995]},
    yellowFlowers:{sheet:'plants',rect:[1084,687,363,172],pivotNormalized:[.5,.995]}
  };
  const proceduralKinds=['treeGroup','pottedPlant','barrel','rope','buoy','marketCrates','chartTable'];
  const size={forge:[282,272],tavern:[290,268],market:[264,273],harborOffice:[278,278],warehouse:[275,226],lighthouse:[137,300],contracts:[128,126],anchor:[100,148],crane:[187,186],mast:[88,155],brazier:[82,65],fishing:[140,93],pirateShip:[300,298],lionShip:[306,329],merchantShip:[315,325],blueShip:[285,302],palmPair:[290,243],palmLeft:[206,276],palmRight:[212,268],treeA:[240,225],treeB:[218,200],treeGroup:[280,190],lamp:[54,135],sign:[73,105],marketStall:[135,116],supplies:[150,131],barrel:[46,58],rope:[64,42],pottedPlant:[74,104],buoy:[46,92],marketCrates:[96,73],chartTable:[126,88],rock:[40,28],shrub:[108,59],broadleaf:[130,81]};
  const plantKinds=['fern','coastalGrass','flowerShrub','broadleaf','yellowFlowers','shrub'];
  function objects(source){
    const list=source.props.map((p,i)=>{
      const kind=remap[p.assetId];if(!kind)throw new Error('No harbor art for '+p.assetId);
      let [w,h]=size[kind]||[p.w,p.h];
      if(kind==='mast')w*=400/273;
      if(kind==='rock'){w=Math.max(28,p.ground.w*1.24);h=w*.65;}
      if(kind==='supplies'){w=Math.max(94,p.ground.w*1.2);h=w*.77;}
      if(kind==='anchor'&&p.w<70){w=65;h=96;}
      if(kind==='palmLeft'&&p.w<90){w=125;h=175;}
      const cx=p.ground.x+p.ground.w/2;
      const foliage=/^tree|^palm/.test(kind),vegetation=['shrub','broadleaf','pottedPlant'].includes(kind),water=/Ship$/.test(kind)||kind==='buoy';
      return {id:'harbor-'+p.id,sourceId:p.id,kind,cx,x:cx-w/2,y:p.base-h,w,h,base:p.base,ground:{...p.ground},tall:h>110,foliage,vegetation,water,seed:i};
    });
    // Authored clusters surround gardens and shore; the physical floor stays authoritative.
    const centers=[[1460,860],[1580,935],[1715,980],[1955,980],[1830,1370],[1960,1380],[1630,1660],[1430,1660],[1210,1535],[1100,1370],[1150,1170],[1090,1070],[1310,780],[1800,700],[1980,770],[2080,1120],[2170,1410],[2050,1700],[1690,1800],[1240,1730],[1080,1580],[960,1280],[1000,970],[2240,800],[2240,1760]];
    const targets=[source.spawn,...Object.values(source.npcs),...source.interactions];
    let n=0;
    for(let g=0;g<centers.length;g++)for(let j=0;j<5;j++){
      const cx=centers[g][0]+Math.sin(g*4.7+j*2.4)*49,base=centers[g][1]+Math.cos(g*2.7+j*3.9)*37;
      if(source.rows[Math.floor(base/16)]?.[Math.floor(cx/16)]!=='g')continue;
      if(targets.some(p=>Math.hypot(p.x-cx,p.y-base)<112))continue;
      if(source.props.some(p=>cx>=p.ground.x-8&&cx<=p.ground.x+p.ground.w+8&&base>=p.ground.y-14&&base<=p.ground.y+p.ground.h+14))continue;
      const legacy=root.MareLobbyMapData?.rows[Math.floor(base/64)]?.[Math.floor(cx/64)];
      if(legacy==='e'||legacy==='m')continue;
      const kind=plantKinds[(g+j)%plantKinds.length],w=kind==='shrub'?62:kind==='flowerShrub'?58:36+(g*7+j*11)%23;
      const f=sharedFrames[kind],h=w*f.rect[3]/f.rect[2];
      list.push({id:'harbor-garden-'+n++,kind,cx,x:cx-w/2,y:base-h,w,h,base,vegetation:true,tall:false,ground:null});
    }
    return list;
  }
  root.MareLobbyHarborData={version:1,sharedSheets,sharedFrames,proceduralKinds,objects};
  if(typeof module!=='undefined')module.exports=root.MareLobbyHarborData;
})(globalThis);
