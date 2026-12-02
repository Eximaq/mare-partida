'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.MareMapExportData={};
const source=require('../boss-arena-map-data.js');
const originalJSON=JSON.stringify(source.source),file=path.join(__dirname,'../boss-arena-living-data.js');
const D=fs.existsSync(file)?require(file):null;

// A visual rework must not change the shared geometry used by server and client.
test('boss living preserva piso, chegada, inimigo, recompensa e todos os dados autoritativos',()=>{
 assert(D,'dados visuais modulares disponíveis');
 assert.equal(D.mapId,'quest-dungeons');assert.equal(D.width,3072);assert.equal(D.height,2304);assert.equal(D.step,16);
 assert.deepEqual(D.walkableAreas,source.walkableAreas);
 assert.deepEqual(D.spawn,{x:1536,y:1824});assert.deepEqual(D.enemySpawn,{x:1536,y:1152});
 assert.equal(D.chest.id,'40420c70-1e86-493e-a829-79b42d260c18');assert.equal(D.chest.x,1536);assert.equal(D.chest.y,640);
 assert.equal(JSON.stringify(source.source),originalJSON,'carregar a arte não modifica mapa ou navegação');
});

// Mismatched contact bases make the new art disagree with existing collision and depth.
test('todos os onze objetos físicos mantêm IDs, bases e pés exatos',()=>{
 assert(D,'dados visuais modulares disponíveis');
 for(const old of source.props){
  const now=D.objects.find(o=>o.id===old.id);assert(now,old.id+' possui visual novo');
  assert.equal(now.base,old.base,old.id+' mantém profundidade');
  assert.deepEqual(now.feet,old.feet||[old.ground],old.id+' mantém colisão');
  assert.deepEqual(now.ground,old.ground,old.id+' mantém base');
  assert(D.atlas[now.kind],old.id+' usa asset novo declarado');
 }
});

// New embellishments cannot silently block or visually sit on the central fighting floor.
test('adornos novos mantêm contato fora do piso de combate',()=>{
 assert(D,'dados visuais modulares disponíveis');
 const sourceIDs=new Set(source.props.map(o=>o.id));
 function inside(x,y,poly){let n=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)n=!n;}return n;}
 for(const o of D.objects.filter(o=>!sourceIDs.has(o.id))){
  assert.deepEqual(o.feet,[],o.id+' é somente visual');assert(o.visualFoot,o.id+' tem contato auditável');
  const f=o.visualFoot;
  for(let y=f.y;y<=f.y+f.h;y+=Math.max(1,f.h/4))for(let x=f.x;x<=f.x+f.w;x+=Math.max(1,f.w/8))assert(!source.walkableAreas.some(p=>inside(x,y,p)),o.id+' não ocupa piso caminhável');
  assert(!(1536>o.x&&1536<o.x+o.w&&1152>o.y&&1152<o.y+o.h),o.id+' não encobre centro do chefe');
 }
});
