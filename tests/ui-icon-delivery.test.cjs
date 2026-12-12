'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const art=require('../item-art.js');
const H=require('../hierarchy-system.js');
const repo=path.resolve(__dirname,'..');

test('inventory identities and legacy saved paths resolve to smaller WebP delivery without changing identity',()=>{
 const examples=[['item-0','item-0'],['akuma_fragment_s','item-108'],['potion','virtual-potion'],['compendium-yoru','compendium-yoru']];
 for(const [identity,file] of examples){
  const actual=art.path(identity);
  assert.equal(actual,`assets/ui/items-approved/${file}.webp`);
  const bytes=fs.readFileSync(path.join(repo,actual));
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
 }
 assert.equal(art.pathForLegacy('assets/ui/items-hd/0.png?v=legacy'),'assets/ui/items-approved/item-0.webp');
 assert.equal(art.path(246,{kind:'visual-completo',icon_path:'assets/skins/visual-completo/luffy/icon.png'}),'assets/skins/visual-completo/luffy/icon.png');
});

test('all32 rank icons keep their sheet coordinates while requesting WebP sheets and plaques',()=>{
 for(const faction of ['pirate','marine','revolutionary','government'])for(let tier=1;tier<=8;tier++){
  const icon=H.art(faction,tier);
  assert.equal(icon.sheet,`assets/ui/honors-hd/${faction}-insignias.webp`);
  assert.equal(icon.plaque,`assets/ui/honors-hd/${faction}-plaque.webp`);
  assert.equal(icon.x,[0,100/3,200/3,100][(tier-1)%4]);
  assert.equal(icon.y,tier<=4?0:100);
 }
});

test('every talent tree uses an included WebP asset without altering investments',()=>{
 const context=vm.createContext({MareTalents:require('../talent-system.js')});
 vm.runInContext(fs.readFileSync(path.join(repo,'talent-ui.js'),'utf8'),context);
 let count=0;
 for(const config of Object.values(context.MareTalentUI.TALENT_TREE_CONFIG))for(const node of config.nodes){
  assert.match(node.icon,/\.webp$/);
  assert.ok(fs.existsSync(path.join(repo,node.icon)),node.id);
  count++;
 }
 assert.ok(count>=148,'All class talent nodes must be covered');
});

test('regional Poneglyph and material icons are approved registry paths and reject invented URLs',()=>{
 assert.equal(typeof art.isApprovedPath,'function');
 for(const key of ['poneglyph-aurora','material-pena-fenix']){
  assert.equal(art.path(key),`assets/ui/regional-relics/${key}.webp`);
  assert.equal(art.isApprovedPath(art.path(key)+'?v=current'),true);
 }
 assert.equal(art.isApprovedPath('assets/ui/items-approved/not-a-catalog-icon.webp'),false);
 assert.equal(art.isApprovedPath('https://example.test/assets/ui/items-approved/item-0.webp'),false);
});

test('forge dismantle and pearl removal render their existing actions with available illustrated WebP icons',()=>{
 const forge=require('../forge-system.js');
 const context=vm.createContext({MareForge:forge,MareItemArt:art,MareTooltips:require('../game-tooltips.js'),innerWidth:1280,innerHeight:900});
 vm.runInContext(fs.readFileSync(path.join(repo,'forge-ui.js'),'utf8'),context);
 const defs=[{name:'Sabre de teste',slot:'weapon',type:'sword',rarity:'rare',attack:10,defense:0,hp:0}];
 const base=forge.normalizeItem({id:'forge-icon-check',def:0,level:10,rarity:'rare'},defs);
 for(const [tab,action,symbol] of [['dismantle','dismantle','inventory'],['imbue','remove','down']]){
  const item={...base,sockets:base.sockets.map((value,index)=>tab==='imbue'&&index===0?forge.pearls[0].id:null)};
  const game={classId:'sword',characterId:'forge-icon-character',inventory:[item],equipment:{},gold:100000,materials:0,forgeSeq:0};
  const html=context.MareForgeUI.render({game,defs,item,ui:{tab,socket:0,dismantleIds:[item.id]},
   escapeHTML:String,fmt:String,icon:id=>'<img src="'+art.path(id)+'" alt="">'});
  const button=[...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].find(match=>match[1].includes('data-forge-action="'+action+'"'));
  assert.ok(button,action+': action is reachable in the real forge view');
  assert.doesNotMatch(button[1],/\bdisabled\b/,action+': valid fixture enables the action');
  const source=button[2].match(/<img\b[^>]*\bsrc="([^"]+)"/)?.[1];
  assert.equal(source,'assets/ui/hud-icons/'+symbol+'.webp',action+': reviewed action artwork');
  assert.ok(fs.existsSync(path.join(repo,source)),action+': delivered WebP exists');
  if(tab==='dismantle')assert.match(html,/<button\b[^>]*data-forge-tab="dismantle"[^>]*>\s*<img\b[^>]*src="assets\/ui\/hud-icons\/inventory\.webp"/);
 }
});

test('class skill artwork resolves both slots for all seven classes without accepting invalid actions',()=>{
 const context=vm.createContext({});
 vm.runInContext(fs.readFileSync(path.join(repo,'character-studio.js'),'utf8'),context);
 const studio=context.MareCharacterStudio;
 const classes=['sword','brawler','gunner','rogue','cyborg','strategist','healer'];
 for(const classId of classes)for(const slot of [0,1]){
  const source=studio.skillIcon(classId,slot);
  assert.equal(source,`assets/ui/hud-icons/skill-${classId}-${slot+1}.webp`);
  assert.ok(fs.existsSync(path.join(repo,source)),classId+': delivered skill artwork');
 }
 for(const [classId,slot] of [['unknown',0],['sword',-1],['sword',2],['sword','0']]){
  assert.equal(studio.skillIcon(classId,slot),'','invalid actions never request invented artwork');
 }
});
