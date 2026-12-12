'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..');
const iconRoot='assets/ui/hud-icons/';
const menuIcons=[
  ['data-panel','inventory','inventory.webp'],
  ['data-panel','utilities','utilities.webp'],
  ['id','characterMenuTrigger','character.webp'],
  ['id','modesMenuTrigger','compass.webp'],
  ['data-panel','contracts','contracts.webp'],
  ['id','captainMenuTrigger','helm.webp'],
  ['data-character-section','status','character.webp'],
  ['data-character-section','talents','talents.webp'],
  ['data-character-section','achievements','achievement.webp'],
  ['data-character-section','haki','haki.webp'],
  ['data-character-section','akuma','akuma.webp'],
  ['data-character-section','swords','swords.webp'],
  ['data-character-section','hierarchy','rank.webp'],
  ['data-captain-section','journal','journal.webp'],
  ['data-captain-section','myprofile','character.webp'],
  ['data-captain-section','settings','helm.webp'],
  ['data-quick-mode','map','map.webp'],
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
for(const file of ['index.html','ui-preview.html'])test(file+': existing menu actions resolve to the approved accessible WebP icons',()=>{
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
test('every approved interface icon retains its bytes and visible transparent art at 24 and 32 px',async()=>{
  const manifestPath=path.join(root,iconRoot,'manifest.json');
  assert.ok(fs.existsSync(manifestPath),'interface icon manifest exists');
  const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  assert.equal(manifest.icons.length,79,'all reviewed HUD and class icons are delivered');
  for(const icon of manifest.icons){
    const source=fs.readFileSync(path.join(root,iconRoot,icon.file));
    assert.equal(source.toString('ascii',0,4),'RIFF',icon.id+': valid WebP container');
    assert.equal(source.toString('ascii',8,12),'WEBP',icon.id+': delivered format');
    assert.equal(createHash('sha256').update(source).digest('hex'),icon.sha256,icon.id+': reviewed bytes');
    const image=await loadImage(source);
    assert.equal(image.width,96,icon.id+': HUD resolution');
    assert.equal(image.height,96,icon.id+': square canvas');
    for(const size of [24,32]){
      const canvas=createCanvas(size,size),ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0,size,size);
      const pixels=ctx.getImageData(0,0,size,size).data;
      let visible=0,transparent=0;
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        const alpha=pixels[(y*size+x)*4+3];
        if(alpha>64)visible++;
        if(alpha===0)transparent++;
      }
      assert.ok(visible>=size,icon.id+' at '+size+'px has useful opaque strokes');
      assert.ok(transparent>=size*size*.15,icon.id+' at '+size+'px keeps an isolated transparent silhouette');
      for(const [x,y] of [[0,0],[size-1,0],[0,size-1],[size-1,size-1]]){
        assert.equal(pixels[(y*size+x)*4+3],0,icon.id+': no opaque background at the corners');
      }
    }
  }
});
