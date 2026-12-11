'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=function playerScripts(root){
  const source=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const scripts=[...source.matchAll(/<script\b[^>]*\bsrc="([^"?]+)(?:\?[^"]*)?"/g)].map(match=>match[1]);
  const first=scripts.indexOf('headgear-visibility.js'),last=scripts.indexOf('player-visual.js');
  assert(first>=0&&last>first,'production declares the complete player presentation boundary');
  const modules=scripts.slice(first,last+1).filter(name=>name!=='character-studio.js');
  assert(modules.includes('player-v6-runtime.js'));
  return modules;
};
