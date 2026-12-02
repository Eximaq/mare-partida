/* Modular prison masonry, cached once at native world resolution. */
'use strict';
((root)=>{
  const ellipse=(c,x,y,rx,ry,color)=>{c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();};
  function material(c,images,frames,key,size,make){
    const f=frames[key],im=images[f?.sheet];
    if(!f||!im)throw new Error('Material de Impel Down ausente: '+key);
    // Mirrored edge pairs remove seams while retaining the authored material pixels.
    const tile=make(size*2,size*2),t=tile.getContext('2d');
    t.imageSmoothingEnabled=true;t.imageSmoothingQuality='high';
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){
      t.save();t.translate(x?size*2:0,y?size*2:0);t.scale(x?-1:1,y?-1:1);
      t.drawImage(im,...f.rect,0,0,size,size);t.restore();
    }
    return c.createPattern(tile,'repeat');
  }
  function build(source,images,frames,make){
    const D=root.MareImpelLivingData;
    const ground=make(source.map.width,source.map.height),c=ground.getContext('2d');
    const f=source.floor,{width,height}=source.map;
    const materials={floor:material(c,images,frames,'floor',288,make),wall:material(c,images,frames,'wall',312,make),trim:material(c,images,frames,'trim',176,make),water:material(c,images,frames,'water',160,make)};
    c.fillStyle='#101923';c.fillRect(0,0,width,height);
    c.fillStyle=materials.wall;c.fillRect(0,0,width,height);
    c.fillStyle='#10192366';c.fillRect(0,0,width,132);
    // Cold upper masonry remains behind the cell fronts; the gateway is independent.
    c.fillStyle=materials.trim;c.fillRect(0,86,width,38);
    c.fillStyle='#0d1726aa';c.fillRect(0,124,width,17);
    c.fillStyle='#a5b3b433';c.fillRect(0,87,width,3);
    c.fillStyle='#0b121b66';c.fillRect(0,141,256,991);c.fillRect(1920,141,256,991);
    // Fine recessed blocks on the side wall faces tie the separately drawn pillars together.
    c.strokeStyle='#0b142866';c.lineWidth=2;
    for(let y=142;y<height;y+=62){
      c.beginPath();c.moveTo(0,y);c.lineTo(252,y);c.moveTo(1924,y);c.lineTo(width,y);c.stroke();
    }
    c.fillStyle='#0a1420';c.fillRect(f.x-10,f.y-8,f.w+20,f.h+24);
    c.fillStyle=materials.floor;c.fillRect(f.x,f.y,f.w,f.h);
    // A broad, quiet center and a subtle border: no fake holes in the combat lane.
    const wash=c.createLinearGradient(0,f.y,0,f.y+f.h);
    wash.addColorStop(0,'#1d2b3c4d');wash.addColorStop(.2,'#2434420a');wash.addColorStop(.8,'#182e3c0a');wash.addColorStop(1,'#101b2633');
    c.fillStyle=wash;c.fillRect(f.x,f.y,f.w,f.h);
    c.strokeStyle='#adc1c12c';c.lineWidth=2;c.strokeRect(f.x+28,f.y+31,f.w-56,f.h-59);
    c.strokeStyle='#10213266';c.lineWidth=6;c.strokeRect(f.x+24,f.y+27,f.w-48,f.h-51);
    // Shadow of the north wall is confined to the first rows of stone.
    const shade=c.createLinearGradient(0,456,0,554);shade.addColorStop(0,'#0b1429a8');shade.addColorStop(1,'#0b142900');
    c.fillStyle=shade;c.fillRect(f.x,456,f.w,98);
    const side=c.createLinearGradient(f.x,0,f.x+75,0);side.addColorStop(0,'#0a152376');side.addColorStop(1,'#0a152300');
    c.fillStyle=side;c.fillRect(f.x,f.y,75,f.h);
    c.save();c.translate(width,0);c.scale(-1,1);c.fillStyle=side;c.fillRect(f.x,f.y,75,f.h);c.restore();
    c.fillStyle=materials.trim;c.fillRect(0,1132,width,212);
    c.fillStyle='#0b14234f';c.fillRect(0,1268,width,76);
    c.fillStyle='#91b6c22e';c.fillRect(256,1132,1664,3);
    for(const channel of D.channels){
      c.fillStyle='#080e19';c.fillRect(channel.x-7,channel.y-8,channel.w+14,channel.h+16);
      c.fillStyle=materials.water;c.fillRect(channel.x,channel.y,channel.w,channel.h);
      c.strokeStyle='#8aa7af55';c.lineWidth=2;c.strokeRect(channel.x-2,channel.y-2,channel.w+4,channel.h+4);
      c.fillStyle='#10273666';c.fillRect(channel.x,channel.y,channel.w,channel.h);
    }
    for(const p of D.puddles){
      c.save();c.translate(p.x,p.y);c.rotate(p.x<1000?-.09:.08);
      ellipse(c,0,0,p.rx+5,p.ry+3,'#1c293b3b');
      ellipse(c,0,0,p.rx,p.ry,'#203a48a8');
      ellipse(c,-2,-2,p.rx*.72,p.ry*.59,'#527a833b');
      c.restore();
    }
    return {ground,materials};
  }
  const api={build};root.MareImpelLivingTerrain=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
