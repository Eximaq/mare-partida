'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const ROOT=path.resolve(__dirname,'..'),prefix='prototypes/maps/alabasta/';
const modules=[prefix+'map-data.js',prefix+'terrain.js',prefix+'ambient.js','alabasta-living.js'];
test('both entrypoints construct a ready Alabasta renderer from the shared environment sources',async()=>{
  const images=Object.fromEntries(await Promise.all(['structures','nature','props','materials'].map(async key=>[key,await loadImage(path.join(ROOT,prefix,'assets/alabasta-'+key+'.png'))])));
  for(const page of ['index.html','ui-preview.html']){
    const document={hidden:false,currentScript:{src:'https://example.test/alabasta-living.js'},createElement:()=>createCanvas(1,1)};
    const context=vm.createContext({document,URL});
    const scripts=[...fs.readFileSync(path.join(ROOT,page),'utf8').matchAll(/<script\b[^>]*src="([^"]+)"[^>]*>/g)]
      .map(m=>m[1].split('?')[0]).filter(p=>modules.includes(p));
    for(const file of scripts)vm.runInContext(fs.readFileSync(path.join(ROOT,file),'utf8'),context,{filename:file});
    assert.equal(typeof context.MareAlabastaLiving?.create,'function',page+' installs the complete modular dependency chain');
    const api=context.MareAlabastaLiving.create({images,createCanvas,document});await api.prepare();
    assert.equal(api.state(),'ready');assert(api.props().length>60);
    const ctx=createCanvas(390,844).getContext('2d');ctx.translate(-1300,-1200);
    assert.equal(api.ground(ctx,{x:1300,y:1200},390,844,3,false),true);assert.equal(ctx.getImageData(40,40,1,1).data[3],255);
  }
});
test('real Pages copy loops export nested Alabasta modules and original sheets',()=>{
  const out=fs.mkdtempSync(path.join(os.tmpdir(),'alabasta-package-'));
  try{
    const source=`import ast,pathlib,shutil,json,sys\nROOT=pathlib.Path(${JSON.stringify(ROOT)})\nOUT=pathlib.Path(${JSON.stringify(out)})\ntree=ast.parse((ROOT/'tools/build_pages.py').read_text())\nnames={'web_files','art_paths'}\nsys.path.insert(0,str(ROOT/'tools'))\nfrom player_v6_release import MODULES as PLAYER_V6_MODULES\nscope={'ROOT':ROOT,'OUT':OUT,'shutil':shutil,'PLAYER_V6_MODULES':PLAYER_V6_MODULES}\nassigns=[n for n in tree.body if isinstance(n,(ast.Assign,ast.AugAssign)) and any(isinstance(t,ast.Name) and t.id in names|{'living_world_modules'} for t in (n.targets if isinstance(n,ast.Assign) else [n.target]))]\nexec(compile(ast.Module(body=assigns,type_ignores=[]),'builder-lists','exec'),scope)\nfor name in names: scope[name]=[p for p in scope[name] if p=='alabasta-living.js' or p.startswith('prototypes/maps/alabasta/')]\nloops=[n for n in tree.body if isinstance(n,ast.For) and isinstance(n.iter,ast.Name) and n.iter.id in names]\nexec(compile(ast.Module(body=loops,type_ignores=[]),'builder-copy','exec'),scope)\nprint(json.dumps(sorted(p.relative_to(OUT).as_posix() for p in OUT.rglob('*') if p.is_file())))`;
    const copied=JSON.parse(execFileSync('python',['-c',source],{cwd:ROOT,encoding:'utf8'}));
    for(const file of [...modules,...['structures','nature','props','materials'].map(key=>prefix+'assets/alabasta-'+key+'.png')]){
      assert(copied.includes(file),file+' is shipped');
      assert.equal(Buffer.compare(fs.readFileSync(path.join(ROOT,file)),fs.readFileSync(path.join(out,file))),0);
    }
    assert(copied.every(p=>!p.includes('luffy')),'environment does not introduce character-art dependencies');
  }finally{fs.rmSync(out,{recursive:true,force:true});}
});
