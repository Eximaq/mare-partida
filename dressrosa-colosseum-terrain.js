'use strict';
// Material-composed ground. No source painting is drawn and no navigation is
// registered here: the shared layout owns the fighting floor and four bridges.
(function expose(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MareDressrosaColosseumTerrain=api;
})(globalThis,function(){
  const TAU=Math.PI*2;
  function ellipse(ctx,a,dy=0){ctx.beginPath();ctx.ellipse(a.cx,a.cy+dy,a.rx,a.ry,0,0,TAU);}
  function polygon(ctx,points){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();}
  function build(data,images,make){
    if(!images.materials||!images.props)throw new Error('Materiais e pontes do Coliseu indisponíveis.');
    const {width,height,arena}=data;
    const ground=make(width,height),waterMask=make(width,height);
    const g=ground.getContext('2d'),mask=waterMask.getContext('2d');
    const tiles=new Map();
    function tile(name,size){
      const key=name+':'+size;
      if(tiles.has(key))return tiles.get(key);
      const material=data.materialRects[name];
      if(!material)throw new Error('Material do Coliseu não definido: '+name);
      // Keep bilinear sampling inside the swatch, away from its atlas neighbours.
      const rect=[material[0]+1,material[1]+1,material[2]-2,material[3]-2];
      const image=make(size*2,size*2),ctx=image.getContext('2d');
      // Mirrored joins avoid a hard rectangular seam in hand-painted materials.
      for(let y=0;y<2;y++)for(let x=0;x<2;x++){
        ctx.save();ctx.translate(x?size*2:0,y?size*2:0);ctx.scale(x?-1:1,y?-1:1);
        ctx.drawImage(images.materials,...rect,0,0,size,size);ctx.restore();
      }
      if(name==='water'){
        // A wrapped, offset second layer softens the mirror grid without adding
        // a new edge to the repeating texture or any per-frame composition cost.
        const overlay=make(size*2,size*2),o=overlay.getContext('2d');
        o.drawImage(image,0,0);
        ctx.save();ctx.globalAlpha=.38;ctx.translate(size*.73,size*.47);
        ctx.rotate(Math.PI/2);ctx.fillStyle=ctx.createPattern(overlay,'repeat');
        ctx.fillRect(-size*4,-size*4,size*8,size*8);ctx.restore();
        overlay.width=1;overlay.height=1;
      }
      tiles.set(key,image);return image;
    }
    const fill=(ctx,name,size)=>ctx.createPattern(tile(name,size),'repeat');
    const basin=data.waterPolygon||[
      [0,932],[180,780],[480,660],[850,596],[1160,568],[1536,552],
      [1910,568],[2280,596],[2600,660],[2892,780],[3072,932],
      [3072,1700],[2930,1850],[2640,1930],[2250,1976],[1776,1990],
      [1536,1990],[1296,1990],[850,1976],[432,1930],[142,1850],[0,1700]
    ];
    // Everything outside the pool is the stationary foundation beneath arcades.
    g.fillStyle=fill(g,'approach',420);g.fillRect(0,0,width,height);
    polygon(g,basin);g.fillStyle=fill(g,'water',420);g.fill();
    mask.fillStyle='#fff';polygon(mask,basin);mask.fill();

    // Remove all dry surfaces, including the visible vertical stone face, from
    // the animated-water mask. Overlapping floor shapes are unioned, never XOR.
    mask.globalCompositeOperation='destination-out';
    ellipse(mask,arena);mask.fill();
    // The coping extends outside the walkable ellipse; exclude its 17px stroke
    // plus antialiasing so moving water cannot paint over the dry outer edge.
    mask.lineWidth=20;mask.stroke();
    ellipse(mask,arena,arena.rimDepth);mask.fill();
    mask.fillRect(arena.cx-arena.rx,arena.cy,arena.rx*2,arena.rimDepth);
    for(const r of [...data.bridges,...data.entryPads])mask.fillRect(r.x-2,r.y-2,r.w+4,r.h+4);
    mask.globalCompositeOperation='source-over';

    // Stationary raised stone face. Its submerged contact shadow is composed
    // after the animated water texture, so that opaque pass cannot erase it.
    g.beginPath();g.moveTo(arena.cx-arena.rx,arena.cy);
    g.lineTo(arena.cx-arena.rx,arena.cy+arena.rimDepth);
    g.ellipse(arena.cx,arena.cy+arena.rimDepth,arena.rx,arena.ry,0,Math.PI,0,true);
    g.lineTo(arena.cx+arena.rx,arena.cy);
    g.ellipse(arena.cx,arena.cy,arena.rx,arena.ry,0,0,Math.PI,false);g.closePath();
    g.fillStyle=fill(g,'wall',240);g.fill();
    g.save();g.clip();
    const faceShade=g.createLinearGradient(0,arena.cy,0,arena.cy+arena.ry+arena.rimDepth);
    faceShade.addColorStop(0,'rgba(92,50,20,.05)');faceShade.addColorStop(1,'rgba(78,43,17,.22)');
    g.fillStyle=faceShade;g.fillRect(0,0,width,height);g.restore();

    ellipse(g,arena);g.fillStyle=fill(g,'arena',520);g.fill();
    g.save();g.clip();
    const sun=g.createLinearGradient(arena.cx-arena.rx,arena.cy-arena.ry,arena.cx+arena.rx,arena.cy+arena.ry);
    sun.addColorStop(0,'rgba(255,247,215,.13)');sun.addColorStop(1,'rgba(103,69,30,.04)');
    g.fillStyle=sun;g.fillRect(0,0,width,height);g.restore();
    ellipse(g,arena);g.lineWidth=17;g.strokeStyle='#d9a866';g.stroke();
    ellipse(g,{...arena,rx:arena.rx-11,ry:arena.ry-7});g.lineWidth=4;g.strokeStyle='#ffe0a2';g.stroke();
    ellipse(g,{...arena,rx:arena.rx-67,ry:arena.ry-42});g.lineWidth=4;g.strokeStyle='rgba(255,244,211,.8)';g.stroke();
    // Coping joints sit only around the rim, keeping the central fighting floor calm.
    g.strokeStyle='rgba(122,80,38,.30)';g.lineWidth=1.5;
    for(let i=0;i<96;i++){
      const angle=i*TAU/96,c=Math.cos(angle),s=Math.sin(angle);
      g.beginPath();g.moveTo(arena.cx+c*(arena.rx-12),arena.cy+s*(arena.ry-8));
      g.lineTo(arena.cx+c*(arena.rx+5),arena.cy+s*(arena.ry+4));g.stroke();
    }
    for(const r of data.entryPads){
      g.fillStyle=fill(g,'approach',420);g.fillRect(r.x,r.y,r.w,r.h);
    }
    for(const r of data.bridges){
      const vertical=r.id==='north'||r.id==='south';
      const entry=data.atlas[vertical?'bridgeVertical':'bridgeHorizontal'];
      g.save();g.beginPath();g.rect(r.x,r.y,r.w,r.h);g.clip();
      g.fillStyle=fill(g,'grate',160);g.fillRect(r.x,r.y,r.w,r.h);
      g.drawImage(images[entry.sheet],...entry.rect,r.x,r.y,r.w,r.h);g.restore();
    }
    const waterTile=tile('water',420);
    for(const image of tiles.values())if(image!==waterTile){image.width=1;image.height=1;}
    return {ground,waterMask,waterTile};
  }
  return {build};
});
