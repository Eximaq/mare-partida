'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('../world-system.js');
const {Navigation}=globalThis.MareWorld;
const source=path.join(__dirname,'../good-valley-map-data.js');
let data,navigation;
function scene(){
  assert(fs.existsSync(source),'Good Valley must provide the playable map geometry');
  data??=require(source);
  navigation??=new Navigation(data.map,16,10);
  return {data,nav:navigation};
}
const factions=['pirate','marine','revolutionary','government'];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

test('every faction arrives on its own clear base and invalid identities cannot select a base',()=>{
  const {data,nav}=scene();
  const points=factions.map(id=>{
    const spawn=data.spawnForFaction(id),base=data.bases.find(b=>b.id===id);
    assert(spawn&&base,id+' has its own arrival');
    assert(nav.walkable(spawn.x,spawn.y),id+' arrival is not inside scenery');
    assert(spawn.x>=base.plaza.x&&spawn.x<=base.plaza.x+base.plaza.w);
    assert(spawn.y>=base.plaza.y&&spawn.y<=base.plaza.y+base.plaza.h);
    for(const dx of [-72,0,72])for(const dy of [-72,0,72])
      assert(nav.walkable(spawn.x+dx,spawn.y+dy),id+' has room for a spawn formation');
    const copy=data.spawnForFaction(id);copy.x=0;
    assert.notEqual(data.spawnForFaction(id).x,0,'a visitor cannot mutate the shared arrival');
    return spawn;
  });
  assert(points[0].x<1920&&points[0].y<1536,'Pirates arrive northwest');
  assert(points[1].x>1920&&points[1].y<1536,'Marines arrive northeast');
  assert(points[2].x<1920&&points[2].y>1536,'Revolutionaries arrive southwest');
  assert(points[3].x>1920&&points[3].y>1536,'Government arrives southeast');
  for(const unknown of ['unknown','__proto__','constructor',null,undefined,{}])
    assert.equal(data.spawnForFaction(unknown),null,'unknown factions cannot inherit another base');
});

test('both exits of every base reach the neutral arena through the real navigation engine',()=>{
  const {data,nav}=scene(),center={x:1920,y:1536},lengths=[];
  for(const base of data.bases){
    assert(base.exits.length>=2,base.id+' needs an alternate exit');
    const first=base.exits[0],second=base.exits[1];
    assert(distance(first,second)>240,base.id+' exits must be meaningfully separated');
    for(const exit of base.exits){
      const route=[...nav.path(base.spawn,exit),...nav.path(exit,center)];
      assert(route.length>=2,base.id+' exit must reach the arena');
      const actor={...base.spawn};let budget=1200;
      while(route.length&&budget-->0)nav.follow(actor,route,160,.1);
      assert(budget>0,base.id+' route must not get stuck');
      assert(distance(actor,center)<1,base.id+' route reaches the arena');
    }
    const route=nav.path(base.spawn,center);assert(route.length);
    let prior=base.spawn,length=0;
    for(const p of route){length+=distance(prior,p);prior=p;}
    lengths.push(length);
  }
  assert(Math.max(...lengths)-Math.min(...lengths)<80,'terrain must not give one faction a long detour');
});

test('main approaches and flanking lanes retain broad walkable cross sections',()=>{
  const {data,nav}=scene();
  assert(data.layout.paths.some(p=>p.role==='flank'),'a route around the arena must exist');
  for(const lane of data.layout.paths){
    const half=lane.role==='main'?140:100;
    for(let k=1;k<lane.points.length;k++){
      const a=lane.points[k-1],b=lane.points[k],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
      for(let i=0;i<=Math.ceil(length/32);i++){
        const t=Math.min(1,i*32/length),x=a[0]+dx*t,y=a[1]+dy*t;
        for(const offset of [-half,0,half])
          assert(nav.walkable(x-dy/length*offset,y+dx/length*offset),lane.id+' must not be narrowed by props or sea');
      }
    }
  }
});

test('the central battle floor remains open while shore and solid objects block movement',()=>{
  const {data,nav}=scene();
  for(let y=1176;y<=1896;y+=40)for(let x=1490;x<=2350;x+=40)
    assert(nav.walkable(x,y),'the arena floor stays usable at '+x+','+y);
  for(const p of [{x:10,y:10},{x:100,y:1536},{x:1920,y:24},{x:3820,y:1536},{x:1920,y:3030}])
    assert.equal(nav.walkable(p.x,p.y),false,'sea and map boundary are not floor');
  for(const solid of data.map.colliders)
    assert.equal(nav.walkable(solid.x+solid.w/2,solid.y+solid.h/2),false,solid.id+' has a physical footprint');
  for(const p of data.props.filter(p=>p.kind==='ancientArch')){
    assert.equal(p.feet.length,2,'arches only collide at their supports');
    assert(nav.walkable(p.cx,p.base-12),p.id+' archway stays open');
  }
});

test('all faction arrivals can traverse the island and use the shared return landing',()=>{
  const {data,nav}=scene();
  for(const base of data.bases)for(const target of [...data.bases.map(b=>b.spawn),data.map.returnPoint]){
    assert(nav.walkable(target.x,target.y));
    const route=nav.path(base.spawn,target);assert(route.length,base.id+' can reach '+JSON.stringify(target));
    assert(route.length<=128,'route fits the authoritative world command contract');
    let previous=base.spawn;
    for(const p of route){assert(nav.clear(previous,p),'route segments cannot cut through obstacles');previous=p;}
  }
});

test('ruin and split cliff bases block the visible stone while their openings remain usable',()=>{
  const {nav}=scene();
  // Hand-checked against the authored atlas: these are inside the stone at
  // ground level, beyond the old narrow column-foot approximation.
  for(const p of [{x:1820,y:758},{x:2020,y:758},{x:1870,y:397},{x:2000,y:397}])
    assert.equal(nav.walkable(p.x,p.y),false,'players cannot walk through visible stone at '+p.x+','+p.y);
  assert(nav.walkable(1920,768),'the ancient arch retains its open center');
  assert(nav.walkable(1920,408),'the split cliff retains its visible central gap');
});
