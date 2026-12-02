'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createCanvas}=require('@napi-rs/canvas');
global.MareMapExportData={};
const dataFile=path.join(__dirname,'../boss-arena-living-data.js'),terrainFile=path.join(__dirname,'../boss-arena-living-terrain.js');
const D=fs.existsSync(dataFile)?require(dataFile):null,T=fs.existsSync(terrainFile)?require(terrainFile):null;
let scene;
function setup(){
 assert.equal(typeof T?.build,'function','renderer modular de terreno disponível');assert(D,'dados visuais disponíveis');
 if(scene)return scene;
 const atlas=createCanvas(1536,1024),c=atlas.getContext('2d'),colors=['#b7ad91','#687c84','#184d67','#4b555c','#b8b194','#8b8e80'];
 colors.forEach((color,i)=>{c.fillStyle=color;c.fillRect((i%3)*512,Math.floor(i/3)*512,512,512)});
 scene=T.build(D,{materials:atlas},createCanvas);return scene;
}
const alpha=(canvas,x,y)=>canvas.getContext('2d').getImageData(x,y,1,1).data[3];

// Even-odd clipping would turn the overlap of the arena and southern approach into water.
test('água animada exclui a união dos pisos, inclusive a sobreposição sul',()=>{
 const s=setup();
 for(const [x,y]of [[1536,1152],[1536,1824],[1536,640],[1536,1920],[1536,2150]]){
  assert.equal(alpha(s.waterMask,x,y),0,'máscara protege piso '+x+','+y);
  assert.equal(alpha(s.water,x,y),0,'água não é pintada sobre piso '+x+','+y);
 }
 assert(alpha(s.waterMask,100,1000)>240,'mar oeste visível');assert(alpha(s.water,2900,1000)>240,'mar leste visível');
});

// All cached layers must agree in world space or camera clipping misaligns the foam.
test('terreno e máscaras compartilham dimensões e espuma só acompanha limites externos',()=>{
 const s=setup();for(const key of ['ground','water','waterMask']){assert(s[key],key+' exportado');assert.equal(s[key].width,3072);assert.equal(s[key].height,2304);}
 assert(Array.isArray(s.shore?.segments)&&s.shore.segments.length>20,'costa externa amostrada');
 for(const seg of s.shore.segments){assert(Number.isFinite(seg.ax+seg.ay+seg.bx+seg.by+seg.nx+seg.ny));assert(Math.abs(Math.hypot(seg.nx,seg.ny)-1)<1e-6,'normal unitária');}
 assert(!s.shore.segments.some(s=>s.ay>1870&&s.ay<1980&&s.ax>1200&&s.ax<1870),'sobreposição interna não cria espuma no centro do acesso');
});

test('apoios físicos têm pedra opaca sob as bordas transparentes dos sprites',()=>{
 const s=setup();
 for(const p of D.objects.filter(p=>p.ground)){
  const r=p.ground;assert.equal(alpha(s.ground,Math.floor(r.x+r.w/2),Math.floor(r.y+r.h/2)),255,'apoio sólido de '+p.id);
 }
});
