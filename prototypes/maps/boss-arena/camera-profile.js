/* Pure rectangular camera profile, aligned with the game's Camera.update contract.
 * All dimensions are CSS pixels or world units. DPR belongs to the canvas only. */
'use strict';
((root)=>{
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  function normalizeZoom(value=1){
    const finite=Number.isFinite(value)?value:1;
    return Math.round(clamp(finite,.9,1.1)*20)/20;
  }
  function changeZoom(current,direction){
    return normalizeZoom(normalizeZoom(current)+Math.sign(direction)*.05);
  }
  function update(previous,focus,map,viewport,options={}){
    const zoom=normalizeZoom(options.zoom??1);
    const width=Math.max(1,Math.round(viewport.width/zoom)),height=Math.max(1,Math.round(viewport.height/zoom));
    const axis=(value,size,view)=>size>=view?clamp(value,0,size-view):(size-view)/2;
    const tx=axis(focus.x-width/2,map.width,width),ty=axis(focus.y-height/2,map.height,height);
    const dt=Number.isFinite(options.dt)?Math.max(0,options.dt):0;
    const blend=options.snap?1:1-Math.exp(-9*dt);
    const px=Number.isFinite(previous?.x)?previous.x:tx,py=Number.isFinite(previous?.y)?previous.y:ty;
    let x=axis(px+(tx-px)*blend,map.width,width),y=axis(py+(ty-py)*blend,map.height,height);
    const marginX=Math.min(32,width/4),marginY=Math.min(80,height/4);
    // Match the game's safeguard after abrupt movement, resize or map entry.
    // Following uses the same focus and foot anchor; no extra sprite-height offset.
    if(focus.x<x+marginX||focus.x>x+width-marginX||focus.y<y+marginY||focus.y>y+height-12){x=tx;y=ty;}
    return{x,y,width,height,zoom};
  }
  function fitOverview(map,viewport){
    const cssWidth=Math.max(1,viewport.width),cssHeight=Math.max(1,viewport.height);
    const zoom=Math.min(cssWidth/map.width,cssHeight/map.height)*.95;
    const width=cssWidth/zoom,height=cssHeight/zoom;
    return{x:(map.width-width)/2,y:(map.height-height)/2,width,height,zoom};
  }
  const profile={normalizeZoom,changeZoom,update,fitOverview};
  root.BossPreviewCameraProfile=profile;
  if(typeof module!=='undefined')module.exports=profile;
})(globalThis);
