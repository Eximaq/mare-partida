'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
require('./rework-integration-support.cjs');
const Native=require('../player-rework-native-hd.js');

test('native renderers share index requests and parsing without sharing player state',async()=>{
  // Keep the real renderer dependencies; only the network boundary is replaced.
  const previous=global.fetch,requests=new Map(),parses=new Map();
  global.fetch=async url=>{
    const name=new URL(url).pathname.replace(/^\/shared\//,'');
    requests.set(name,(requests.get(name)||0)+1);
    return {ok:true,json:async()=>{
      parses.set(name,(parses.get(name)||0)+1);
      const file=path.join(root,name);
      return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
    }};
  };
  try{
    const a=Native.create({baseURL:'https://native-cache.test/shared/'});
    const b=Native.create({baseURL:'https://native-cache.test/shared/'});
    await Promise.all([a.ready,b.ready]);
    assert.equal(a.snapshot().state,'ready');
    assert.equal(b.snapshot().state,'ready');
    const actor={appearance96:{gender:'masculino',hairStyle:'original'},equipment:{}};
    const pose={action:'idle',direction:'south'};
    assert.equal(a.select(actor,pose).id,b.select(actor,pose).id);
    assert.ok(requests.size>10,'exercise the real native dependency graph');
    for(const [name,count] of requests)assert.equal(count,1,'duplicate HTTP request: '+name);
    for(const [name,count] of parses)assert.equal(count,1,'duplicate JSON parsing: '+name);
    const c=Native.create({baseURL:'https://native-cache.test/shared/'});
    await c.ready;
    assert.equal(c.snapshot().state,'ready');
    for(const count of requests.values())assert.equal(count,1,'reuse parsed indexes for a later renderer');
    assert.equal(a.snapshot().last,null);
    assert.equal(c.snapshot().last,null);
  }finally{global.fetch=previous;}
});

test('a failed native index request can recover in a later renderer',async()=>{
  const previous=global.fetch;
  let baseRequests=0;
  global.fetch=async url=>{
    const name=new URL(url).pathname.replace(/^\/recover\//,'');
    if(name==='tools/rework-base-hd/index.json'&&++baseRequests===1)return {ok:false,status:503};
    return {ok:true,json:async()=>{
      const file=path.join(root,name);
      return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
    }};
  };
  try{
    const first=Native.create({baseURL:'https://native-cache.test/recover/'});
    await first.ready;assert.equal(first.snapshot().state,'failed');
    const recovered=Native.create({baseURL:'https://native-cache.test/recover/'});
    await recovered.ready;assert.equal(recovered.snapshot().state,'ready');
    assert.equal(baseRequests,2);
  }finally{global.fetch=previous;}
});

test('lobby starts compositor scripts while its manifests are still downloading',async()=>{
  let releaseManifests;
  const manifests=new Promise(resolve=>{releaseManifests=resolve;});
  const scripts=[],requests=new Map();
  const sandbox={URL,performance,AbortController,setTimeout,console,Promise,
    MareCharacterAppearance:require('../character-appearance.js')};
  sandbox.window=sandbox;
  const context=vm.createContext(sandbox);
  sandbox.fetch=async url=>{
    const name=new URL(url).pathname.replace(/^\//,'');
    requests.set(name,(requests.get(name)||0)+1);
    if(!name.endsWith('player-pack.json'))await manifests;
    return {ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,name),'utf8'))};
  };
  sandbox.document={createElement:()=>({}),head:{append(node){
    scripts.push(node.src);
    const name=new URL(node.src).pathname.replace(/^\//,'');
    vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),context,{filename:name});
    queueMicrotask(()=>node.onload());
  }}};
  vm.runInContext(fs.readFileSync(path.join(root,'paper-doll-96-lobby.js'),'utf8'),context);
  const first=sandbox.MarePaperDoll96Lobby.create({baseURL:'https://lobby-load.test/'});
  const second=sandbox.MarePaperDoll96Lobby.create({baseURL:'https://lobby-load.test/'});
  await new Promise(resolve=>setImmediate(resolve));
  try{
    assert.equal(scripts.length,8,'do not wait for all manifests before requesting the compositor');
    assert.equal(new Set(scripts).size,8,'concurrent lobby instances must not insert duplicate scripts');
    for(const count of requests.values())assert.equal(count,1,'share release/manifest network and JSON parse');
  }finally{
    releaseManifests();
    await Promise.all([first.ready,second.ready]);
  }
  assert.equal(first.snapshot().state,'ready');
  assert.equal(second.snapshot().state,'ready');
});
