'use strict';
// Strategy presentation only: the API is local and portraits deliberately use
// the shipped initials fallback. Map, flags, vessels, CSS and interactions are real.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright'),W=require('../kingdom-war.js');
const ROOT=path.resolve(__dirname,'..'),OUT=process.env.MARE_QA_DIR||'/tmp/kingdom-war-strategy-qa';
const now=Date.now(),commands=[];
const flag=(base,mark)=>Array.from({length:1024},(_,i)=>{
  const x=i%32,y=Math.floor(i/32);
  return x<2||x>29||y<2||y>29?'0':x===y||x+y===31||x>12&&x<19&&y>8&&y<24?mark:base;
}).join('');
const facilities=hull=>({hull,infirmary:2,galley:2,command:3,workshop:2,navigation:2,warehouse:1});
const crews=[
  {id:'red',name:'Piratas do Horizonte',tag:'PDH',faction:'pirate',flag:flag('3','2'),facilities:facilities(4),shipAppearance:'corsair'},
  {id:'blue',name:'Frota Azul',tag:'FA',faction:'marine',flag:flag('8','e'),facilities:facilities(5),shipAppearance:'naval'},
  {id:'green',name:'Aurora Livre',tag:'AL',faction:'revolutionary',flag:flag('6','5'),facilities:facilities(2),shipAppearance:'classic'},
  {id:'white',name:'Justiça dos Mares',tag:'JM',faction:'government',flag:flag('e','1'),facilities:facilities(3),shipAppearance:'classic'}
].map(c=>({...c,valid:true,ally:null}));
const roster=['Capitão','Miranda','Takeshi','Luna','Kai','Isabela','Ravi','Alana','Sora','Hugo','Namiya','Breno'].map((name,i)=>({
  id:'p'+i,name,level:80+i,classId:['sword','gunner','healer','brawler','strategist','rogue'][i%6],crew:'red',present:true,online:i!==4,
  state:i===2?'garrison':i===3?'returning':'available',at:i===2?'dawn':null
}));
const state={now,phase:'open',times:{id:'visual-fixture',start:now-60000,cutoff:now+600000,finish:now+1200000,nextPrepare:now+86400000},
  crews,roster,arena:null,offers:[],support:[],notes:[],me:{id:'p0',crew:'red',leader:true,registered:true,roster:roster.map(p=>p.id),player:{present:true}},
  islands:W.islands.map(({id})=>{
    const owner={dawn:'red',shells:'blue',syrup:'green',loguetown:'blue',kumate:'white'}[id]||null;
    const garrison=id==='dawn'?[roster[2]]:id==='loguetown'?[{id:'b1',name:'Atlas',crew:'blue',classId:'sword',level:102,online:true},{id:'b2',name:'Serena',crew:'blue',classId:'healer',level:98,online:true}]:[];
    return {id,owner,confirmed:owner,garrison,queue:[],battle:null,window:null,frozen:false};
  }),
  voyages:[{id:'p7',name:'Alana',crew:'red',journey:{from:'port',to:'dawn',kind:'garrison',startedAt:now-45000,arrivesAt:now+75000}},
    {id:'g3',name:'Ayla',crew:'green',journey:{from:'syrup',to:'port',kind:'return',startedAt:now-50000,arrivesAt:now+70000}}]
};
const styles=['ui-tokens.css','styles.css','ui-nautical.css','ui-components.css','ui-hud.css','ui-screens.css','ui-responsive.css','kingdom-war-ui.css','kingdom-war-voyages.css','crew-vessel.css'];
const scripts=['kingdom-war.js','crew-flag.js','crew-vessel.js','kingdom-war-voyages.js','kingdom-war-ui.js'];
const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  styles.map(src=>'<link rel="stylesheet" href="/'+src+'">').join('')+
  '<style>@font-face{font-family:"Source Serif 4";src:url(/assets/ui/war-v4/fonts/source-serif-4-bold.woff2);font-weight:700}@font-face{font-family:"Source Sans 3";src:url(/assets/ui/war-v4/fonts/source-sans-3.woff2);font-weight:200 900}body{margin:0;background:#07151b}#fixture-menu{position:absolute;inset:20px auto auto 20px}</style>'+
  '<body><div id="fixture-menu"><button id="modesMenuTrigger">Modos</button><nav id="modesQuickMenu"></nav></div><script>window.MareGameSession={controlled:true,data:{character:{id:"p0"}},api:async()=>fetch("/fixture-war").then(r=>r.json()),command:async(action,payload)=>fetch("/fixture-command",{method:"POST",body:JSON.stringify({action,payload})})};</script>'+
  scripts.map(src=>'<script defer src="/'+src+'"></script>').join('')+'</body></html>';

