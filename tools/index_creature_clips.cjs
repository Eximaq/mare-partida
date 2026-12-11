#!/usr/bin/env node
'use strict';
// Read the production catalogs in their dependency order. No image loads or combat simulation.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const scripts=Object.freeze([
 'sprite-combat-v2-data.js','dungeon-boss-art-data.js','cp9-sprites.js',
 'thriller-sprites.js','enies-dungeon-art.js','sabaody-sprites.js',
 'sabaody-dungeon-art.js','marineford-sprites.js','prepared-dungeon-boss-art-data.js',
 'daily-sword-boss-art-data.js','sprite-combat-v2.js'
]);
const timingFields=Object.freeze(['fps','loop','impact_frame','playback_start','playback_frames','playback_seconds','loop_start','loop_end']);
function collectClips(actors){
 const images={};let clips=0;
 for(const [id,entry]of Object.entries(actors))for(const [action,directions]of Object.entries(entry.clips||{}))for(const [direction,clip]of Object.entries(directions)){
  const {image,size,frames}=clip;
  if(typeof image!=='string'||!/^assets\/sprites-combat-v2\/[a-z0-9-]+\/[a-zA-Z0-9_.-]+\.(png|webp)$/.test(image)||
     !Number.isInteger(size)||size<=0||!Number.isInteger(frames)||frames<=0)
   throw Error(`Invalid creature clip: ${id}/${action}/${direction}`);
  const previous=images[image];
  if(previous&&(previous.size!==size||previous.frames!==frames))throw Error(`Conflicting creature cell geometry: ${image}`);
  const record=previous||(images[image]={size,frames,consumers:[]});
  const consumer={id,action,direction};for(const field of timingFields)if(clip[field]!==undefined)consumer[field]=clip[field];
  record.consumers.push(consumer);clips++;
 }
 return {actors:Object.keys(actors).length,clips,images};
}
function inventory(directory=path.resolve(__dirname,'..')){
 const context=vm.createContext({console});
 for(const file of scripts)vm.runInContext(fs.readFileSync(path.join(directory,file),'utf8'),context,{filename:file,timeout:5000});
 // CP9 is deliberately a separate registry in the live resolver; include both registries.
 return collectClips({...context.MareSpriteCombatV2Data,...context.MareCp9SpriteData});
}
module.exports={scripts,collectClips,inventory};
if(require.main===module){
 try{process.stdout.write(JSON.stringify(inventory(process.argv[2]?path.resolve(process.argv[2]):undefined))+'\n');}
 catch(error){console.error(error.message);process.exitCode=1;}
}
