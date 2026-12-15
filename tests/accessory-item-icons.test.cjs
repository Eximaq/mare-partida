'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const art=require('../item-art.js');
const defs=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;

test('all thirty accessory identities resolve to their own transparent WebP assets',()=>{
 const resolved=[];
 for(let id=276;id<=305;id++){
  const expected='assets/ui/accessory-sets/accessory-'+id+'.webp';
  for(const key of [id,'item-'+id,defs[id].id,{def:id},defs[id]])assert.equal(art.path(key),expected,defs[id].name);
  assert.equal(art.pathForLegacy(defs[id].icon_path+'?cache=v2'),expected);
  assert(art.isApprovedPath(expected),'the renderer must accept the registered inventory URL');
  const bytes=fs.readFileSync(path.join(__dirname,'..',expected));
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  resolved.push(expected);
 }
 assert.equal(new Set(resolved).size,30);
});

test('unknown accessory paths remain outside the item renderer allowlist',()=>{
 assert.equal(art.isApprovedPath('assets/ui/accessory-sets/unknown.webp'),false);
 assert.equal(art.pathForLegacy('assets/ui/accessory-sets/unknown.webp'),null);
});
