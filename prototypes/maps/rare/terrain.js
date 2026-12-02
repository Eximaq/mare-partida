/* Original closed-island ground, assembled from six material swatches and editable paths. */
'use strict';
((root)=>{
  const TAU=Math.PI*2;
  function polygon(c,points){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();}
  function pattern(image,rect,size,createCanvas,ctx){
    const tile=createCanvas(size*2,size*2),t=tile.getContext('2d');t.imageSmoothingEnabled=true;t.imageSmoothingQuality='high';
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){t.save();t.translate(x?size*2:0,y?size*2:0);t.scale(x?-1:1,y?-1:1);t.drawImage(image,...rect,0,0,size,size);t.restore();}
    return ctx.createPattern(tile,'repeat');
  }
  function build(M,image,createCanvas){
    const ground=createCanvas(M.width,M.height),c=ground.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    let state=62197;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
    const cellX=image.width/3,cellY=image.height/2,paint={};
    ['grass','moss','dirt','sand','water','stone'].forEach((name,i)=>{paint[name]=pattern(image,[i%3*cellX+4,Math.floor(i/3)*cellY+4,cellX-8,cellY-8],name==='water'?288:192,createCanvas,c);});
    c.fillStyle=paint.water;c.fillRect(0,0,M.width,M.height);
    const gradient=c.createLinearGradient(0,0,M.width,M.height);gradient.addColorStop(0,'#166c7d24');gradient.addColorStop(.6,'#227e8b12');gradient.addColorStop(1,'#123d6738');c.fillStyle=gradient;c.fillRect(0,0,M.width,M.height);
    // Many very faint strokes form a continuous shallow-water transition.
    // Their low alpha avoids the concentric opaque bands of a schematic coastline.
    for(let line=164;line>=8;line-=8){polygon(c,M.land);c.lineWidth=line;c.lineJoin='round';c.strokeStyle='rgba(137,216,188,.027)';c.stroke();}
    polygon(c,M.land);c.fillStyle=paint.sand;c.fill();
    c.save();polygon(c,M.land);c.clip();
    const meadow=M.land.map(([x,y],i)=>{
      const a=M.land[(i+M.land.length-1)%M.land.length],b=M.land[(i+1)%M.land.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1;
      const d=Math.max(14,(y>1700?61:25)+11*Math.sin(x*.006+y*.009)+5*Math.sin(x*.018-y*.015));
      return[x-dy/length*d,y+dx/length*d];
    });
    // Feather the mask only, keeping the material itself sharp beneath it.
    const grassLayer=createCanvas(M.width,M.height),gc=grassLayer.getContext('2d'),grassMask=createCanvas(M.width,M.height),gm=grassMask.getContext('2d');
    gc.fillStyle=paint.grass;gc.fillRect(0,0,M.width,M.height);gm.filter='blur(6px)';polygon(gm,meadow);gm.fillStyle='#fff';gm.fill();
    gc.globalCompositeOperation='destination-in';gc.drawImage(grassMask,0,0);c.drawImage(grassLayer,0,0);
    // Irregular grass/moss islands break texture repetition while preserving legible lanes.
    for(let i=0;i<105;i++){
      const x=300+random()*2450,y=300+random()*1750,rx=50+random()*180,ry=25+random()*105;
      const pts=[];for(let j=0;j<12;j++){const a=j/12*TAU,r=.79+random()*.3;pts.push([x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r]);}
      polygon(c,pts);c.globalAlpha=.17+random()*.14;c.fillStyle=i%4?paint.moss:paint.grass;c.fill();
    }c.globalAlpha=1;
    // Trails use their sampled spline edges, with softly worn and irregular margins.
    for(const road of M.roads){
      c.save();c.globalAlpha=.35;c.filter='blur(7px)';polygon(c,road.polygon);c.fillStyle=paint.dirt;c.fill();c.restore();
      polygon(c,road.polygon);c.fillStyle=paint.dirt;c.fill();
      if(!road.closed)for(const i of [0,road.points.length-1]){const point=road.points[i];c.beginPath();c.ellipse(point[0],point[1],road.halfWidths[i],road.halfWidths[i],0,0,TAU);c.fill();}
      for(const edge of [road.left,road.right])for(let i=1;i<edge.length-1;i++){
        const [x,y]=edge[i],rotation=Math.atan2(edge[i+1][1]-edge[i-1][1],edge[i+1][0]-edge[i-1][0]);
        if(i%2===0){c.globalAlpha=.35+random()*.25;c.fillStyle=paint.grass;c.beginPath();c.ellipse(x,y,4+random()*8,2+random()*4,rotation,0,TAU);c.fill();}
        c.globalAlpha=1;c.strokeStyle=random()>.5?'#7195428c':'#9cb45a88';c.lineWidth=1.1;c.beginPath();c.moveTo(x,y+2);c.lineTo(x-2+random()*5,y-2-random()*4);c.stroke();
      }
    }
    // Small tufts interrupt the sand/grass edge, instead of a uniformly traced line.
    for(let i=1;i<meadow.length;i+=2){const [x,y]=meadow[i];if(M.onRoad(x,y,12))continue;
      c.globalAlpha=.35;c.fillStyle=paint.grass;c.beginPath();c.ellipse(x+random()*5-2,y+random()*5-2,5+random()*8,2+random()*3,random()*TAU,0,TAU);c.fill();
      c.globalAlpha=.7;c.strokeStyle='#8c9c526b';c.lineWidth=1.1;c.beginPath();c.moveTo(x,y+2);c.lineTo(x-2,y-3);c.stroke();
    }c.globalAlpha=1;
    // Small wear patches under major solid objects, no baked scenery.
    for(const p of M.objects){if(p.water||p.vegetation||p.fauna)continue;
      const cx=p.x+p.w/2,rx=p.landmark?p.w*.32:p.foliage?23:p.w*.28;
      c.globalAlpha=p.foliage?.2:.24;c.fillStyle=paint.dirt;c.beginPath();c.ellipse(cx,p.base-3,rx,p.landmark?21:10,0,0,TAU);c.fill();
    }c.globalAlpha=1;
    // Low density leaf litter and tiny stones belong to the terrain cache.
    for(let i=0;i<530;i++){
      const x=350+random()*2350,y=350+random()*1650;if(!M.inside(x,y,M.land))continue;
      const road=M.onRoad(x,y,-10);c.fillStyle=road?(i%2?'#e1c38d80':'#82754e50'):(i%3?'#65903d60':'#b0b9686b');
      c.beginPath();c.ellipse(x,y,road?1+random()*2:2+random()*3,.8+random()*1.8,random()*TAU,0,TAU);c.fill();
    }
    c.restore();
    // Short rustic trapiche; its geometry, arrival and return match the preview's floor.
    const p=M.pier;c.fillStyle='#204f4f35';c.fillRect(p.x+7,p.y+10,p.w+7,p.h+8);
    c.fillStyle='#634b31';c.fillRect(p.x+7,p.y,p.w-14,p.h);
    for(let i=0,y=p.y;y<p.y+p.h;y+=19,i++){
      const inset=(i%4===0?2:0),h=Math.min(17,p.y+p.h-y);
      c.fillStyle=['#b69665','#c7a875','#b5996b','#bba16e'][i%4];c.fillRect(p.x+inset,y,p.w-inset*2,h);
      c.strokeStyle='#ead3a47c';c.lineWidth=1;c.beginPath();c.moveTo(p.x+3,y+2);c.lineTo(p.x+p.w-5,y+2);c.stroke();
      c.strokeStyle='#70523855';c.beginPath();c.moveTo(p.x+12,y+7);c.quadraticCurveTo(p.x+43,y+3,p.x+p.w-11,y+9);c.stroke();
      if(i%4===0)for(const x of [p.x+5,p.x+p.w-5]){c.fillStyle='#6d5138';c.beginPath();c.ellipse(x,y+9,5,8,0,0,TAU);c.fill();c.fillStyle='#cdb282';c.beginPath();c.ellipse(x,y+4,5,3,0,0,TAU);c.fill();}
    }
    c.strokeStyle='#bda373';c.lineWidth=3;c.beginPath();c.moveTo(p.x+p.w-1,p.y+125);c.quadraticCurveTo(1605,2090,1660,2090);c.stroke();
    const segments=M.land.map((a,i)=>{const b=M.land[(i+1)%M.land.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1;return {ax:a[0],ay:a[1],bx:b[0],by:b[1],nx:dy/length,ny:-dx/length};});
    return{ground,segments};
  }
  root.RareTerrain={build,polygon};if(typeof module!=='undefined')module.exports=root.RareTerrain;
})(globalThis);
