'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const source=fs.readFileSync(require('node:path').join(__dirname,'../game.js'),'utf8');
const entry=name=>source.match(new RegExp('^  function '+name+'\\([^]*?^  \\}','m'))?.[0];
test('decorative fauna joins scenery depth without becoming a monster or hiding a nearer actor',()=>{
  const c=createCanvas(64,64),ctx=c.getContext('2d');let monsterDraws=0;
  const box={ctx,livingWorld:{conditions:()=>null,actors:()=>[]},camera:{x:0,y:0},W:64,H:64,world:{hero:{x:20,y:25},mobs:[],time:4},scene:'hunt',npcs:[],dungeonRun:null,factionShowcase:false,ONLINE_GAME:null,
    activeMap:()=>({id:'rare'}),ambientReduced:()=>false,document:{hidden:false},
    combatVisualHeight:()=>20,combatActorHeight:()=>20,hoyaActive:()=>false,
    MareWorld:{sortDepth:items=>items.sort((a,b)=>a.y-b.y)},MareWorldDepth:{regions:()=>[],draw(){}},
    MareWorldWildlife:{prepare:()=>Promise.resolve(true),actors:()=>[{id:'grazing',x:20,y:20,base:20},{id:'pecking',x:40,y:40,base:40}],
      drawActor(c,p,camera,w,h){assert.equal(camera,box.camera);assert.equal(w,64);assert.equal(h,64);c.fillStyle='#225522';c.fillRect(p.x-6,p.y-15,12,15);}},
    drawHeroLayer(){ctx.fillStyle='#dd5500';ctx.fillRect(14,10,12,15);},drawSharedLobbyPlayer(){},drawMonster(){monsterDraws++;}
  };
  vm.createContext(box);vm.runInContext(entry('drawEntityLayer'),box);box.drawEntityLayer([]);
  assert.deepEqual(Array.from(ctx.getImageData(40,30,1,1).data),[34,85,34,255],'fauna is visible');
  assert.deepEqual(Array.from(ctx.getImageData(20,15,1,1).data),[221,85,0,255],'hero is drawn in front of farther animal');
  assert.equal(monsterDraws,0,'no monster renderer, targeting, HP or loot for decorative animals');
});
