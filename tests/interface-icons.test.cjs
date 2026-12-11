'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..');
const iconRoot='assets/ui/interface-icons/';
const menuIcons=[
  ['data-panel','inventory','inventory.svg'],
  ['data-panel','utilities','utilities.svg'],
  ['id','characterMenuTrigger','character.svg'],
  ['id','modesMenuTrigger','compass.svg'],
  ['data-panel','contracts','contracts.svg'],
  ['id','captainMenuTrigger','helm.svg'],
  ['data-character-section','status','character.svg'],
  ['data-character-section','talents','talents.svg'],
  ['data-character-section','achievements','achievement.svg'],
  ['data-character-section','haki','haki.svg'],
  ['data-character-section','akuma','akuma.svg'],
  ['data-character-section','swords','swords.svg'],
  ['data-character-section','hierarchy','rank.svg'],
  ['data-captain-section','journal','journal.svg'],
  ['data-captain-section','myprofile','character.svg'],
  ['data-captain-section','settings','helm.svg'],
  ['data-quick-mode','map','map.svg'],
];

function menuButtons(file){
  const html=fs.readFileSync(path.join(root,file),'utf8');
  const start=html.indexOf('<nav id="mainMenu"');
  assert.ok(start>=0,file+': principal navigation exists');
  const menu=html.slice(start,html.indexOf('</nav>',start)+6);
  return [...menu.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(match=>({
    attributes:Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(item=>[item[1],item[2]])),
    content:match[2],
  }));
}

// A stale entry document, wrong action-to-icon assignment, or missing image must
// fail here, while labels, menu roles and keyboard activation keep their owners.
for(const file of ['index.html','ui-preview.html'])test(file+': existing menu actions resolve to the same accessible SVG icons',()=>{
  const buttons=menuButtons(file);
  for(const [attribute,value,filename] of menuIcons){
    const button=buttons.find(entry=>entry.attributes[attribute]===value);
    assert.ok(button,file+': '+attribute+'='+value);
    assert.equal(button.attributes.type,'button',value+': native button remains');
    const image=/<img\b([^>]*)>/.exec(button.content);
    assert.ok(image,value+': visible icon has an image element');
    const attributes=Object.fromEntries([...image[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(entry=>[entry[1],entry[2]]));
    assert.equal(attributes.src,iconRoot+filename,value+': semantic artwork');
    assert.equal(attributes.alt,'',value+': label stays on the button or adjacent text');
    assert.ok(button.attributes['aria-label']||/<span[^>]*>[^<]+<\/span>/.test(button.content),value+': action keeps its accessible name');
    assert.ok(fs.existsSync(path.join(root,attributes.src)),attributes.src);
  }
  for(const [id,target] of [['characterMenuTrigger','characterQuickMenu'],['modesMenuTrigger','modesQuickMenu'],['captainMenuTrigger','captainQuickMenu']]){
    const button=buttons.find(entry=>entry.attributes.id===id);
    assert.equal(button.attributes['aria-controls'],target);
    assert.equal(button.attributes['aria-haspopup'],'menu');
    assert.equal(button.attributes['aria-expanded'],'false');
  }
});

// This also catches files that decode but are transparent or clipped to a few
// pixels, as happened to two older benefit icons found in the source audit.
test('every interface icon decodes with visible, unclipped art at 24 and 32 px',async()=>{
  const manifestPath=path.join(root,iconRoot,'manifest.json');
  assert.ok(fs.existsSync(manifestPath),'interface icon manifest exists');
  const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  assert.ok(manifest.icons.length>0,'manifest has exported icon files');
  for(const icon of manifest.icons){
    const source=fs.readFileSync(path.join(root,iconRoot,icon.file),'utf8');
    assert.doesNotMatch(source,/<(?:image|filter|script|foreignObject|animate)\b|\b(?:href|onload|onclick)=/i,icon.id+': declarative vectors only');
    const image=await loadImage(Buffer.from(source));
    for(const size of [24,32]){
      const canvas=createCanvas(size,size),ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0,size,size);
      const pixels=ctx.getImageData(0,0,size,size).data;
      let visible=0,edge=0;
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        if(pixels[(y*size+x)*4+3]>64){visible++;if(x===0||x===size-1||y===0||y===size-1)edge++;}
      }
      assert.ok(visible>=size,icon.id+' at '+size+'px has useful opaque strokes');
      assert.equal(edge,0,icon.id+' at '+size+'px keeps its strokes inside the viewport');
    }
  }
});
