'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,alphaBounds,canvas}=require('./helpers/player-v6-fixture.cjs');
const directions=['south','north','east','west'];
const actors=[['sword',0],['brawler',2],['gunner',4],['rogue',12],['cyborg',15],['strategist',17],['healer',31]];
const catalog=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),
  haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const make=(classId,weapon,gender='masculino')=>({id:classId+'-'+gender,classId,level:80,hp:100,energy:70,
  appearance96:{gender,hairStyle:gender==='feminino'?'female-ponytail':'hair-spiky',hairColor:'blue',eyeColor:'green',skinColor:'brown'},
  equipment:{weapon:{def:weapon},coat:{def:6},legs:{def:21},boots:{def:9},head:{def:18},gloves:{def:25}}});

test('seven classes and both saved bodies draw every combat state and direction with real V6 art',async()=>{
  const f=fixture(),r=f.createRuntime();assert.equal(await r.ready,true);
  const surface=canvas.createCanvas(300,230),ctx=surface.getContext('2d');
  for(const [classId,weapon]of actors)for(const gender of ['masculino','feminino']){
    const player=make(classId,weapon,gender),saved=JSON.stringify(player);
    for(const direction of directions){
      assert.equal(await r.prepare(player,{direction}),true,classId+' '+gender+' '+direction+' '+r.snapshot().error);
      for(const action of ['idle','walk','run','attack','cast','hurt','death']){
        ctx.clearRect(0,0,300,230);
        const options={x:150,y:170,direction,action,progress:action==='death'?1:.42,time:.42,weaponless:action==='cast'};
        assert.equal(r.draw(ctx,player,options),true,[classId,gender,direction,action,r.snapshot().error].join(' '));
        assert.ok(alphaBounds(surface).pixels>100,[classId,gender,direction,action,'visible pixels'].join(' '));
      }
    }
    assert.equal(JSON.stringify(player),saved,'the compositor is presentation only');
  }
  assert.equal(new Set(f.loads).size,f.loads.length,'a selected WebP decodes at most once');
  assert.ok(f.loads.every(url=>url.includes('/assets/player-v6/economy/')&&url.endsWith('.webp')));
  assert.ok(r.snapshot().cache.pixels<=r.snapshot().cache.pixelLimit);
});

test('all 42 owned weapon definitions resolve four directions without substituting another item',async()=>{
  const f=fixture(),r=f.createRuntime();await r.ready;
  const surface=canvas.createCanvas(320,260),ctx=surface.getContext('2d');let count=0;
  for(const profile of f.manifest.classProfiles)for(const id of profile.weaponIds){
    const player=make(profile.id,Number(id));
    for(const direction of directions){
      assert.equal(await r.prepare(player,{direction}),true,id+' '+direction+' '+r.snapshot().error);
      ctx.clearRect(0,0,320,260);
      assert.equal(r.draw(ctx,player,{direction,action:'attack',progress:.42,x:160,y:185}),true);
      assert.equal(r.snapshot().last.selection.weapon,id);
      assert.ok(alphaBounds(surface).pixels>100);
    }
    count++;
  }
  assert.equal(count,42);
  assert.deepEqual(f.manifest.classProfiles.flatMap(p=>p.weaponIds.map(Number)).sort((a,b)=>a-b),
    catalog.flatMap((item,id)=>item.slot==='weapon'?[id]:[]),'every functional weapon in the saved item catalog is represented');
});

test('every saved visual equipment definition paints its own V6 layer on both bodies in all four directions',async()=>{
  const f=fixture(),r=f.createRuntime();await r.ready;
  const surface=canvas.createCanvas(320,260),ctx=surface.getContext('2d');
  const slots=['coat','legs','boots','gloves','head'];let count=0;
  for(const slot of slots){
    const items=catalog.flatMap((item,id)=>item.slot===slot?[{item,id}]:[]);
    assert.equal(items.length,10,slot+' catalog population');
    for(const {item,id}of items){
      assert.ok(f.manifest.slots.find(s=>s.id===slot).options[id],item.name+' is represented by its saved definition ID');
      for(const gender of ['masculino','feminino'])for(const direction of directions){
        const player={...make('sword',0,gender),equipment:{[slot]:{def:id}},preferences:{hideHeadgear:false}},saved=JSON.stringify(player);
        const naked={...player,equipment:{}};
        assert.equal(await r.prepare(naked,{direction}),true);
        ctx.clearRect(0,0,320,260);assert.equal(r.draw(ctx,naked,{direction,action:'idle',progress:.4,x:160,y:190}),true);
        const without=Buffer.from(ctx.getImageData(0,0,320,260).data);
        assert.equal(await r.prepare(player,{direction}),true,[item.name,gender,direction,r.snapshot().error].join(' '));
        ctx.clearRect(0,0,320,260);assert.equal(r.draw(ctx,player,{direction,action:'idle',progress:.4,x:160,y:190}),true);
        assert.equal(r.snapshot().last.selection[slot],String(id));
        assert.ok(alphaBounds(surface).pixels>100);
        assert.notDeepEqual(Buffer.from(ctx.getImageData(0,0,320,260).data),without,[item.name,gender,direction,'changes the rendered pixels'].join(' '));
        assert.equal(JSON.stringify(player),saved);
        count++;
      }
    }
  }
  assert.equal(count,400);
});

