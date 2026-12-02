'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('../sprite-combat-v2-data.js');
const root=path.join(__dirname,'..');
function size(file){const b=fs.readFileSync(path.join(root,file));assert.equal(b.subarray(1,4).toString(),'PNG');return[b.readUInt32BE(16),b.readUInt32BE(20)];}
for(const [file,w,h] of [['mordida-focal',384,48],['poeira',1024,64],['leopard',768,192],['furia-atras',768,640],['furia-frente',768,640],['chicote-arco',768,640],['casco-atras',640,512],['casco-frente',640,512],['investida-poeira',640,512]])assert.deepEqual(size(`assets/akuma/zoan/reworks/${file}.png`),[w,h]);
assert.deepEqual(size('assets/akuma/wolf/aura-garras-v2.png'),[768,384]);
console.log('Ten independent Zoan VFX atlases retain their PNG dimensions.');
