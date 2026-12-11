'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fixture:playerFixture,ROOT}=require('./player-v6-fixture.cjs');
const atlases=Object.fromEntries(['luffy','coby','zoro'].map(id=>[id,require('../../assets/skins/visual-completo/'+id+'/atlas.json')]));
const rendererModules=['luffy-animation.js','visual-completo-luffy.js','coby-animation.js','visual-completo-coby.js','visual-completo-renderer.js'];
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({assetState='ready',rendererScripts=rendererModules}={}){
  const imageWaiters=[],images=[],received=[];
  class Image{
    set src(value){this.url=value;images.push(value);}
    async decode(){
      const id=Object.keys(atlases).find(id=>this.url.includes('/'+id+'/'));
      const source=Object.values(atlases[id]?.sources||{}).find(s=>this.url.split('?')[0].endsWith(s.file));
      assert.ok(source,'the actual skin renderer requests a source declared by its atlas: '+this.url);
      const state=typeof assetState==='function'?assetState(source,id):assetState;
      if(state==='failed')throw Error('Fixture image unavailable');
      if(state==='pending')await new Promise(resolve=>imageWaiters.push(resolve));
      [this.naturalWidth,this.naturalHeight]=source.size;
    }
  }
  const box={URL,AbortController,setTimeout,clearTimeout,Date,performance:{now:()=>1000},Image,console:{error(){}},
    fetch:async input=>{const url=new URL(input,'https://fixture.test/');const id=Object.keys(atlases).find(id=>url.pathname.endsWith('/'+id+'/atlas.json'));
      return {ok:!!id,status:id?200:404,json:async()=>atlases[id]};}};
  for(const file of rendererScripts)vm.runInNewContext(fs.readFileSync(path.join(ROOT,file),'utf8'),box,{filename:file});
  const renderer=box.MareVisualCompletoRenderer,draw=renderer.draw;
  renderer.draw=(ctx,player,options)=>{received.push({...options});return draw(ctx,player,options);};
  const f=playerFixture({renderer});box.MarePlayerVisual=f.Visual;
  const ctx={canvas:{width:320,height:400},skinDraws:[],save(){},restore(){},translate(){},rotate(){},scale(){},
    beginPath(){},moveTo(){},lineTo(){},closePath(){},clip(){},clearRect(){},
    drawImage(image){assert.ok(image.url,'a complete skin cannot silently draw the modular human body');this.skinDraws.push(image.url);}};
  return {...f,box,core:f.createCore(),renderer,ctx,imageWaiters,images,received,atlases};
}
module.exports={fixture,atlases,rendererModules,settle};