(async()=>{
  fs.mkdirSync(OUT,{recursive:true});
  const types={'.css':'text/css','.js':'text/javascript','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
  const server=http.createServer((req,res)=>{
    const name=new URL(req.url,'http://fixture.local').pathname;
    if(name==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
    if(name==='/fixture-war'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({...state,now:Date.now()}));return;}
    if(name==='/fixture-command'){let body='';req.on('data',part=>body+=part);req.on('end',()=>{commands.push(JSON.parse(body));res.end('{}');});return;}
    const file=path.resolve(ROOT,'.'+name);
    if(!file.startsWith(ROOT+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
    res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH}),page=await browser.newPage(),errors=[];
  try{
    page.on('pageerror',error=>errors.push(error.message));
    await page.setViewportSize({width:1440,height:900});
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.locator('.war-entry').click();
    await page.locator('[data-war-island=loguetown]').waitFor();
    const dialog=page.locator('.kingdom-war');
    const fit=async()=>assert(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1),'the current strategy view fits without dialog scroll');
    const snap=async name=>{
      await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll('.kingdom-war img')].map(img=>img.decode().catch(()=>{})));});
      if(await page.locator('.war-map').isVisible()){
        assert(await page.locator('.war-map').evaluate(map=>{
          const frame=map.getBoundingClientRect();
          return [...map.querySelectorAll('.war-pin')].every(pin=>{const r=pin.getBoundingClientRect();return r.left>=frame.left&&r.right<=frame.right&&r.bottom<=frame.bottom;});
        }),'every island caption stays inside the map');
        await waitForFleets();
        const sails=await page.locator('.war-voyage .crew-ship-sails').evaluateAll(async layers=>{
          await Promise.all(layers.map(async layer=>{
            const url=getComputedStyle(layer).maskImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
            if(!url)throw new Error('The shared sail mask is missing');
            const mask=new Image();mask.src=url;await mask.decode();
          }));
          return layers.map(layer=>({designs:layer.querySelectorAll('.crew-ship-sail-design').length,
            shading:!!layer.querySelector('.crew-ship-sail-shading'),flag:!!layer.parentElement.querySelector('.crew-ship-flag img')}));
        });
        assert.equal(sails.length,2,'both fleets use the shared full-sail renderer');
        assert(sails.every(sail=>sail.designs>0&&sail.shading&&sail.flag),'sail design, shading and mast flag stay connected');
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert(await page.locator('.war-map').evaluate(map=>{
          const frame=map.getBoundingClientRect(),boats=[...map.querySelectorAll('.war-voyage')].map(boat=>boat.getBoundingClientRect());
          const [a,b]=boats;
          return boats.every(r=>r.left>=frame.left&&r.right<=frame.right&&r.top>=frame.top&&r.bottom<=frame.bottom)&&
            (a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);
        }),'nearby fleets stay separate and the full ship fits inside the map');
      }
      await page.screenshot({path:path.join(OUT,name+'.png'),animations:'disabled'});
    };
    assert.equal(await page.locator('[data-war-island]').count(),9);
    const waitForFleets=()=>page.waitForFunction(()=>document.querySelectorAll('.war-voyage .crew-ship-sails').length===2,null,{timeout:10000});
    await waitForFleets();
    assert.equal(await page.locator('.war-voyage .crew-ship-scene').count(),2);
    assert.equal(await page.locator('[data-war-island=loguetown] .war-owner-faction').textContent(),'Marinha');
    await fit();await snap('kingdom-map-desktop');
    for(const viewport of [{width:1280,height:720},{width:390,height:844},{width:360,height:740}]){
      await page.setViewportSize(viewport);await fit();await snap('kingdom-map-'+viewport.width);
    }
    await page.setViewportSize({width:1440,height:900});
    await page.locator('[data-war-island=orange]').click();
    await page.locator('[data-war-op=select-attack]').click();
    assert.equal(await page.locator('[name=war-member]').count(),6);
    await page.locator('[data-war-op=select-all]').click();
    assert.equal(await page.locator('[data-war-selection-count]').textContent(),'9/12');
    await page.locator('[data-war-op=roster-next]').click();
    assert(await page.locator('[name=war-member][value=p7]').isChecked());
    await fit();await snap('kingdom-selection-desktop');
    await page.setViewportSize({width:1280,height:720});await fit();await snap('kingdom-selection-laptop');
    for(const viewport of [{width:390,height:844},{width:360,height:740}]){
      await page.setViewportSize(viewport);
      assert(await page.locator('.war-map').isHidden());
      await fit();await snap('kingdom-selection-'+viewport.width);
    }
    await page.locator('[data-war-op=apply]').click();
    await page.waitForFunction(()=>!document.querySelector('[data-war-op=apply]'));
    assert.deepEqual(commands,[{action:'war.execute',payload:{op:'attack',territory:'orange',members:['p0','p1','p5','p6','p7','p8','p9','p10','p11']}}]);
    await page.setViewportSize({width:390,height:844});
    await page.locator('[data-war-island=loguetown]').click();
    await fit();await snap('kingdom-map-mobile');
    assert(await page.locator('.war-garrison').isVisible());
    assert.match(await page.locator('.war-garrison').textContent(),/Atlas.*Serena/);
    const broken=await page.locator('.kingdom-war img').evaluateAll(images=>images.filter(img=>!img.complete||!img.naturalWidth).map(img=>img.getAttribute('src')));
    assert.deepEqual(broken,[],'the strategy reuses complete local artwork');
    assert.deepEqual(errors,[]);
    console.log('Strategy map and paged orders verified at desktop, laptop and two mobile sizes. Screenshots: '+OUT);
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
