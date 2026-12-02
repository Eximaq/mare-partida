'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createCanvas}=require('@napi-rs/canvas');
const moduleAt=name=>{const file=path.join(__dirname,'..',name+'.js');return fs.existsSync(file)?require(file):null;};
const T=moduleAt('terrain'),A=moduleAt('ambient');
const fixture=()=>({width:512,height:384,walkableAreas:[[[8,8],[504,8],[504,376],[8,376]]],waterAreas:[[[80,90],[182,80],[205,125],[180,172],[94,165],[67,126]]],solidAreas:[],roads:[],plazas:[],dunes:[],objects:[]});
const pixel=(canvas,x,y)=>Array.from(canvas.getContext('2d').getImageData(x,y,1,1).data);

// A misplaced water mask would animate or tint the traversable desert floor.
test('o oásis acompanha o polígono de água e deixa a areia fora da camada animável',()=>{
  assert.equal(typeof T?.build,'function','falta o terreno modular');
  const m=fixture(),scene=T.build(m,null,createCanvas);
  assert(scene.waterAt(130,125));
  assert(!scene.waterAt(260,125));
  assert(!scene.waterAt(-1,120));
  assert.equal(pixel(scene.water,260,125)[3],0);
  assert(pixel(scene.water,130,125)[3]>240);
  assert.equal(pixel(scene.waterMask,260,125)[3],0);
  assert(pixel(scene.waterMask,130,125)[3]>240);
});

// A backdrop that ignores authored path data would leave a moved road painted in place.
test('alterar a rota da caravana move o material de trilha sem trocar o mapa inteiro',()=>{
  assert.equal(typeof T?.build,'function','falta a composição de materiais');
  const a=fixture(),b=fixture();
  a.roads=[{width:44,points:[[255,240],[455,240]]}];
  b.roads=[{width:44,points:[[255,315],[455,315]]}];
  const ga=T.build(a,null,createCanvas).ground,gb=T.build(b,null,createCanvas).ground;
  assert.notDeepEqual(pixel(ga,350,240),pixel(gb,350,240));
  assert.notDeepEqual(pixel(ga,350,315),pixel(gb,350,315));
  assert.deepEqual(pixel(ga,350,55),pixel(gb,350,55),'solo afastado não deve variar ao reconstruir');
});

// Sampling host time while paused must not move foliage or fast-forward on resume.
test('pausa conserva a pose e a retomada descarta o intervalo parado',()=>{
  assert.equal(typeof A?.createClock,'function','falta o relógio de movimento ambiental');
  const clock=A.createClock();
  assert.equal(clock.sample(10),10);
  assert.equal(clock.sample(12),12);
  assert.equal(clock.sample(20,true),12);
  assert.equal(clock.sample(500,true),12);
  assert.equal(clock.sample(501,false),12);
  assert.equal(clock.sample(502,false),13);
  assert.equal(clock.sample(NaN),13);
});

// Moving the root or using huge canopy displacement makes objects slide over their contacts.
test('o vento mantém raízes imóveis e move as copas em amplitudes suaves',()=>{
  assert.equal(typeof A?.foliageOffset,'function','falta a deformação ancorada');
  const p={id:'palm-test',kind:'palmA',x:100,y:20,w:110,h:190,base:210};
  let min=Infinity,max=-Infinity;
  for(let i=0;i<180;i++){
    const time=i/12,shift=A.foliageOffset(p,0,time);
    assert(Number.isFinite(shift));assert(Math.abs(shift)<=10);
    min=Math.min(min,shift);max=Math.max(max,shift);
    for(const y of [.85,.9,1])assert.equal(A.foliageOffset(p,y,time),0);
  }
  assert(max-min>1,'a copa deve efetivamente balançar');
});