test('saved skin, hair and eye color variants survive projection and change the visible portrait',async()=>{
  const f=fixture(),r=f.createRuntime();await r.ready;
  const surface=canvas.createCanvas(360,300),ctx=surface.getContext('2d');
  for(const gender of ['masculino','feminino'])for(const [field,palette]of [['skinColor','skins'],['hairColor','hairs'],['eyeColor','eyes']]){
    const outputs=new Set();
    for(const value of Object.keys(f.Appearance[palette])){
      const player={...make('sword',0,gender),equipment:{}};player.appearance96[field]=value;
      const saved=JSON.stringify(player),state=f.Runtime.projectState(player);
      const group={skinColor:'skin',hairColor:'hair',eyeColor:'eyes'}[field];
      assert.deepEqual(state.palettes[group],f.Appearance[palette][value].ramp);
      for(const direction of directions)assert.equal(await r.prepare(player,{direction}),true);
      ctx.clearRect(0,0,360,300);
      assert.equal(r.draw(ctx,player,{direction:'south',action:'idle',progress:.4,x:180,y:260,scale:2}),true);
      outputs.add(require('node:crypto').createHash('sha256').update(ctx.getImageData(0,0,360,300).data).digest('hex'));
      assert.equal(JSON.stringify(player),saved);
    }
    assert.equal(outputs.size,Object.keys(f.Appearance[palette]).length,gender+' '+field+' has a visible distinct palette');
  }
});

test('authored V7 reload and class dodge draw distinct poses without changing equipment or combat clocks',async()=>{
  const f=fixture(),r=f.createRuntime();await r.ready;
  const surface=canvas.createCanvas(300,230),ctx=surface.getContext('2d');
  for(const [classId,weapon]of actors)for(const direction of directions){
    const player=make(classId,weapon),saved=JSON.stringify(player);assert.equal(await r.prepare(player,{direction}),true);
    const draw=action=>{ctx.clearRect(0,0,300,230);const options={action,direction,time:.42,progress:.42,x:150,y:170},copy=JSON.stringify(options);
      assert.equal(r.draw(ctx,player,options),true);assert.equal(JSON.stringify(options),copy);
      return Buffer.from(ctx.getImageData(0,0,300,230).data);};
    const idle=draw('idle');
    for(const action of ['reload','dodge']){
      assert.ok(!draw(action).equals(idle),classId+' '+direction+' '+action+' has its own pose');
      assert.equal(r.snapshot().last.action,action);
    }
    assert.equal(JSON.stringify(player),saved);
  }
});

test('HUD, attributes, inventory, creation and remote actors share the renderer while retaining their own identity',async()=>{
  const f=fixture(),core=f.createCore();await core.ready;
  const player=make('sword',0,'feminino'),saved=JSON.stringify(player),surface=canvas.createCanvas(128,160);
  const ctx=surface.getContext('2d');
  const portrait=f.Visual.portraitPlayer(player);
  assert.equal(portrait.equipment.weapon,undefined);
  assert.equal(player.equipment.weapon.def,0);
  assert.equal(await core.prepareVisual(portrait,{direction:'south',action:'idle'}),true);
  for(const consumer of ['portrait','character-status','inventory','social-portrait']){
    ctx.clearRect(0,0,128,160);
    assert.equal(core.drawWorldPortrait(ctx,player,{consumer,fit:true}),true,consumer);
    const b=alphaBounds(surface);
    assert.ok(b.pixels>100&&b.left>0&&b.right<127&&b.top>0&&b.bottom<159,consumer+' fits the canvas');
    assert.equal(core.snapshot().lastPose.renderer,'player-v6');
  }
  const draft={...player,equipment:{},cosmetics:null,zoanTransformed:false};
  await core.prepareVisual(draft,{direction:'south',action:'idle',consumer:'character-creation'});
  for(const consumer of ['character-creation','appearance-editor']){
    ctx.clearRect(0,0,128,160);
    assert.equal(core.preview(ctx,player,{consumer,appearance:player.appearance96}),true,consumer);
    assert.ok(alphaBounds(surface).pixels>100);
  }
  await core.prepareVisual(player,{direction:'north',action:'attack',consumer:'shared-lobby'});
  ctx.clearRect(0,0,128,160);
  assert.equal(core.drawPeer(ctx,player,{x:64,y:142,direction:'north',action:'attack',progress:.4}),true);
  assert.equal(core.peerVisual().displayed[0].id,player.id);
  assert.equal(JSON.stringify(player),saved);
});

test('weaponless casts reuse prepared sources, restore the held weapon and preserve the supplied hit clock',async()=>{
  const f=fixture(),r=f.createRuntime();await r.ready;
  const player=make('gunner',4),before=JSON.stringify(player),surface=canvas.createCanvas(300,230),ctx=surface.getContext('2d');
  for(const direction of directions){
    await r.prepare(player,{direction});const loaded=f.loads.length;
    assert.equal(r.draw(ctx,player,{direction,action:'skill',weaponless:true,progress:.3,x:150,y:190}),true);
    assert.equal(r.snapshot().last.selection.weapon,'none');
    assert.equal(f.loads.length,loaded,'casting does not start a new wardrobe request');
    const options={direction,action:'attack',progress:.6,timing:{hitFrameRatio:.6},x:150,y:190},copy=JSON.stringify(options);
    assert.equal(r.draw(ctx,player,options),true);assert.equal(r.snapshot().last.selection.weapon,'4');
    assert.equal(JSON.stringify(options),copy,'visual time cannot write the combat controller');
  }
  assert.equal(JSON.stringify(player),before);
});

test('unknown owned equipment is diagnosed rather than drawing a borrowed or partially dressed actor',async()=>{
  const f=fixture(),r=f.createRuntime();await r.ready;
  const invalid=make('sword',0);invalid.equipment.coat={def:9999};
  assert.equal(await r.prepare(invalid,{direction:'south'}),false);
  const surface=canvas.createCanvas(220,220),ctx=surface.getContext('2d');
  assert.equal(r.draw(ctx,invalid,{x:110,y:200}),false);
  assert.equal(alphaBounds(surface).pixels,0);
  assert.match(r.snapshot().error,/coat.*9999/);
});
