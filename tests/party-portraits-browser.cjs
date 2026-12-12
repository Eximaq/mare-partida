'use strict';
// Real authored skin -> PaperDoll -> social face crop -> party HUD, with no image/renderer mocks.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'kaizoku-party-portraits');
const skin='assets/skins/visual-completo/luffy/',atlas=JSON.parse(fs.readFileSync(path.join(root,skin,'atlas.json'),'utf8'));
const source=atlas.sources[atlas.clips.idle_brawler_gauntlets.directions.south.source];
assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,skin,source.file))).digest('hex'),source.sha256,'Use the authored production atlas pixels');
const styles=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<link[^>]*href="([^"?]+\.css)"[^>]*>/g)].map(m=>m[1]);
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles.map(f=>'<link rel="stylesheet" href="/'+f+'">').join('')+'<style>body{margin:0;background:#182a34}#app{width:100vw;height:100dvh}#panelOverlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}.hidden{display:none!important}</style><main id="app" class="hud-nautical"><section id="panelOverlay" class="overlay hud-density party-mode" data-ui-panel="party" role="dialog" aria-modal="true"><div class="dialog"><header class="dialog-header"><h2>Grupo de Caçada</h2></header><div id="dialogBody" class="dialog-body"></div></div></section><aside id="partyCompact"></aside></main>';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[],missing=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error'&&/current-player-sprite|visual-completo/.test(message.text()))errors.push(message.text());});
  await page.route('https://kaizoku.test/**',route=>{
   const pathname=decodeURIComponent(new URL(route.request().url()).pathname);if(pathname==='/')return route.fulfill({contentType:'text/html',body:html});
   const file=path.join(root,pathname);
   if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   if(/\.json$|\.js$/.test(pathname)||pathname.startsWith('/'+skin)){missing.push(pathname);return route.fulfill({status:404,body:'Missing production portrait dependency'});}
   return route.fulfill({status:204,body:''});
  });
  await page.goto('https://kaizoku.test/');
  // Load the production V6 boundary and the complete-skin renderer used by portraits.
  for(const script of ['character-catalog.js',...require('./helpers/player-v6-scripts.cjs')(root),'social-ui.js','party-ui.js'])await page.addScriptTag({path:path.join(root,script)});
  await page.evaluate(()=>{
   const members=['Aurora','Maré Clara','Brisa','Guardião'].map((name,index)=>({id:'member-'+index,name,classId:'brawler',factionId:'pirate',level:50+index,power:12800+index*1000,hp:850,maxHp:1400,role:['tank','mage','support','dps'][index],connected:true,inActivity:true,appearance96:MareCharacterAppearance.defaults,equipment:{weapon:{def:2},visual_completo:{def:246}}}));
   window.fixtureGroup={leaderId:members[0].id,members,targetPolicy:'varied',lootMemberId:null,activity:{id:'room',kind:'hunt',destination:'dawn'}};
   window.ONLINE_GAME={data:{online:{party:{group:fixtureGroup,invites:[]}}}};
   window.socialPortraitRenderer=null;window.socialUI=null;window.crewController=null;window.refreshHierarchyPortraits=()=>{};
   document.getElementById('dialogBody').innerHTML=MarePartyUI.render({group:fixtureGroup,invites:[]},{selfId:members[0].id,available:true,busy:false,islands:[],dungeons:[],selection:{view:'members'}});
  });
  const game=fs.readFileSync(path.join(root,'game.js'),'utf8');
  const contact=game.slice(game.indexOf('  let drawPortrait=null,portraitRefresh=null;'),game.indexOf('  const socialAvailable='));
  const party=game.slice(game.indexOf('  function drawPartyPortraits(){'),game.indexOf('  function updatePartyUI(){'));
  assert.ok(contact.includes('MareSocialUI.createPortraits')&&party.includes('drawContactPortrait(canvas,member)'),'Use both actual game adapters');
  await page.addScriptTag({content:contact+'\n'+party});
  assert.equal(await page.evaluate(()=>MareLuffyVisual.prepare(MarePlayerVisual.portraitPlayer(fixtureGroup.members[0]),{consumer:'social-portrait',action:'idle',direction:'south'})),true,'Decode the actual approved idle atlas');
  await page.evaluate(async()=>{drawPartyPortraits();await socialPortraitRenderer.ready;drawPartyPortraits();});
  await page.waitForFunction(()=>document.querySelectorAll('#party-pane-members canvas[data-ready="true"]').length===4);
  const pixelReport=async selector=>page.locator(selector).evaluateAll(nodes=>nodes.map(canvas=>{
   const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data,colors=new Set();let opaque=0,top=canvas.height,bottom=-1;
   for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){const i=(y*canvas.width+x)*4;if(pixels[i+3]>64){opaque++;top=Math.min(top,y);bottom=Math.max(bottom,y);colors.add([pixels[i],pixels[i+1],pixels[i+2]].join(','));}}
   const box=canvas.getBoundingClientRect();return{opaque,colors:colors.size,top,bottom,width:canvas.width,height:canvas.height,displayWidth:box.width,displayHeight:box.height,opacity:getComputedStyle(canvas).opacity,placeholder:getComputedStyle(canvas.previousElementSibling).visibility,data:canvas.toDataURL()};
  }));
  const panel=await pixelReport('#party-pane-members canvas');
  for(const portrait of panel){
   assert.equal(portrait.opacity,'1','Painted character must be visible in the complete party panel');
   assert.equal(portrait.placeholder,'hidden','Loading initial must not show through the face');
   assert.ok(portrait.opaque>1000&&portrait.colors>40,'Authored character pixels must fill a readable face crop: '+JSON.stringify({...portrait,data:undefined}));
   assert.ok(portrait.top>0&&portrait.top<20,'Face crop preserves the top of the hat with a small margin');
   assert.ok(portrait.displayWidth>=40&&portrait.displayHeight>=44,'Portrait remains readable at compact display size');
  }
  const pose=await page.evaluate(()=>MareLuffyVisual.snapshot().last);
  assert.equal(pose.skinId,'visual_completo_luffy');assert.equal(pose.action,'idle_brawler_gauntlets');assert.equal(pose.direction,'south');assert.equal(pose.consumer,'social-portrait');
  assert.ok((await page.locator('#party-pane-members img').evaluateAll(images=>images.map(image=>image.complete&&image.naturalWidth>0))).every(Boolean),'All faction emblems decode');
  await page.screenshot({path:path.join(out,'party-portraits-full.png')});
  await page.locator('#panelOverlay .dialog').screenshot({path:path.join(out,'party-portraits-panel.png')});
  await page.evaluate(()=>{document.getElementById('panelOverlay').classList.add('hidden');document.getElementById('partyCompact').innerHTML=MarePartyUI.compact(fixtureGroup,false);drawPartyPortraits();});
  for(const [width,height]of [[1366,900],[390,844]]){
   await page.setViewportSize({width,height});
   await page.waitForFunction(()=>document.querySelectorAll('#partyCompact canvas[data-ready="true"]').length===4);
   const compact=await pixelReport('#partyCompact canvas');
   assert.equal(compact.length,4);
   const comparison=await page.evaluate(()=>{
     const canvas=document.createElement('canvas');canvas.width=96;canvas.height=104;
     const ctx=canvas.getContext('2d',{willReadFrequently:true});
     const pixels=node=>{ctx.clearRect(0,0,96,104);ctx.drawImage(node,0,0);return ctx.getImageData(0,0,96,104).data;};
     const panels=[...document.querySelectorAll('#party-pane-members canvas')];
     return [...document.querySelectorAll('#partyCompact canvas')].map((node,i)=>{
       const before=pixels(panels[i]),after=pixels(node);
       return before.every((value,channel)=>value===after[channel]);
     });
   });
   assert.deepEqual(comparison,[true,true,true,true],'Corresponding panels render the same pixels');
   for(const portrait of compact){assert.ok(portrait.opaque>1000&&portrait.colors>40);assert.equal(portrait.opacity,'1');assert.ok(portrait.displayWidth>=40&&portrait.displayHeight>=44);}
   await page.waitForFunction(()=>[...document.querySelectorAll('#partyCompact img')].every(image=>image.complete&&image.naturalWidth>0));
   await page.screenshot({path:path.join(out,'party-portraits-compact-'+width+'x'+height+'.png')});
   await page.locator('#partyCompact').screenshot({path:path.join(out,'party-portraits-hud-'+width+'x'+height+'.png')});
  }
  fs.writeFileSync(path.join(out,'party-portrait.png'),Buffer.from(panel[0].data.split(',')[1],'base64'));
  fs.writeFileSync(path.join(out,'party-portrait-evidence.json'),JSON.stringify({source:skin+source.file,sha256:source.sha256,pose,portraits:panel.map(({data,...p})=>p)},null,2));
  assert.deepEqual(missing,[],'Production portrait dependencies must be present');assert.deepEqual(errors,[]);
  console.log('Real party portraits passed: approved Luffy atlas SHA-256, actual renderer and crop, visible full/compact HUD at desktop and mobile. Evidence: '+out);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
