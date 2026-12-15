'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),art=require('../item-art.js');
const catalog=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
test('all five Strength Pearl levels use the fist artwork through numeric, pearl and legacy identities',()=>{
 const files=[];
 for(let level=1;level<=5;level++){
  const id=32+level,expected='assets/ui/strength-pearls/pearl-for-'+level+'.webp';
  for(const key of [id,'item-'+id,'pearl_for_'+level,{pearlId:'pearl_for_'+level},{def:id}])assert.equal(art.path(key),expected);
  assert.equal(art.pathForLegacy('assets/ui/items-hd/pearl_for_'+level+'.png'),expected);
  assert.equal(art.pathForLegacy('assets/ui/items-pixellab/pearl_for_'+level+'.png'),expected);
  const bytes=fs.readFileSync(path.join(__dirname,'..',expected));
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  files.push(createHash('sha256').update(bytes).digest('hex'));
 }
 assert.equal(new Set(files).size,5,'level ornaments retain distinct artwork');
});
test('adding pearl symbols changes no item attributes, prices, identities or prior definitions',()=>{
 assert.equal(createHash('sha256').update(JSON.stringify(catalog.slice(0,276))).digest('hex'),'97cd4b68b664e1161d68bc851168fda9caa993e85d0d2ff0e7e6b08b61173cbb');
 for(const id of [38,43,48,53])assert.equal(art.path(id),'assets/ui/items-approved/item-'+id+'.png');
});
