const fs=require('fs'),read=f=>fs.readFileSync(f,'utf8'),pw=require('playwright-core'),chrome=require('@sparticuz/chromium').default,assert=require('node:assert/strict')
const D=fs.realpathSync("../producao/dist")+'/'
;(async()=>{
const b=await pw.chromium.launch({executablePath:await chrome.executablePath(),args:[...chrome.args.filter(x=>x!=='--single-process'),'--allow-file-access-from-files','--disable-gpu']})
try{
let p=await b.newPage({viewport:{width:1420,height:900},serviceWorkers:'block'}),requests=[],err=[]
p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,320))})
p.on('pageerror',e=>{console.log('error',e.stack.slice(0,270));err.push(e)})
await p.route('**/*',r=>{
 let u=new URL(r.request().url()),n=decodeURIComponent(u.pathname.slice(1))
 if(u.hostname!=='preview.invalid'||n.includes('..')||n.startsWith('v1/')){console.log('isolated',u.hostname==='preview.invalid'?n.split('/').slice(0,2).join('/'):'external');return r.abort()}
 if(n.startsWith("api/"))return r.fulfill({status:200,json:{}})
 let path=process.env.OLD?(n==='game'?D+'../game.html':D+n):n==='game'?'client/game.html':fs.existsSync('client/dist/'+n)?'client/dist/'+n:D+n
 if(!fs.existsSync(path)||!fs.statSync(path).isFile()){console.log('missing',n.slice(0,140));err.push(n);return r.fulfill({status:404,body:''})}
 requests.push(n)
 if(n.startsWith('kz-social-ui-')&&n.endsWith('.js'))return r.fulfill({contentType:'application/javascript',body:read(path).replace("const canWrite=()=>o.canWrite()&&!mutating","const canWrite=()=>true").replace("    function mail(data){","    root.qaMail=(data)=>{mailExpanded=data.letters[0].id;return mail(data)};function mail(data){")})
 if(/^kz-game-[a-f0-9]+.js$/.test(n)&&!process.argv.includes('clean')){
 let js=read(path).replace(/const ONLINE_GAME=.*/,'const ONLINE_GAME=null;globalThis.MareGameSession=null;').replace(/const previous=loadGame\(\);.*/,"game=createGame('Aurora','sword');game.level=100;game.hp=getDerived().maxHP;game.energy=getDerived().maxEnergy;startGame();").replace('if(!crewArena?.opened)showGuideWhenReady();','').replaceAll('guide.offer()', 'false')
 js=js.replace('  requestAnimationFrame(frame);\n',()=>`window.qa={game,openPanel,renderPanel,defs:itemDefs,drawContactPortrait,drawWorld,getDerived};`)
 js=js.replace("if(location.pathname==='/game'&&!ONLINE_GAME)","if(false)").replace("})().catch(error=>{","})().catch(error=>{console.error(error.stack);")
 return r.fulfill({body:js,contentType:'application/javascript'})}
 return r.fulfill({path})
})
await p.goto('https://preview.invalid/game',{waitUntil:'domcontentloaded',timeout:60000})
await p.waitForFunction(()=>window.qa,null,{timeout:12000})
await p.evaluate(()=>{
 const {game:g,defs}=qa;g.appearance96=MareCharacterAppearance.normalize({hairStyle:'hair-swept',hairColor:'black'});g.factionId='government';g.gold=125000
 const options=['Membro da Era de Ouro','Membro do Século Perdido','Guardião das Vilas'].map((label,i)=>({label,id:['beta-golden-age','beta-seculo-perdido','drum-title-0'][i]}))
 g.displayTitles={options,selected:options[0].id};g.displayTitle=options[0]
 for(const slot of ['weapon','coat','head','legs','boots','cloak','gloves','belt','ring','necklace','charm']){
 const def=defs.findIndex(x=>x.slot===slot&&x.rarity==='epic'&&(slot!=='weapon'||x.type===g.classId));if(def<0)continue
 g.equipment[slot]=MareForge.generateItem({def,id:'vista-'+slot,level:85,rarity:'epic',plus:5},defs,()=>.44,{potential:78})
 }
 g.cosmetics={owned:['drum-0-coat','drum-0-head','drum-0-boots','drum-0-legs','drum-0-gloves'],equipped:Object.fromEntries(['head','coat','legs','boots','gloves'].map(k=>[k,'drum-0-'+k]))}
 window.example={frames:['default','bronze','prata','ouro','platina','diamante','mestre','lenda','winter-0','winter-3'],selected:'winter-0',flakes:true,beta:true,drum:true,banner:'snow-0',banners:['ocean','ember','forest','snow-0']}
 window.apply=()=>{if(!window.KzHall)return;const sheet=document.querySelector('.kp-sheet');KzHall.dress(sheet,example);let badges=document.querySelector('.kp-awards');if(badges)badges.innerHTML=KzHall.awards(example)}
 qa.openPanel('myprofile');apply()
})
await p.waitForTimeout(2000)
async function shot(name){
 await p.waitForTimeout(300)
 console.log(name,await p.evaluate(()=>[document.querySelector('.kp-state')?.hidden,document.querySelector('.kp-title')?.innerText,document.querySelector('.kp-sheet')?.scrollWidth]))
 await p.locator('#panelOverlay > .dialog').screenshot({path:'previas/'+name+'.png',timeout:4000})
}
if(process.env.OLD){
 await shot('beta-perfil')
 await p.evaluate(()=>qa.openPanel('forge'))
 await shot('beta-forja')
 assert(await p.locator('#dialogBody').innerText().then(s=>/reforja/i.test(s)))
 return
}
await p.evaluate(()=>{qa.renderPanel();apply()});await p.waitForTimeout(900);await shot('perfil')
for(const [tab,name] of [['custom','molduras'],['titles','titulos']]){
 await p.locator('[data-profile-tab="'+tab+'"]').click({timeout:3000});await p.evaluate(()=>apply());await p.waitForTimeout(1000)
 if(tab==='titles')await p.locator('[data-badge25="drum"]').hover({timeout:2000})
 await shot(name)
}
assert(await p.locator('.reg-tooltip').count())
await p.mouse.move(1,1)
await shot('hall')
const badge=p.locator('[data-badge25="beta"]').first()
await badge.dispatchEvent('pointerdown',{pointerType:'touch'})
await p.waitForTimeout(470)
assert.match(await p.locator('.reg-tooltip').innerText(),/Beta Player/)
await badge.dispatchEvent('pointerup',{pointerType:'touch'})
assert.equal(await p.locator('.reg-tooltip').count(),0)
assert(await p.evaluate(()=>['social','crew','hierarchy'].every(source=>{
 const face={id:'ex',name:'Exemplo',profileFrame:'prata',frameUntil:Date.now()+5000}
 return MareSocialUI.portrait(face,source).includes('data-moldura="prata"')&&!MareSocialUI.portrait({...face,frameUntil:1},source).includes('data-moldura')
})))
await p.locator('[data-profile-tab="custom"]').click();await p.evaluate(()=>apply())
await p.locator('.reg-grid [aria-label="Sakura"]').click()
assert(await p.locator('.reg-detail button').last().isDisabled())
await p.locator('.reg-grid [aria-label="Lenda dos Mares"]').click()
await shot('lenda')
await p.locator('.reg-grid [aria-label="Padrão"]').click()
assert(!await p.locator('.kp-stage>.regalia').count())
await p.locator('.reg-grid [aria-label="Gelo azul"]').click()
await shot('bloqueio')
await p.evaluate(()=>apply())
for(const [width,height] of [[390,844],[844,390],[1024,640]]){
 await p.setViewportSize({width,height});await p.waitForTimeout(350)
 console.log('viewport',width,await p.evaluate(()=>Array.from(document.querySelectorAll('.kp-info,.regalia-menu,.reg-grid,.kp-sheet'),e=>[e.className,e.clientWidth,e.scrollWidth,e.clientHeight,e.scrollHeight])))
 await p.screenshot({path:'previas/tela-'+width+'.png'})
}
await p.setViewportSize({width:1420,height:900})
await p.evaluate(()=>{
 const g=qa.game,h=document.querySelector('#dialogBody')
 const summary={...example,selected:'mestre',banner:'snow-1'}
 const person={...g,id:'demo',publicProfile:{summary,equipmentHidden:true}}
 document.querySelector('#dialogTitle').textContent='Perfil do personagem'
 h.innerHTML=MareDossier.render({person,hidden:true,gear:[],tab:'overview',summary,cls:'Espadachim',level:100,title:g.displayTitle.label,titles:g.displayTitles,banner:summary.banner,power:'29.756',bounty:'1.215.000',status:'Online'})
 MareDossier.mount(h,person,true)
})
await p.waitForTimeout(1200)
assert.equal(await p.locator('.kp-rail').count(),0)
assert.equal(await p.locator('.kp-sheet>.kp-stage .regalia,.kp-info>.regalia').count(),2)
assert(await p.locator('[data-kp-actor][data-ready]').count())
await shot('visitante')
await p.evaluate(()=>{qa.openPanel('inventory')})
await p.waitForTimeout(600)
await shot('inventario')
await p.evaluate(()=>{qa.openPanel('mail')})
await p.waitForTimeout(400)
await p.evaluate(()=>{
 const letters=[['drum','Lembranças de Drum','Natal de Drum'],['beta','Obrigado por participar do Beta!','Beta Player'],['paid','Restituição de Kairoseki','10 × Kairoseki de recarga'],['luffy','Recompensas de Recarga','Visual Luffy, 10 boosts de XP, 10 de drop, Chouchou e 30 dias de VIP. O período começa no resgate.'],['straw-hat-v3','Reconhecimento pela sua jornada','Chapéu de Palha do Luffy'],['coby','Visuais da sua jornada','Coby · Visual completo']].map(([k,title,label],i)=>({id:'carta-'+i,source:'system',rewardId:'launch-2026',sourceId:'oficial-25-'+k,title,message:label+(k==='luffy'?'':' · Recompensa da sua conta. Sem prazo para resgate.'),createdAt:'2026-12-25T20:00:00Z',attachments:[]}))
 document.querySelector('#dialogBody').innerHTML=qaMail({letters,pending:letters.length})
})
await shot('correio')
await p.evaluate(()=>qa.openPanel('forge'))
await shot('forja')
assert(!await p.locator('#dialogBody').innerText().then(s=>/reforja/i.test(s)))
await p.evaluate(()=>{
 const char=(name,i)=>({name,id:String(i+1),level:[86,57,81,99,72,89][i],factionId:['pirate','marine','government'][i%3],classId:['sword','gunner','healer'][i%3],power:[16230,16300,16368,16500,16152,15983][i],elo:{id:'ouro',label:'Ouro II',pointsWithinDivision:65,progress:.65},points:1165,position:7,profileFrame:['ouro','prata','winter-0','ouro','platina','bronze'][i],frameUntil:Date.now()+1e6})
 const self=char('Aurora',0),opponents=['Brisa','Norte','Ventura','Anil','Duna'].map((k,i)=>char(k,i+1))
 document.querySelector('#coliseuContent').innerHTML=MareColiseuUI.render('arena',{self,opponents,canChallenge:true,daily:{remaining:9,limit:10},hall:{id:'demo'}},{session:{available:true,controlled:true,data:{character:self}}})
 window.paint=()=>{for(const cv of document.querySelectorAll('[data-coliseu-portrait]')){
  const i=Number(cv.dataset.coliseuPortrait)-1;
  const pc=[self,...opponents][i];if(!pc)continue;
  qa.drawContactPortrait(cv,{...pc,appearance96:MareCharacterAppearance.normalize({hairStyle:['hair-swept','hair-curly','hair-short'][i%3],hairColor:['white','red','black','blonde','blue','brown'][i]})});
 }}
 paint();document.querySelector('#coliseuDialog').showModal()
})
await p.waitForTimeout(350)
for(let i=0;i<6;i++){await p.evaluate(()=>paint());await p.waitForTimeout(220)}
const frames=await p.evaluate(()=>Array.from(document.querySelector('.kz3-host').shadowRoot.querySelectorAll('.rival .face'),n=>[n.dataset.moldura,getComputedStyle(n,':after').borderImageSource,getComputedStyle(n,':after').display]))
console.log(frames)
assert(frames.length===5&&frames.every(([key,url,display])=>key&&url.includes(key)&&display!=='none'))
await p.locator('#coliseuDialog').screenshot({path:'previas/liga.png'})
console.log('errors',err.length)
assert.equal(err.length,0)
}finally{await b.close()}
})()
