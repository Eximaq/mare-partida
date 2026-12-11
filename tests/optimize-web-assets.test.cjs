'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');

test('published scripts keep globals, execution order and their own asset URLs while reducing transfers',async()=>{
  const {optimize}=require('../tools/optimize_web_assets.cjs');
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'kaizoku-web-build-'));
  try{
    const scripts={
      'first.js':'/* '+('source documentation '.repeat(100))+' */\n(function(root){root.trace=["first"];root.factor=4;})(globalThis);',
      'second.js':'(function(root){root.trace.push("second");root.answer=root.factor*3;})(globalThis);',
      'art.js':'(function(root){root.artURL=new URL("images/hero.png",document.currentScript.src).href;root.trace.push("art");})(globalThis);',
      'last.js':'(function(root){root.trace.push("last");})(globalThis);',
    };
    for(const [name,source] of Object.entries(scripts))await fs.writeFile(path.join(root,name),source);
    await fs.writeFile(path.join(root,'a.css'),'.label { color: red; padding: 0px 0px 0px 0px; }');
    await fs.writeFile(path.join(root,'b.css'),'.label { color: green; background: url("images/paper.png"); }');
    await fs.writeFile(path.join(root,'index.html'),'<html><head><link rel="stylesheet" href="a.css"><link rel="stylesheet" href="b.css">'+Object.keys(scripts).map(name=>`<script defer src="${name}?v=approved"></script>`).join('')+'</head><body></body></html>');
    const report=await optimize(root,{pages:['index.html']});
    const html=await fs.readFile(path.join(root,'index.html'),'utf8');
    const urls=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>m[1]);
    assert.ok(urls.length<4,'adjacent safe scripts should share one request');
    const context=vm.createContext({URL,document:{currentScript:null}});
    for(const url of urls){context.document.currentScript={src:'https://game.example/preview/'+url};vm.runInContext(await fs.readFile(path.join(root,url.split('?')[0]),'utf8'),context);}
    assert.deepEqual(Array.from(context.trace),['first','second','art','last']);
    assert.equal(context.answer,12);
    assert.equal(context.artURL,'https://game.example/preview/images/hero.png');
    assert.ok(urls.some(url=>url.startsWith('art.js?v=')),'asset loaders retain their currentScript identity');
    assert.ok(report.pages[0].scriptBytesAfter<report.pages[0].scriptBytesBefore);
    const cssURLs=[...html.matchAll(/<link[^>]+href="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(cssURLs.length,1);
    const css=await fs.readFile(path.join(root,cssURLs[0].split('?')[0]),'utf8');
    assert.ok(css.indexOf('red')<css.indexOf('green'),'the later cascade still wins');
    assert.match(css,/images\/paper\.png/);
    assert.equal(await fs.readFile(path.join(root,'first.js'),'utf8'),scripts['first.js'],'original files remain available to direct consumers');
  }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('blocking scripts, mobile media rules and content revisions remain separate',async()=>{
  const {optimize}=require('../tools/optimize_web_assets.cjs');
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'kaizoku-web-revisions-'));
  try{
    for(const name of ['first','last'])await fs.writeFile(path.join(root,name+'.js'),`(function(root){root.${name}=1;})(globalThis);`);
    await fs.writeFile(path.join(root,'boot.js'),'(function(root){root.boot=true;})(globalThis);');
    await fs.writeFile(path.join(root,'mobile.css'),'body { color: red; }');
    const html='<html><head><link rel="stylesheet" href="mobile.css" media="(max-width: 760px)"><script defer src="first.js"></script><script src="boot.js"></script><script defer src="last.js"></script></head></html>';
    await fs.writeFile(path.join(root,'index.html'),html);
    await optimize(root,{pages:['index.html']});
    const first=await fs.readFile(path.join(root,'index.html'),'utf8');
    assert.match(first,/<script src="boot\.js\?v=/);
    assert.match(first,/media="\(max-width: 760px\)"/);
    await fs.writeFile(path.join(root,'first.js'),'(function(root){root.first=2;})(globalThis);');
    await fs.writeFile(path.join(root,'index.html'),html);
    await optimize(root,{pages:['index.html']});
    const second=await fs.readFile(path.join(root,'index.html'),'utf8');
    assert.notEqual(first,second,'changed production code must invalidate the requested URL');
  }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('optimized V6 draws approved source pixels without restoring the retired native pipeline',async()=>{
  const {optimize}=require('../tools/optimize_web_assets.cjs');
  const {createCanvas,loadImage}=require('@napi-rs/canvas');
  const {pathToFileURL,fileURLToPath}=require('node:url');
  const repository=path.resolve(__dirname,'..');
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'kaizoku-v6-publish-'));
  try{
    const html=await fs.readFile(path.join(repository,'index.html'),'utf8');
    const modules=[...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)(?:\?[^\"]*)?"[^>]*>/g)]
      .map(match=>match[1]).filter(name=>name.startsWith('player-v6/')||
        ['player-v6-runtime.js','player-visual.js','player-v6-release.js'].includes(name));
    for(const name of modules){
      const target=path.join(root,name);await fs.mkdir(path.dirname(target),{recursive:true});
      await fs.copyFile(path.join(repository,name),target);
    }
    // Stray historical source files must never insert a second renderer's
    // transport into the published entry point.
    const historical=path.join(root,'tools/rework-weapon-layers-hd/index.json');
    await fs.mkdir(path.dirname(historical),{recursive:true});
    await fs.writeFile(historical,JSON.stringify({unused:'historical metadata'}));
    await fs.writeFile(path.join(root,'index.html'),'<html><head>'+modules.map(name=>`<script defer src="${name}"></script>`).join('\n')+'</head></html>');
    const report=await optimize(root,{pages:['index.html']});
    const published=await fs.readFile(path.join(root,'index.html'),'utf8');
    const context=vm.createContext({URL,console,setTimeout,clearTimeout});
    for(const match of published.matchAll(/<script[^>]+src="([^"?]+)/g)){
      vm.runInContext(await fs.readFile(path.join(root,match[1]),'utf8'),context,{filename:match[1]});
    }
    assert.equal(context.MareNativeIndexTransport,undefined,'historical sources must not revive the retired renderer transport');
    assert.deepEqual(report.metadata,[]);
    const manifest=JSON.parse(await fs.readFile(path.join(repository,'assets/player-v6/manifest.json'),'utf8'));
    const runtime=context.MarePlayerV6Runtime.create({manifest,profile:'economy',createCanvas,
      baseURL:pathToFileURL(repository+path.sep).href,loadImage:url=>loadImage(fileURLToPath(url))});
    assert.equal(await runtime.ready,true);
    const player={classId:'sword',appearance96:{gender:'feminino',hairStyle:'hair-bob'},equipment:{weapon:{def:0}}};
    const frame={direction:'south',action:'attack',progress:.45,time:0,x:130,y:205};
    assert.equal(await runtime.prepare(player,frame),true);
    const canvas=createCanvas(260,240),ctx=canvas.getContext('2d');
    assert.equal(runtime.draw(ctx,player,frame),true);
    assert.ok(ctx.getImageData(0,0,260,240).data.some((value,index)=>index%4===3&&value>0),
      'the optimized runtime must draw the existing WebP art');
    assert.ok(report.pages[0].scriptBytesAfter<report.pages[0].scriptBytesBefore);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('standalone asset loaders keep private build helpers out of the shared global scope',async()=>{
  const {optimize}=require('../tools/optimize_web_assets.cjs');
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'kaizoku-web-scope-'));
  try{
    const sources={
      'one.js':'(function(root){const url=document.currentScript.src;function create({makeCanvas=()=>({width:96})}={}){return {url,canvas:makeCanvas()};}root.firstProvider={create};})(globalThis);',
      'two.js':'(function(root){const ownURL=document.currentScript.src;function select(value){return value+1;}function create(value){return {value:select(value),url:ownURL};}root.secondProvider={create};})(globalThis);',
      'globals.js':'var publishedValue=12;function publishedName(){return publishedValue;}',
    };
    for(const [name,source] of Object.entries(sources))await fs.writeFile(path.join(root,name),source);
    await fs.writeFile(path.join(root,'index.html'),Object.keys(sources).map(name=>`<script defer src="${name}"></script>`).join('\n'));
    await optimize(root,{pages:['index.html']});
    const html=await fs.readFile(path.join(root,'index.html'),'utf8');
    const context=vm.createContext({document:{currentScript:null}});
    for(const match of html.matchAll(/src="([^"?]+)/g)){
      context.document.currentScript={src:'https://game.example/'+match[1]};
      vm.runInContext(await fs.readFile(path.join(root,match[1]),'utf8'),context);
    }
    assert.deepEqual(Object.keys(context).sort(),['document','firstProvider','publishedName','publishedValue','secondProvider'].sort(),'publishing must not add global helper aliases that another script can overwrite');
    assert.equal(context.firstProvider.create().canvas.width,96);
    assert.equal(context.firstProvider.create().url,'https://game.example/one.js');
    assert.equal(context.secondProvider.create(2).value,3);
    assert.equal(context.publishedName(),12);
    assert.equal(context.publishedName.name,'publishedName');
  }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('the main game keeps the established diagnostic instrumentation contract',async()=>{
  const {optimize}=require('../tools/optimize_web_assets.cjs');
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'kaizoku-game-diagnostics-'));
  const source='(function(){\n  let steps=0;\n  function tick(dt){steps+=dt;}\n  window.__mareDiagnostics=()=>steps;\n})();\n';
  try{
    await fs.writeFile(path.join(root,'game.js'),source);
    await fs.writeFile(path.join(root,'index.html'),'<script defer src="game.js?v=original"></script>');
    await optimize(root,{pages:['index.html']});
    const published=await fs.readFile(path.join(root,'game.js'),'utf8');
    assert.equal(published,source,'browser motion and map probes need the same lexical anchors and scope');
    const instrumented=published.replace('  window.__mareDiagnostics=','  window.motionProbe=tick;\n  window.__mareDiagnostics=');
    const context=vm.createContext({window:{}});vm.runInContext(instrumented,context);
    context.window.motionProbe(2);
    assert.equal(context.window.__mareDiagnostics(),2,'the existing probe must still control the real tick closure');
    assert.match(await fs.readFile(path.join(root,'index.html'),'utf8'),/src="game\.js\?v=[a-f0-9]{16}"/);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
