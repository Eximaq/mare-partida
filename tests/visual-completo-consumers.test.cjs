'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {fixture,atlases,rendererModules,settle}=require('./helpers/full-skin-v6-fixture.cjs');
const actor=(id=246)=>({id:'skin-'+id,classId:id===187?'sword':'brawler',factionId:'pirate',hp:42.25,energy:17.5,
  appearance96:{gender:'masculino'},equipment:{weapon:{def:id===187?0:2,id:'owned-weapon'},visual_completo:{def:id,id:'owned-skin'}}});

for(const consumer of ['world','world-silhouette','preview','shared-lobby']){
  test(consumer+' preserves class skill and free-hand selectors through the V6 facade and real Luffy renderer',async()=>{
    const {core,renderer,ctx,received,loads}=fixture(),player=actor(),saved=JSON.stringify(player);
    const options={consumer,action:'attack',direction:'north',progress:.5,skillIndex:1,classId:'brawler',freeHandPower:false,weaponless:false};
    assert.equal(await core.ready,true);
    if(consumer==='world')assert.equal(await core.primeWorldVisual(player).promise,true);
    assert.equal(await core.prepareVisual(player,options),true);
    assert.equal(core.draw(ctx,player,options),true);assert.equal(renderer.snapshot().last.action,'guard_brawler_gauntlets');
    assert.equal(received.at(-1).skillIndex,1);assert.equal(received.at(-1).classId,'brawler');
    for(const flag of ['weaponless','freeHandPower']){
      const free={...options,direction:'east',[flag]:true};assert.equal(await core.prepareVisual(player,free),true);
      assert.equal(core.draw(ctx,player,free),true);assert.equal(renderer.snapshot().last.action,'cast_palm_shared');
    }
    assert.equal(JSON.stringify(player),saved);assert.equal(loads.length,0,'skin identity never requests a substitute modular body');
  });
}

for(const [name,id]of [['Luffy',246],['Coby',251],['Zoro',187]]){
  test(name+' retains owned identity in world, portrait and remote consumers across four directions',async()=>{
    const {core,renderer,ctx,Visual,loads}=fixture(),player=actor(id),saved=JSON.stringify(player);await core.ready;
    assert.equal(await core.primeWorldVisual(player).promise,true);
    assert.equal(Visual.portraitPlayer(player),player,'complete skins retain their authored equipment identity in portraits');
    for(const direction of ['south','north','east','west'])for(const action of ['idle','walk','attack','hurt']){
      const options={action,direction,progress:.4,time:.4};assert.equal(await core.prepareVisual(player,options),true);
      for(const consumer of ['world','world-silhouette','preview'])assert.equal(core.draw(ctx,player,{...options,consumer}),true,name+' '+consumer+' '+action+' '+direction);
      assert.equal(core.drawPeer(ctx,player,options),true);assert.equal(core.peerVisual().displayed[0].id,player.id);
      assert.equal(renderer.skinId(player),'visual_completo_'+name.toLowerCase());
    }
    assert.equal(loads.length,0);assert.ok(ctx.skinDraws.length>=64);assert.equal(JSON.stringify(player),saved);
  });
  for(const assetState of ['pending','failed'])test(name+' '+assetState+' assets cannot replace the saved skin with another appearance',async()=>{
    const {core,renderer,ctx,imageWaiters,loads}=fixture({assetState}),player=actor(id),saved=JSON.stringify(player);await core.ready;
    const options={action:'idle',direction:'south'},loading=core.prepareVisual(player,options);await settle();
    for(const consumer of ['world','world-silhouette','preview','shared-lobby'])assert.equal(core.draw(ctx,player,{...options,consumer}),false);
    assert.equal(core.drawPeer(ctx,player,options),false);assert.equal(ctx.skinDraws.length,0);assert.equal(loads.length,0);
    assert.equal(JSON.stringify(player),saved);
    if(assetState==='pending'){
      for(const resume of imageWaiters)resume();assert.equal(await loading,true);
      assert.equal(core.draw(ctx,player,options),true);assert.equal(renderer.skinId(player),'visual_completo_'+name.toLowerCase());
    }else assert.equal(await loading,false);
    core.clearWorldVisual();
  });
}

test('an already loaded Luffy idle remains visible while the requested skin clip loads',async()=>{
  const {core,renderer,ctx,imageWaiters,loads}=fixture({assetState:source=>source.file.includes('/idle_')||source.file.includes('/cast_palm_shared/')?'ready':'pending'}),player=actor();
  const idle={consumer:'world',action:'idle',direction:'south',time:1};await core.ready;
  assert.equal(await core.prepareVisual(player,idle),true);
  renderer.warmClass(player,'south');
  assert.equal(await core.prepareVisual(player,{...idle,action:'attack',weaponless:true}),true);
  assert.equal(core.draw(ctx,player,idle),true);
  const attack={...idle,action:'attack',progress:.5,timing:{hitFrameRatio:.6}},loading=core.prepareVisual(player,attack);await settle();
  assert.equal(core.draw(ctx,player,attack),true);assert.equal(renderer.snapshot().last.action,'idle_brawler_gauntlets');
  assert.equal(renderer.snapshot().last.requestedAction,'attack_brawler_gauntlets');assert.equal(renderer.snapshot().last.frame,0);
  for(const resume of imageWaiters)resume();assert.equal(await loading,true);
  assert.equal(core.draw(ctx,player,attack),true);assert.equal(renderer.snapshot().last.action,'attack_brawler_gauntlets');
  assert.equal(loads.length,0);
});

test('transformed characters remain on the Zoan route instead of the V6 or complete-skin route',async()=>{
  const {core,ctx,loads}=fixture(),player={...actor(),zoanTransformed:true};await core.ready;
  assert.equal(await core.prepareVisual(player,{action:'idle',direction:'south'}),false);
  assert.equal(core.draw(ctx,player,{action:'idle',direction:'south'}),false);
  assert.equal(core.drawPeer(ctx,player,{action:'idle',direction:'south'}),false);
  assert.equal(ctx.skinDraws.length,0);assert.equal(loads.length,0);
});

for(const page of ['index.html','ui-preview.html'])test(page+' loads each actual skin resolver before the shared renderer',()=>{
  const scripts=[...fs.readFileSync(path.join(__dirname,'..',page),'utf8').matchAll(/<script\b[^>]*\bsrc="([^"?]+)(?:\?[^\"]*)?"[^>]*><\/script>/g)]
    .map(m=>m[1]).filter(name=>rendererModules.includes(name));
  const {renderer}=fixture({rendererScripts:scripts});
  for(const [name,id]of [['luffy',246],['coby',251],['zoro',187]])assert.ok(renderer.pose(atlases[name],actor(id),{action:'idle',direction:'south'}),name);
});
