'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const file=path.resolve(__dirname,'../camera-profile.js');
const C=fs.existsSync(file)?require(file):null;
const map=Object.freeze({width:3072,height:2304});
const viewport=Object.freeze({width:960,height:570});
const near=(actual,want,label)=>assert(Math.abs(actual-want)<1e-8,label+': '+actual+' ≠ '+want);
function profile(){assert(C&&typeof C.update==='function'&&typeof C.changeZoom==='function'&&typeof C.fitOverview==='function','Perfil de câmera da prévia ainda não implementado');return C;}

// A wrong default zoom changes both the visible world and the apparent player size.
test('exploração começa em escala 1:1 de CSS para mundo no desktop e no celular',()=>{
  const camera=profile();
  const focus=Object.freeze({x:1536,y:1808});
  for(const [view,want]of [
    [{width:1440,height:900},{x:816,y:1358,width:1440,height:900}],
    [{width:390,height:844},{x:1341,y:1386,width:390,height:844}]
  ]){
    const actual=camera.update({x:0,y:0},focus,map,view,{snap:true});
    assert.equal(actual.zoom,1);
    for(const key of ['x','y','width','height'])near(actual[key],want[key],key);
  }
  assert.deepEqual(focus,{x:1536,y:1808},'A câmera não altera a âncora dos pés');
});

// Multiplicative stepping, floating point drift or missing clamps break this sequence.
test('zoom manual avança em cinco pontos percentuais e para em 90% e 110%',()=>{
  const camera=profile();let zoom=1;
  for(const want of [1.05,1.1,1.1,1.1]){zoom=camera.changeZoom(zoom,1);assert.equal(zoom,want);}
  for(const want of [1.05,1,.95,.9,.9,.9]){zoom=camera.changeZoom(zoom,-1);assert.equal(zoom,want);}
  const actual=camera.update({x:0,y:0},{x:1536,y:1152},map,{width:1440,height:900},{zoom:.9,snap:true});
  near(actual.width,1600,'Largura do mundo em 90%');near(actual.height,1000,'Altura do mundo em 90%');
});

// The real game's caller rounds CSS/zoom before Camera.update; retaining fractions shifts its edge clamp.
test('viewport em zoom fracionário arredonda o tamanho do mundo como o jogo real',()=>{
  const actual=profile().update({x:0,y:0},{x:1536,y:1152},map,{width:1441,height:901},{zoom:.95,snap:true});
  assert.equal(actual.width,1517);assert.equal(actual.height,948);
  near(actual.x,777.5,'Centro horizontal com largura arredondada');near(actual.y,678,'Centro vertical com altura arredondada');
  const edge=profile().update(actual,{x:3062,y:2294},map,{width:1441,height:901},{zoom:.95,snap:true});
  near(edge.x,1555,'Limite leste com largura arredondada');near(edge.y,1356,'Limite sul com altura arredondada');
});

// Bounds must apply to the viewport rectangle, not only to the player's coordinates.
test('câmera centraliza os pés e respeita todas as bordas do retângulo',()=>{
  const camera=profile();
  for(const [focus,want]of [
    [{x:1536,y:1152},{x:1056,y:867}],
    [{x:10,y:10},{x:0,y:0}],
    [{x:3062,y:10},{x:2112,y:0}],
    [{x:10,y:2294},{x:0,y:1734}],
    [{x:3062,y:2294},{x:2112,y:1734}]
  ]){
    const actual=camera.update({x:1000,y:700},focus,map,viewport,{snap:true});
    near(actual.x,want.x,'x');near(actual.y,want.y,'y');
  }
});

// A viewport larger than the finite map must be centered, never clamped with inverted bounds.
test('viewport maior que o mapa centraliza os limites finitos sem esticar o mundo',()=>{
  const actual=profile().update({x:0,y:0},{x:1536,y:1808},map,{width:4000,height:2800},{snap:true});
  near(actual.x,-464,'x centralizado');near(actual.y,-248,'y centralizado');
  assert.equal(actual.width,4000);assert.equal(actual.height,2800);assert.equal(actual.zoom,1);
});

// Literal values were independently derived from the game's exponential factor 9 at 1/60 s.
test('acompanhamento usa a mesma interpolação exponencial de GameCamera',()=>{
  const camera=profile(),focus={x:1700,y:1185},previous={x:1000,y:700};
  const actual=camera.update(previous,focus,map,viewport,{dt:1/60});
  near(actual.x,1030.6442451864873,'x interpolado');near(actual.y,727.8584047149885,'y interpolado');
  const half=camera.update(previous,focus,map,viewport,{dt:1/120});
  const twice=camera.update(half,focus,map,viewport,{dt:1/120});
  near(twice.x,actual.x,'Independência da frequência em x');near(twice.y,actual.y,'Independência da frequência em y');
  assert.deepEqual(previous,{x:1000,y:700},'A atualização pura não modifica o frame anterior');
});

// Slow interpolation after a teleport must not leave the player outside the visible frame.
test('mudança brusca de foco mantém os pés visíveis imediatamente',()=>{
  const actual=profile().update({x:0,y:0},{x:2500,y:1800},map,viewport,{dt:1/60});
  near(actual.x,2020,'x após salto de foco');near(actual.y,1515,'y após salto de foco');
});

// DPR belongs to the backing canvas, and overview must remain an explicit separate fit.
test('DPR não altera o enquadramento e visão geral é uma escolha separada',()=>{
  const camera=profile(),focus={x:1536,y:1152};
  const css={width:1440,height:900};
  const one=camera.update({x:0,y:0},focus,map,{...css,dpr:1},{snap:true});
  const two=camera.update({x:0,y:0},focus,map,{...css,dpr:2},{snap:true});
  assert.deepEqual(two,one);
  const overview=camera.fitOverview(map,css);
  assert(overview.zoom<.9,'Visão geral pode usar uma escala menor que o zoom manual');
  assert(overview.x<0&&overview.y<0,'Visão geral preserva uma margem externa');
  assert(overview.x+overview.width>3072&&overview.y+overview.height>2304);
  assert.equal(camera.update(one,focus,map,css,{snap:true}).zoom,1,'O fit não modifica o zoom normal');
});
