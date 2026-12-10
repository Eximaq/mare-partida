'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..');
// The catalog is unrelated to this renderer; the actual UI module and Canvas
// implementation run unchanged. No production drawing methods are mocked.
const box={MareBossDungeons:{catalog:[]}};
vm.runInNewContext(fs.readFileSync(path.join(root,'boss-dungeon-ui.js'),'utf8'),box);
const ui=box.MareBossDungeonUI;
const options=(change={})=>({mapId:'quest-dungeons',run:{id:'alvida',runId:'run-a'},
 record:{phase:'pending',runId:'run-a'},chest:{x:500,y:250,bounds:{x:476,y:210,w:48,h:48}},
 hero:{x:300,y:350},camera:{x:0,y:0},width:900,height:600,...change});
const painted=canvas=>{const p=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let n=0;for(let i=3;i<p.length;i+=4)if(p[i])n++;return n;};

test('only a persisted, matching pending victory shows the chest direction',()=>{
 assert.equal(typeof ui.chestGuide,'function','pending victories need a chest guide');
 assert(ui.chestGuide(options()));
 for(const change of [{mapId:'lobby'},{mapId:'crew-expedition'},{run:null},
  {record:{phase:'running',runId:'run-a'}},{record:{phase:'claimed',runId:'run-a'}},
  {record:{phase:'pending',runId:'another-run'}},{run:{id:'alvida',runId:'run-a',unsaved:{}}}])
  assert.equal(ui.chestGuide(options(change)),null,JSON.stringify(change));
});

test('a visible chest gets a downward arrow above its real position',()=>{
 assert.equal(typeof ui.chestGuide,'function');
 const guide=ui.chestGuide(options({camera:{x:100,y:50}}));
 assert.equal(guide.onScreen,true);assert.equal(guide.x,400);assert.equal(guide.angle,Math.PI/2);
 assert(guide.y<160&&guide.y>80,'arrow sits above the chest top after camera movement');
});

test('offscreen direction remains visible in portrait and landscape viewports',()=>{
 assert.equal(typeof ui.chestGuide,'function');
 for(const [width,height]of [[360,740],[740,360],[1366,768]]){
  const hero={x:width/2,y:height/2},chest={x:2000,y:-800,bounds:{x:1976,y:-840,w:48,h:48}};
  const guide=ui.chestGuide(options({width,height,hero,chest}));
  assert.equal(guide.onScreen,false);assert(guide.x>hero.x&&guide.y<hero.y,'arrow points toward northeast reward');
  assert(guide.x>=32&&guide.x<=width-32&&guide.y>=48&&guide.y<=height-48,'marker stays inside viewport');
  assert(guide.angle<0&&guide.angle>-Math.PI/2);
 }
});

test('invalid geometry produces no marker or drawing',()=>{
 assert.equal(typeof ui.drawChestGuide,'function');
 const canvas=createCanvas(360,740),ctx=canvas.getContext('2d');
 for(const change of [{width:0},{height:NaN},{chest:null},{hero:{x:Infinity,y:2}},{camera:{x:NaN,y:0}}]){
  assert.equal(ui.drawChestGuide(ctx,options(change)),null);assert.equal(painted(canvas),0);
 }
});

test('a camera-translated frame renders the offscreen pointer and clears it on collection or exit',()=>{
 assert.equal(typeof ui.drawChestGuide,'function');
 const canvas=createCanvas(600,400),ctx=canvas.getContext('2d');
 const state=options({width:600,height:400,camera:{x:300,y:100},hero:{x:600,y:300},
  chest:{x:1800,y:300,bounds:{x:1776,y:260,w:48,h:48}}});
 ctx.save();ctx.translate(-300,-100);const guide=ui.drawChestGuide(ctx,state);ctx.restore();
 assert.equal(guide.onScreen,false);assert(painted(canvas)>100,'the actual canvas contains a visible indicator');
 for(const change of [{record:{phase:'claimed',runId:'run-a'}},{mapId:'lobby'}, {run:null}]){
  ctx.clearRect(0,0,600,400);ctx.save();ctx.translate(-300,-100);
  assert.equal(ui.drawChestGuide(ctx,{...state,...change}),null);ctx.restore();assert.equal(painted(canvas),0);
 }
 // Re-entering the same pending victory restores the guide without another kill.
 ctx.save();ctx.translate(-300,-100);ui.drawChestGuide(ctx,state);ctx.restore();assert(painted(canvas)>100);
});

test('the game frame guides a pending online chest outside the camera and stops after claim',()=>{
 const canvas=createCanvas(600,400),ctx=canvas.getContext('2d'),record={phase:'pending',runId:'run-a'};
 const source=fs.readFileSync(path.join(root,'game.js'),'utf8'),start=source.indexOf('  function drawDungeonChestLabel('),end=source.indexOf('\n  }',start)+4;
 assert(start>=0&&end>start);
 const scope={ctx,W:600,H:400,camera:{x:0,y:0},world:{hero:{x:300,y:200}},
  activeMap:()=>({id:'quest-dungeons'}),game:{bossDungeons:{records:{alvida:record}}},
  dungeonRun:{id:'alvida',runId:'run-a'},ONLINE_GAME:{},MareBossDungeonUI:ui,
  MareBossDungeons:{status:()=>record.phase},
  MareQuestDungeonWorld:{chest:{x:1800,y:300,bounds:{x:1776,y:260,w:48,h:48}}}};
 vm.runInNewContext(source.slice(start,end)+';globalThis.frame=drawDungeonChestLabel;',scope);
 scope.frame();assert(painted(canvas)>100,'offscreen chest remains discoverable in the actual frame path');
 record.phase='claimed';ctx.clearRect(0,0,600,400);scope.frame();assert.equal(painted(canvas),0);
 record.phase='pending';scope.dungeonRun=null;scope.frame();assert.equal(painted(canvas),0);
});