// A missing water clip is detectable as changed pixels on the neighbouring sand.
test('ondulações mudam a água mas não pintam sobre areia adjacente',()=>{
  assert.equal(typeof T?.build,'function');assert.equal(typeof A?.water,'function');
  const m=fixture(),scene=T.build(m,null,createCanvas);
  const a=createCanvas(512,384),b=createCanvas(512,384),camera={x:0,y:0,width:512,height:384};
  a.getContext('2d').drawImage(scene.ground,0,0);b.getContext('2d').drawImage(scene.ground,0,0);
  A.water(a.getContext('2d'),scene,.5,camera,true);A.water(b.getContext('2d'),scene,2.8,camera,true);
  const da=a.getContext('2d').getImageData(0,0,512,384).data,db=b.getContext('2d').getImageData(0,0,512,384).data;
  let waterChanges=0,landChanges=0;
  for(let y=0;y<384;y++)for(let x=0;x<512;x++){
    const i=(y*512+x)*4,changed=da[i]!==db[i]||da[i+1]!==db[i+1]||da[i+2]!==db[i+2];
    if(!changed)continue;
    if(x>=220||y>=195||x<45||y<60)landChanges++;
    else waterChanges++;
  }
  assert(waterChanges>20,'ondas precisam ser visíveis dentro do oásis');
  assert.equal(landChanges,0,'ondulação vazou da máscara do oásis');
});

// Sprite slicing must anchor actual root pixels, not just an offset helper.
test('o desenho animado da vegetação preserva os pixels do pé',()=>{
  assert.equal(typeof A?.drawSprite,'function');
  const sprite=createCanvas(60,120),sc=sprite.getContext('2d');
  sc.fillStyle='#44774a';sc.fillRect(2,0,56,75);sc.fillStyle='#8b5835';sc.fillRect(24,55,12,65);
  const p={id:'anchored-palm',kind:'palmA',x:30,y:10,w:60,h:120,base:130,wind:{amplitude:5}};
  const a=createCanvas(128,160),b=createCanvas(128,160);
  A.drawSprite(a.getContext('2d'),sprite,p,.4,true);A.drawSprite(b.getContext('2d'),sprite,p,3.8,true);
  assert.deepEqual(Buffer.from(a.getContext('2d').getImageData(0,113,128,47).data),Buffer.from(b.getContext('2d').getImageData(0,113,128,47).data));
  assert.notDeepEqual(Buffer.from(a.getContext('2d').getImageData(0,0,128,90).data),Buffer.from(b.getContext('2d').getImageData(0,0,128,90).data));
});

// A cloth wind flag must never bend the rigid support posts with the canvas roof.
test('o abrigo move o tecido sem deformar seus postes',()=>{
  const sprite=createCanvas(120,120),c=sprite.getContext('2d');
  c.fillStyle='#a97642';c.fillRect(2,0,7,120);c.fillRect(111,0,7,120);
  c.fillStyle='#bd6247';c.fillRect(12,10,96,45);
  const p={id:'shade',kind:'pavilion',x:10,y:10,w:120,h:120,base:130,wind:'cloth',cloth:{x:.1,y:.08,w:.8,h:.38,anchor:'top'}};
  const a=createCanvas(144,144),b=createCanvas(144,144);
  A.drawSprite(a.getContext('2d'),sprite,p,.3);A.drawSprite(b.getContext('2d'),sprite,p,2.9);
  assert.deepEqual(Buffer.from(a.getContext('2d').getImageData(10,10,10,120).data),Buffer.from(b.getContext('2d').getImageData(10,10,10,120).data));
});

// Turning the local brazier off must actually suppress its flame, not just change dialogue.
test('o braseiro pode apagar a chama local sem alterar a base',()=>{
  const sprite=createCanvas(80,60),c=sprite.getContext('2d');c.fillStyle='#795c3b';c.fillRect(0,0,80,60);
  const p={id:'brazier',kind:'brazier',animation:'fire',x:20,y:40,w:80,h:60,base:100};
  const a=createCanvas(128,128),b=createCanvas(128,128);
  A.drawSprite(a.getContext('2d'),sprite,p,1.2);A.drawSprite(b.getContext('2d'),sprite,{...p,active:false},1.2);
  assert.notDeepEqual(Buffer.from(a.getContext('2d').getImageData(30,10,70,60).data),Buffer.from(b.getContext('2d').getImageData(30,10,70,60).data));
  assert.deepEqual(pixel(a,60,95),pixel(b,60,95));
});
