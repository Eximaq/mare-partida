'use strict';
const {createHash}=require('node:crypto');

// Fingerprint the navigation visible to saved positions, not source code or
// unrelated islands. Sampling executes terrainWalkable with the server radius.
function navigationSignature(map){
  const fields=['id','width','height','origin','spawn','colliders','playerFootprint','navigationCell',
    'navigationGoals','spawnZones','safeZones','interactions','returnPoint'];
  const contract=Object.fromEntries(fields.map(key=>[key,map[key]]));
  const cell=map.navigationCell||16;contract.terrain=[];
  for(let y=cell/2;y<map.height;y+=cell){
    let row='';for(let x=cell/2;x<map.width;x+=cell)row+=map.terrainWalkable(x,y,10)?'g':'.';
    contract.terrain.push(row);
  }
  return createHash('sha256').update(JSON.stringify(contract)).digest('hex');
}
module.exports={navigationSignature};
