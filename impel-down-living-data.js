/* Impel Down: presentation only. The authoritative room remains MareImpel.map. */
'use strict';
((root)=>{
  const assetPath='assets/impel-down/living-prison/';
  function objects(){
    const out=[];
    const add=(id,kind,cx,base,w,h,extra={})=>{
      const p={id:'impel-living-'+id,kind,cx,base:extra.depth??base,anchorY:base,x:cx-w/2,y:base-h,w,h,tall:h>100,solidVisual:false,...extra};
      out.push(p);return p;
    };
    // Every heavy base lies on existing blocked masonry. The duel lane is unchanged.
    for(const [i,x]of [410,680,1496,1766].entries())add('cell-'+i,'cell',x,460,264,324,{solidVisual:true});
    add('main-gate','gate',1088,460,478,438,{solidVisual:true});
    for(const [i,x]of [278,548,815,1361,1630,1898].entries())add('north-pillar-'+i,'pillar',x,460,115,266,{solidVisual:true});
    for(const [side,x]of [['west',142],['east',2034]]){
      for(const [i,y]of [684,940,1192].entries())add(side+'-buttress-'+i,'buttress',x,y,198,232,{solidVisual:true,flip:side==='east'});
      for(const [i,y]of [584,840].entries())add(side+'-window-'+i,'window',x,y,122,154,{solidVisual:true,depth:y+101});
      add(side+'-maintenance','maintenance',x,1268,130,110,{solidVisual:true,tall:false});
      add(side+'-brazier','brazier',side==='west'?213:1963,867,65,96,{depth:941});
      add(side+'-shackles','shackles',side==='west'?190:1986,1028,66,91,{tall:false,depth:1193});
    }
    for(const [i,x]of [464,880,1296,1712].entries())add('south-parapet-'+i,'parapet',x,1252,422,124,{solidVisual:true});
    for(const [i,x]of [256,672,1088,1504,1920].entries())add('south-pier-'+i,'pillar',x,1266,95,166,{solidVisual:true});
    for(const [i,x]of [547,815,1361,1629].entries())add('north-brazier-'+i,'brazier',x,456,69,104,{depth:462});
    for(const [i,x]of [362,722,1454,1814].entries())add('hanging-chain-'+i,'chain',x,390,38,228,{tall:false,hang:true,depth:461});
    for(const [i,x]of [300,880,1296,1876].entries())add('north-lantern-'+i,'lantern',x,204,45,70,{tall:false,depth:461});
    for(const [i,[x,y]]of [[336,566],[1840,566],[336,1048],[1840,1048]].entries())add('floor-drain-'+i,'drain',x,y,74,39,{layer:'ground',tall:false});
    for(const [i,x]of [343,1833].entries())add('wall-shackles-'+i,'shackles',x,433,61,88,{tall:false,depth:461});
    return out;
  }
  // Water is confined to drainage channels in the blocked wall strips.
  const channels=[{x:195,y:488,w:34,h:606},{x:1947,y:488,w:34,h:606}];
  const puddles=[
    {id:'north-west-seep',x:340,y:602,rx:45,ry:13,drop:318},
    {id:'north-east-seep',x:1830,y:601,rx:49,ry:15,drop:325},
    {id:'south-west-seep',x:354,y:1022,rx:48,ry:12,drop:0},
    {id:'south-east-seep',x:1822,y:1020,rx:51,ry:13,drop:0}
  ];
  const api={id:'impel-down',version:'living-prison-1',assetPath,objects,channels,puddles};
  root.MareImpelLivingData=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
