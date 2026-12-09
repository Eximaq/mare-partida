'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');

test('damage updates keep the boss portrait and health bar mounted while showing current health',async()=>{
 const dom=new JSDOM('<button id="weeklyBossMenu"></button><button id="swordEventMenu"></button><nav id="modesQuickMenu"></nav>',{runScripts:'outside-only',url:'http://localhost'});
 const w=dom.window;
 try{
  let refresh;
  const boss={name:'Mihawk',hp:1000,maxHp:1000};
  w.MareSwordCompendium={bossNames:{mihawk:'Mihawk'}};
  w.MareGameSession={available:true,controlled:true,subscribe:fn=>{refresh=fn;return ()=>{};},data:{online:{
   weeklyBoss:{current:{id:'swords-1',mapId:'arena-espadachins',mode:'daily',boss},daily:{boss:'mihawk'}},
   world:{mapId:'arena-espadachins'},battle:{hp:100}
  }}};
  w.eval(fs.readFileSync(require.resolve('../weekly-boss-ui.js'),'utf8'));
  if(w.document.readyState==='loading')await new Promise(resolve=>w.document.addEventListener('DOMContentLoaded',resolve,{once:true}));
  const hud=w.document.getElementById('weeklyBossHUD'),portrait=hud.querySelector('img'),bar=hud.querySelector('.weekly-life');
  assert.ok(portrait);
  for(let hp=950;hp>=0;hp-=50){boss.hp=hp;refresh();}
  assert.equal(hud.querySelector('img'),portrait,'HP snapshots must not recreate the loaded portrait');
  assert.equal(hud.querySelector('.weekly-life'),bar,'HP snapshots must not replace the progress bar');
  assert.equal(hud.querySelector('.weekly-life i').style.width,'0%');
  assert.match(hud.textContent,/0 \/ 1\.000/);
  boss.hp=500;boss.maxHp=2000;refresh();
  assert.equal(hud.querySelector('.weekly-life i').style.width,'25%');
  assert.match(hud.textContent,/500 \/ 2\.000/);
  w.MareGameSession.data.online.weeklyBoss.current=null;refresh();
  assert.equal(hud.hidden,true,'the combat overlay leaves when the event ends');
 }finally{dom.window.close();}
});
