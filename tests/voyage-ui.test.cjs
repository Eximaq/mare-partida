
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const U=require('../voyage-ui.js'),A=require('../archipelago.js'),P=require('../prison-system.js');
const B=require('../monster-behavior.js'),M=require('../monster-catalog.js');
const root=path.join(__dirname,'..');
test('all canonical destinations expose their supplied art, identifiers, labels and levels',()=>{
 assert.equal(A.islands.length,37);assert.equal(A.regions.length,7);const images=new Set();
 for(const r of A.regions){
  const islands=A.list(r.id),ui=U.voyage({region:r,regions:A.regions,islands,selected:null,game:{area:'beach'},scene:'lobby',canTravel:false});
  for(const i of islands){assert(ui.body.includes('data-island="'+i.id+'"'));assert(ui.body.includes(i.name));assert(fs.existsSync(path.join(root,i.thumbnail||'assets/ui/voyage-hd/'+i.id+'.png')));images.add(i.id);}
  assert(!ui.body.includes('Oásis Yuba'));assert(!ui.body.includes('data-travel-island='));
 }
 assert.equal(images.size,37);assert.equal(U.range([8,8]),'8');assert.equal(U.range([1,5]),'1–5');
});
test('every fixed monster type on the 37 maps has a distinct lightweight banner and authentic level',()=>{
 const covered=new Set();
 for(const i of A.islands){
  const region=A.regions.find(r=>r.id===i.region);
  const ui=U.voyage({region,regions:A.regions,islands:A.list(i.region),selected:i,game:{area:'beach'},canTravel:false});
  assert(ui.body.includes('data-travel-island="'+i.id+'" disabled')||/data-travel-island="[^"]+"[^>]* disabled/.test(ui.body));
  const expected=[...new Set(B.slots(i.area).map(({type})=>type==='boss'?'cesar':type))];
  const rendered=[...ui.body.matchAll(/data-monster-id="([^"]+)">\s*<img src="([^"]+)"[^>]+data-voyage-portrait>\s*<div[^>]+><strong>(.*?)<\/strong><span[^>]+>Nv\. (\d+)/g)];
  assert(expected.length,i.id);
  assert.deepEqual(rendered.map(row=>row[1]),expected,i.id);
  for(const [,id,asset,name,level] of rendered){
   assert.equal(name,M[id].name);
   assert.equal(Number(level),M[id].level);
   const file=fs.readFileSync(path.join(root,asset));
   assert.equal(file.subarray(8,12).toString(),'WEBP');
   assert(file.length>1000&&file.length<65_000,asset);
   covered.add(id);
  }
  assert.doesNotMatch(ui.body,/>Patrulha<|data-expedition-monster=/);
  assert(!ui.body.includes('src="assets/monsters/'));
  assert(ui.body.includes('Drops possíveis'));
  assert(ui.body.includes('<dt>Entrada</dt>'));
  assert(!ui.body.includes('Não estimada'));
  assert(ui.body.includes('voyage-detail-scroll'));
 }
 assert.equal(covered.size,41);
});
test('the seven illustrated regional tabs distinguish level gates from inspection',()=>{
 const region=A.regions[0],props={region,regions:A.regions,islands:A.list(region.id),selected:null};
 const low=U.voyage({...props,game:{level:1}}).tabs;
 const high=U.voyage({...props,game:{level:180}}).tabs;
 for(const r of A.regions){
  const image='assets/ui/voyage-hd/'+r.id+'-botao.webp';
  assert(fs.existsSync(path.join(root,image)));
  assert(low.includes('src="'+image+'"'));
  assert(low.includes('data-voyage-region="'+r.id+'" data-available="'+(r.id==='east-blue')+'"'));
  assert(high.includes('data-voyage-region="'+r.id+'" data-available="true"'));
 }
 assert.doesNotMatch(low,/<button [^>]* disabled/);
});
test('Conchas reports the supplied XP rate with contextual help and keeps the travel gate',()=>{
 const region=A.regions[0],islands=A.list(region.id),selected=islands.find(i=>i.id==='conchas');
 const props={region,regions:A.regions,islands,selected,game:{area:'beach'},canTravel:true};
 const reduced=U.voyage({...props,huntXpMultiplier:.5}).body;
 assert.match(reduced,/data-reduced="true"[^>]*>.*data-voyage-xp-help[^>]*metade.*<strong>50%<\/strong>/);
 assert.match(U.voyage({...props,huntXpMultiplier:1}).body,/data-reduced="false"[^>]*>.*<strong>100%<\/strong>/);
 assert.doesNotMatch(U.voyage({...props,canTravel:false,huntXpMultiplier:1}).body,/data-voyage-xp-help/);
 assert.match(reduced,/Fragmentos de Akuma<small>Rank E</);
 assert.match(U.voyage({...props,selected:A.get('dawn')}).body,/Fragmentos de Akuma<small>Rank E</);
 assert.match(U.voyage({...props,selected:A.get('loguetown')}).body,/Fragmentos de Akuma<small>Ranks E e D</);
 assert.match(U.voyage({...props,selected:A.get('enies-lobby-02')}).body,/Fragmentos de Akuma<small>Ranks E, D e C</);
});
test('prison describes the canonical floor and only opens a confirmed encounter',()=>{
 const game={impelDown:{cleared:4,claimed:[]}};
 const html=U.prison({system:P,game,floor:5,enemy:{floor:5}});
 assert.match(html,/data-expedition-monster="prison-5"/);
 assert(html.includes(P.enemyName(5)));
 assert.doesNotMatch(html,/data-prison-enter disabled/);
 assert.match(U.prison({system:P,game,floor:5,enemy:{floor:4}}),/data-prison-enter disabled/);
 assert(html.includes('data-prison-floor="100"'));
 assert(html.includes('data-prison-milestone="50"'));
 assert(!html.includes('Bananawani'));
 assert(html.includes('data-prison-milestone="100"'));
 assert.equal((html.match(/data-expedition-monster=/g)||[]).length,1);
 assert.doesNotMatch(html,/Inimigo do andar|Primeira conquista|Adversário preparado/);
 assert.match(html,/<details class="prison-rules"><summary>Regras da prisão/);
 assert(html.indexOf('Recompensas pendentes')<html.indexOf('Marcos de progressão'));
});
test('cleared floors can be inspected and grant outstanding rewards; locked floors stay unknown',()=>{
 const game={impelDown:{cleared:7,claimed:[5]}};
 const html=U.prison({system:P,game,floor:1,enemy:null});
 assert(html.includes(P.enemyName(1)));assert.match(html,/data-expedition-monster="prison-1"/);
 assert(/data-prison-enter disabled/.test(html));
 assert(html.includes('data-prison-claim="1"'));
 const locked=U.prison({system:P,game,floor:9,enemy:null});
 assert.match(locked,/Adversário desconhecido/);
 assert.doesNotMatch(locked,/data-expedition-monster=/);
 assert.match(locked,/data-prison-enter disabled/);
 const milestone=U.prison({system:P,game,floor:5,enemy:null});
 assert(milestone.includes('Recebida'));assert(!milestone.includes('data-prison-claim="5"'));
 game.impelDown.claimed=[];
 const pending=U.prison({system:P,game,floor:5,enemy:null});
 assert.match(pending,/<section class="prison-pending[\s\S]*?data-prison-claim="5"[\s\S]*?<\/section>/);
 assert.equal((pending.match(/data-prison-claim="5"/g)||[]).length,1);
 game.impelDown.claimed=[1,2,3,4,5,6,7];
 assert.doesNotMatch(U.prison({system:P,game,floor:5,enemy:null}),/id="prisonPending"/);
});
test('new runtime entrypoints are packaged and versioned in the static build',()=>{
 for(const file of ['voyage-ui.js','voyage-hd.css']){
  assert(fs.readFileSync(path.join(root,'index.html'),'utf8').includes(file));
  assert(fs.readFileSync(path.join(root,'tools/build_pages.py'),'utf8').includes("'"+file+"'"));
 }
});

test('the four new regions use one illustrated landscape for the map, all cards and destination details',()=>{
 for(const id of ['enies-lobby','thriller-bark','sabaody','marineford']){
  const region=A.regions.find(r=>r.id===id),islands=A.list(id),src='assets/ui/voyage-hd/'+id+'-hd.webp';
  assert(islands.length>0);
  const contents=fs.readFileSync(path.join(root,src));
  assert.equal(contents.subarray(8,12).toString(),'WEBP');
  for(const selected of islands){
   const ui=U.voyage({region,regions:A.regions,islands,selected,game:{area:'beach'},canTravel:false});
   assert(ui.body.includes("--voyage-regional-art:url('"+src+"')"));
   assert.equal(ui.body.split('src="'+src+'"').length-1,islands.length+1);
  }
 }
});
