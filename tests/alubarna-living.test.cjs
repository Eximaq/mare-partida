'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=path.resolve(__dirname,'..'),L=require('../alubarna-city-map-data.js'),S=L.source;
const D=fs.existsSync(path.join(base,'alubarna-living-data.js'))?require('../alubarna-living-data.js'):{};
const W=fs.existsSync(path.join(base,'alubarna-living-world.js'))?require('../alubarna-living-world.js'):{};
const signature=p=>JSON.stringify([p.x,p.y,p.w,p.h]);
// Regressions: omitted collision feet, decorative blockers, opaque gate opening,
// an environment jump after pause, and a moving stone floor.
test('cada base física existente recebe representação visual sem mudar o contrato',()=>{
  assert.equal(typeof D.objects,'function','novo cenário modular deve existir');
  const before=JSON.stringify(S),objects=D.objects(S);
  for(const original of S.props){const visuals=objects.filter(p=>p.sourceId===original.id);assert(visuals.length,original.id);
    assert.deepEqual(visuals.flatMap(p=>p.feet).map(signature).sort(),original.feet.map(signature).sort(),original.id+' bases ausentes ou extras');}
  assert.equal(JSON.stringify(S),before,'dados autoritativos não podem ser alterados');
});
test('decorações volumosas novas ficam fora do piso e não escondem metas',()=>{
  assert.equal(typeof D.objects,'function');
  const objects=D.objects(S),targets=[S.spawn,S.returnPoint,...S.goals,...Object.values(S.slots)];
  for(const p of objects.filter(p=>!p.sourceId&&!p.low)){
    assert.equal(D.onFloor(S,p.cx,p.base),false,p.id+' na rota jogável');
    for(const q of targets)assert(!(q.x>p.x&&q.x<p.x+p.w&&q.y>p.y&&q.y<p.base&&q.y<p.base+2),p.id+' encobre '+(q.id||'encontro'));
  }
});
let fixturePromise;
async function fixture(){
  assert.equal(typeof W.create,'function','renderer deve permitir validação Canvas isolada');
  if(fixturePromise)return fixturePromise;
  fixturePromise=(async()=>{
    const cv=require('@napi-rs/canvas'),materials=cv.createCanvas(768,512),sheet=cv.createCanvas(512,512);
    const c=materials.getContext('2d');c.fillStyle='#c8ab7a';c.fillRect(0,0,768,512);
    const sc=sheet.getContext('2d');sc.fillStyle='#c99552';sc.fillRect(0,0,512,512);
    const kinds=['palace','clockTower','gateArch','minaret','houseDome','houseFlat','wall','datePalm','fanPalm','oleander','agave','desertGrass','terracottaPlant','bazaarStall','pottery','royalBanner','brazier','waterCistern','produceCart'];
    const frames=Object.fromEntries(kinds.map(kind=>[kind,{sheet:'art',rect:[0,0,512,512]}]));
    const renderer=W.create({atlas:{sheets:{materials:'unused.png',art:'unused.png'},frames},images:{materials,art:sheet},createCanvas:cv.createCanvas,Image:cv.Image,source:S,document:{hidden:false}});
    await renderer.prepare();return{renderer,cv};
  })();return fixturePromise;
}
test('o novo arco preserva abertura transparente e os dois pilares opacos',async()=>{
  const {renderer,cv}=await fixture(),p=renderer.props().find(p=>p.sourceId==='alubarna-city-south-arch');
  const canvas=cv.createCanvas(3072,2304),c=canvas.getContext('2d');renderer.prop(c,p,0,false);
  const at=(x,y)=>c.getImageData(Math.round(x),Math.round(y),1,1).data[3];
  assert.equal(at(1536,1856),0,'corredor sob o arco deve continuar visível');
  for(const foot of p.feet)assert(at(foot.x+foot.w*.5,foot.y+foot.h*.7)>230,'pilar sem representação');
});
test('o ambiente congela a pose e retoma sem recuperar o tempo pausado',async()=>{
  const {renderer,cv}=await fixture(),c=cv.createCanvas(100,100).getContext('2d'),camera={x:1500,y:1100,width:100,height:100};
  renderer.ground(c,camera,100,100,0,false);renderer.ground(c,camera,100,100,1,false);assert.equal(renderer.snapshot().ambientTime,1);
  renderer.ground(c,camera,100,100,8,true);assert.equal(renderer.snapshot().ambientTime,1);
  renderer.ground(c,camera,100,100,12,false);assert.equal(renderer.snapshot().ambientTime,1);
  renderer.ground(c,camera,100,100,13,false);assert.equal(renderer.snapshot().ambientTime,2);
});
test('o pavimento permanece estático enquanto o relógio ambiental avança',async()=>{
  const {renderer,cv}=await fixture(),canvas=cv.createCanvas(140,140),c=canvas.getContext('2d'),camera={x:1466,y:1090,width:140,height:140};
  c.translate(-camera.x,-camera.y);renderer.ground(c,camera,140,140,20,false);const first=Buffer.from(c.getImageData(0,0,140,140).data);
  renderer.ground(c,camera,140,140,24,false);assert.deepEqual(Buffer.from(c.getImageData(0,0,140,140).data),first);
});
test('recortes reais mantêm os pés visuais na base e o centro no suporte físico',()=>{
  assert.equal(typeof D.objects,'function');
  const atlas=JSON.parse(fs.readFileSync(path.join(base,'assets/alubarna-city/modular-hd/atlas.json'),'utf8'));
  for(const p of D.objects(S,atlas.frames)){
    assert(Math.abs(p.y+p.h-p.base)<.01,p.id+' termina fora da base');
    assert(Math.abs(p.x+p.w/2-p.cx)<.01,p.id+' desloca do centro físico');
  }
});
test('o arco preserva os mesmos pixels ao recortar a câmera mobile',async()=>{
  const {renderer,cv}=await fixture(),p=renderer.props().find(p=>p.sourceId==='alubarna-city-south-arch');
  function render(view){const canvas=cv.createCanvas(view.width,view.height),c=canvas.getContext('2d');c.translate(-view.x,-view.y);renderer.ground(c,view,view.width,view.height,30,true);c.clearRect(view.x,view.y,view.width,view.height);renderer.prop(c,p,30,true);return c;}
  const whole=render({x:0,y:0,width:3072,height:2304}),view={x:1339,y:1430,width:393,height:852},crop=render(view);
  const a=crop.getImageData(0,0,view.width,view.height).data,b=whole.getImageData(view.x,view.y,view.width,view.height).data;let changed=0;
  for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])changed++;
  assert.equal(changed,0,'a câmera não pode alterar a máscara do arco');
});
